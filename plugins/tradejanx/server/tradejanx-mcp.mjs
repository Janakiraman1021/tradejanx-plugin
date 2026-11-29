#!/usr/bin/env node
/**
 * TradeJanX MCP server (stdio, JSON-RPC 2.0, one message per line). No dependencies: Node 18+ only.
 *
 * Talks to a TradeJanX site with the user's agent token:
 *   - Claude's book: Claude trades here (orders tagged CLAUDE; server guardrails and kill switch apply).
 *   - Human book: read only (header X-TradeJanX-Book: human). The server refuses any change there.
 * Virtual money only. No real orders ever leave TradeJanX.
 *
 * Env: TRADEJANX_URL (default http://127.0.0.1:5000), TRADEJANX_TOKEN (agent token from Settings).
 */
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";

const VERSION = "1.0.0";
const BASE = (process.env.TRADEJANX_URL || "http://127.0.0.1:5000").trim().replace(/\/+$/, "");
const TOKEN = (process.env.TRADEJANX_TOKEN || "").trim();
const sessions = new Map(); // market -> agent session id (one per market per server run)

// ───────────── HTTP to TradeJanX ─────────────
async function call(method, path, { body, params, book = "claude", idem } = {}) {
  if (!TOKEN || TOKEN.startsWith("${")) {
    return { ok: false, error: { code: "NO_TOKEN", message: "No agent token configured. In TradeJanX open Settings → Agent token → Make new token, then run /plugin configure tradejanx@tradejanx and paste it." } };
  }
  const url = new URL(`${BASE}/api/v1${path}`);
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const headers = { Accept: "application/json", Authorization: `Bearer ${TOKEN}`, "User-Agent": `tradejanx-mcp/${VERSION}` };
  if (book === "human") headers["X-TradeJanX-Book"] = "human";
  if (idem) headers["Idempotency-Key"] = idem;
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(method === "PATCH" ? body : Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== null)));
  }
  let res;
  try {
    res = await fetch(url, { method, headers, body: payload, signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    return { ok: false, error: { code: "UNREACHABLE", message: `Can't reach TradeJanX at ${BASE}. Is the site running? (${e.cause?.code || e.name})` } };
  }
  let j = {};
  try { j = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const err = j.error || {};
    const out = { ok: false, status: res.status, error: { code: err.code || `HTTP_${res.status}`, message: err.message || res.statusText } };
    if (res.status === 401) out.error.hint = "The agent token is wrong or was replaced. Make a new one in Settings and run /plugin configure tradejanx@tradejanx.";
    const order = err.details?.order;
    if (order) out.savedOrder = { id: order.id, status: order.status, rejectReason: order.rejectReason };
    return out;
  }
  return { ok: true, ...j };
}

async function ensureSession(market, strategy) {
  if (sessions.has(market)) return { ok: true, id: sessions.get(market) };
  const r = await call("POST", "/agent/sessions", { body: { market, strategy, trigger: "claude-plugin" } });
  if (!r.ok) return r;
  sessions.set(market, r.sessionId);
  return { ok: true, id: r.sessionId };
}

// ───────────── tool schema helpers ─────────────
const S = {
  market: { type: "string", enum: ["NSE", "US"], description: "NSE (India, INR wallet) or US (USD wallet)" },
  symbol: { type: "string", minLength: 1, maxLength: 20, description: "Exchange symbol, e.g. RELIANCE, INFY, AAPL" },
  tf: { type: "string", enum: ["5m", "15m", "1h", "1D"], default: "1D" },
  book: { type: "string", enum: ["claude", "human"], default: "claude", description: "claude = Claude's own portfolio; human = the person's portfolio (read only)" },
};
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const up = (s) => String(s || "").trim().toUpperCase();

const TOOLS = [
  // market data
  { name: "get_market_status", description: "Is the market open? State, local time, next open/close and the active data feed.",
    inputSchema: obj({ market: S.market }, ["market"]), run: (a) => call("GET", "/market/status", { params: { market: a.market } }) },
  { name: "search_instruments", description: "Find stocks by ticker or company name (NSE searches Angel One's full list).",
    inputSchema: obj({ market: S.market, query: { type: "string", minLength: 1, maxLength: 40 } }, ["market", "query"]),
    run: (a) => call("GET", "/instruments/search", { params: { market: a.market, q: a.query } }) },
  { name: "get_quote", description: "Latest price for one symbol: LTP, open/high/low, prev close, change %, volume, feed, delayed/stale flags.",
    inputSchema: obj({ market: S.market, symbol: S.symbol }, ["market", "symbol"]),
    run: (a) => call("GET", "/quote", { params: { market: a.market, symbol: up(a.symbol) } }) },
  { name: "get_quotes", description: "Batch quotes. Omit symbols to get the watchlist plus held symbols.",
    inputSchema: obj({ market: S.market, symbols: { type: "array", items: { type: "string" }, maxItems: 50 } }, ["market"]),
    run: (a) => call("GET", "/quotes", { params: { market: a.market, symbols: a.symbols?.length ? a.symbols.map(up).join(",") : undefined } }) },
  { name: "get_candles", description: "OHLCV candles, oldest first. Rows are [time (unix s), open, high, low, close, volume].",
    inputSchema: obj({ market: S.market, symbol: S.symbol, tf: S.tf, limit: { type: "integer", minimum: 10, maximum: 1000, default: 120 } }, ["market", "symbol"]),
    run: async (a) => {
      const r = await call("GET", "/candles", { params: { market: a.market, symbol: up(a.symbol), tf: a.tf || "1D", limit: a.limit || 120 } });
      if (r.ok) r.candles = r.candles.map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]);
      return { ...r, columns: ["time", "open", "high", "low", "close", "volume"] };
    } },
  { name: "get_indicators", description: "Latest EMA20/50/200, RSI14, MACD, Bollinger %b, ATR14 and volume ratio, computed on the server from real candles.",
    inputSchema: obj({ market: S.market, symbol: S.symbol, tf: S.tf }, ["market", "symbol"]),
    run: (a) => call("GET", "/indicators", { params: { market: a.market, symbol: up(a.symbol), tf: a.tf || "1D" } }) },

  // portfolios (either book, read)
  { name: "get_portfolio", description: "Wallet (cash, equity, day/realised/unrealised P&L), open positions with live P&L, pending orders and risk usage. book=human reads the person's own portfolio (read only).",
    inputSchema: obj({ market: S.market, book: S.book }, ["market"]),
    run: (a) => call("GET", "/portfolio", { params: { market: a.market }, book: a.book }) },
  { name: "get_orders", description: "Recent orders, newest first.",
    inputSchema: obj({ market: S.market, status: { type: "string", enum: ["PENDING", "FILLED", "REJECTED", "CANCELLED", "EXPIRED"] }, limit: { type: "integer", minimum: 1, maximum: 200, default: 30 }, book: S.book }),
    run: (a) => call("GET", "/orders", { params: { market: a.market, status: a.status, limit: a.limit || 30 }, book: a.book }) },
  { name: "get_trades", description: "Fills, newest first, with charges and realised P&L after charges.",
    inputSchema: obj({ market: S.market, limit: { type: "integer", minimum: 1, maximum: 500, default: 50 }, book: S.book }),
    run: (a) => call("GET", "/trades", { params: { market: a.market, limit: a.limit || 50 }, book: a.book }) },
  { name: "get_stats", description: "Performance for the current wallet: trades, net P&L, win rate, profit factor, expectancy, max drawdown, charges. significant=false until 30 closed trades.",
    inputSchema: obj({ market: S.market, book: S.book }, ["market"]),
    run: (a) => call("GET", "/stats", { params: { market: a.market }, book: a.book }) },
  { name: "get_overview", description: "One snapshot of both portfolios (Claude's and the person's) on both markets, plus the agent kill switch and strategy.",
    inputSchema: obj({}),
    run: async () => {
      const pick = (r) => (r.ok ? { cash: r.wallet.cash, equity: r.wallet.equity, dayPnl: r.wallet.dayPnl, realisedPnl: r.wallet.realisedPnl, unrealisedPnl: r.wallet.unrealisedPnl,
        currency: r.wallet.currency, openPositions: r.positions.map((p) => ({ symbol: p.symbol, qty: p.qty, avgPrice: p.avgPrice, ltp: p.ltp, unrealisedPnl: p.unrealisedPnl })),
        pendingOrders: r.pendingOrders.length, marketOpen: r.marketState?.open } : r.error);
      const [cN, cU, hN, hU, agent] = await Promise.all([
        call("GET", "/portfolio", { params: { market: "NSE" } }), call("GET", "/portfolio", { params: { market: "US" } }),
        call("GET", "/portfolio", { params: { market: "NSE" }, book: "human" }), call("GET", "/portfolio", { params: { market: "US" }, book: "human" }),
        call("GET", "/agent"),
      ]);
      if (!cN.ok && ["NO_TOKEN", "UNREACHABLE", "UNAUTHENTICATED"].includes(cN.error.code)) return cN;
      return { ok: true, claude: { NSE: pick(cN), US: pick(cU) }, human: { NSE: pick(hN), US: pick(hU) },
        agent: agent.ok ? { enabled: agent.agent.enabled, activeStrategy: agent.agent.activeStrategy, maxOrdersPerSession: agent.agent.maxOrdersPerSession, maxCapitalPct: agent.agent.maxCapitalPct, watchlistOnly: agent.agent.watchlistOnly } : agent.error };
    } },
  { name: "get_agent_settings", description: "Claude's watchlists (symbols it may trade), limits, active strategy per market and whether the kill switch allows trading.",
    inputSchema: obj({}), run: () => call("GET", "/agent") },

  // trading (Claude's book only)
  { name: "start_session", description: "Start an agent session for a market (place_order starts one automatically). Returns limits and the allowed watchlist.",
    inputSchema: obj({ market: S.market, strategy: { type: "string", maxLength: 64 } }, ["market"]),
    run: async (a) => {
      sessions.delete(a.market);
      const r = await call("POST", "/agent/sessions", { body: { market: a.market, strategy: a.strategy, trigger: "claude-plugin" } });
      if (r.ok) sessions.set(a.market, r.sessionId);
      return r;
    } },
  { name: "place_order", description: "Place a VIRTUAL order in Claude's portfolio (tagged CLAUDE). MARKET fills now at last price + slippage + real charges; LIMIT waits (queue=true while the market is closed). notes are required: the setup and the reason. The server may refuse with AGENT_DISABLED, AGENT_LIMIT, RISK_LIMIT, INSUFFICIENT_FUNDS, MARKET_CLOSED or STALE_PRICE. Never places orders in the person's portfolio.",
    inputSchema: obj({
      market: S.market, symbol: S.symbol, side: { type: "string", enum: ["BUY", "SELL"] }, qty: { type: "integer", minimum: 1 },
      notes: { type: "string", minLength: 10, maxLength: 2000, description: "e.g. '[ema-cross-20-50 | 1D | entry] EMA20 crossed above EMA50, RSI 58, vol 1.6x'" },
      type: { type: "string", enum: ["MARKET", "LIMIT"], default: "MARKET" }, limitPrice: { type: "number", exclusiveMinimum: 0 },
      sl: { type: "number", exclusiveMinimum: 0, description: "Stop-loss (below entry for BUY)" }, target: { type: "number", exclusiveMinimum: 0, description: "Target (above entry for BUY)" },
      queue: { type: "boolean", default: false }, strategy: { type: "string", maxLength: 64 },
    }, ["market", "symbol", "side", "qty", "notes"]),
    run: async (a) => {
      const s = await ensureSession(a.market, a.strategy);
      if (!s.ok) return s;
      return call("POST", "/orders", { idem: randomUUID(), body: {
        market: a.market, symbol: up(a.symbol), side: a.side, type: a.type || "MARKET", qty: a.qty, limitPrice: a.limitPrice, sl: a.sl, target: a.target,
        queue: !!a.queue, notes: a.notes, strategy: a.strategy, agentSessionId: s.id } });
    } },
  { name: "cancel_order", description: "Cancel a PENDING order in Claude's portfolio.",
    inputSchema: obj({ orderId: { type: "string", minLength: 1 } }, ["orderId"]), run: (a) => call("DELETE", `/orders/${encodeURIComponent(a.orderId)}`) },
  { name: "close_position", description: "Sell all (or qty) of an open position in Claude's portfolio at market.",
    inputSchema: obj({ positionId: { type: "string", minLength: 1 }, qty: { type: "integer", minimum: 1 }, notes: { type: "string", maxLength: 2000 } }, ["positionId"]),
    run: async (a) => {
      const pos = await call("GET", "/positions", { params: { status: "OPEN" } });
      if (!pos.ok) return pos;
      const p = pos.positions.find((x) => x.id === a.positionId);
      if (!p) return { ok: false, error: { code: "NOT_FOUND", message: "No open position with that id in Claude's portfolio." } };
      const s = await ensureSession(p.market);
      if (!s.ok) return s;
      return call("POST", `/positions/${encodeURIComponent(a.positionId)}/close`, { idem: randomUUID(), body: { qty: a.qty, notes: a.notes || "Agent exit", agentSessionId: s.id } });
    } },
  { name: "modify_position", description: "Change the stop-loss and/or target of a position Claude opened. clearSl / clearTarget remove one.",
    inputSchema: obj({ positionId: { type: "string", minLength: 1 }, sl: { type: "number", exclusiveMinimum: 0 }, target: { type: "number", exclusiveMinimum: 0 },
      clearSl: { type: "boolean" }, clearTarget: { type: "boolean" } }, ["positionId"]),
    run: (a) => {
      const patch = {};
      if (a.clearSl || a.sl !== undefined) patch.sl = a.clearSl ? null : a.sl;
      if (a.clearTarget || a.target !== undefined) patch.target = a.clearTarget ? null : a.target;
      return call("PATCH", `/positions/${encodeURIComponent(a.positionId)}`, { body: patch });
    } },
  { name: "finish_session", description: "Close the agent session with a 1–3 line summary (scanned, traded, why). It shows in the Agent log on the site.",
    inputSchema: obj({ market: S.market, summary: { type: "string", minLength: 1, maxLength: 4000 }, symbolsScanned: { type: "integer", minimum: 0 },
      status: { type: "string", enum: ["OK", "SKIPPED", "ERROR"], default: "OK" } }, ["market", "summary"]),
    run: async (a) => {
      const s = await ensureSession(a.market);
      if (!s.ok) return s;
      const r = await call("POST", `/agent/sessions/${encodeURIComponent(s.id)}/finish`, { body: { summary: a.summary, symbolsScanned: a.symbolsScanned, status: a.status || "OK" } });
      sessions.delete(a.market);
      return r;
    } },
];
const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

const INSTRUCTIONS = `TradeJanX is a paper-trading site: virtual money, real NSE and US prices.
Two portfolios: Claude's own (book "claude", where you trade) and the person's own (book "human", read only for you: you may review and coach, never trade it).
Every order needs notes with the setup and reason. Respect the server's refusals (kill switch, limits) and report them; never retry around them.
Never claim a trade is real, and don't give personal investment advice: describe what the rules and numbers say.`;

// ───────────── JSON-RPC over stdio ─────────────
const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");
const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

async function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  try {
    let result;
    switch (method) {
      case "initialize":
        result = { protocolVersion: SUPPORTED.includes(params?.protocolVersion) ? params.protocolVersion : SUPPORTED[0],
          capabilities: { tools: { listChanged: false } }, serverInfo: { name: "tradejanx", version: VERSION }, instructions: INSTRUCTIONS };
        break;
      case "ping":
        result = {};
        break;
      case "tools/list":
        result = { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
        break;
      case "tools/call": {
        const tool = BY_NAME.get(params?.name);
        if (!tool) { result = { content: [{ type: "text", text: `Unknown tool ${params?.name}` }], isError: true }; break; }
        const out = await tool.run(params.arguments || {});
        result = { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], isError: out?.ok === false };
        break;
      }
      default:
        if (!isRequest) return; // notifications (initialized, cancelled, …)
        send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
        return;
    }
    if (isRequest) send({ id, result });
  } catch (e) {
    if (isRequest) send({ id, error: { code: -32603, message: e?.message || String(e) } });
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { send({ id: null, error: { code: -32700, message: "Parse error" } }); return; }
  for (const m of Array.isArray(msg) ? msg : [msg]) void handle(m);
});
rl.on("close", () => process.exit(0));
process.stderr.write(`[tradejanx-mcp] ready → ${BASE}${TOKEN ? "" : " (no agent token yet)"}\n`);
