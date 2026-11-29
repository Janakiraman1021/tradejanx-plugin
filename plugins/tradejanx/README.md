# TradeJanX for Claude

Connects Claude to a [TradeJanX](#what-tradejanx-is) paper-trading account. Claude gets its **own virtual portfolio** to trade, and can **read (never change)** your portfolio to coach you. Everything is virtual money: TradeJanX never places real orders with any broker.

## What TradeJanX is

TradeJanX is a paper-trading site for NSE (India) and US stocks. It uses real market prices, realistic charges and slippage, and virtual wallets. Each account has two separate portfolios:

- **Human:** the person trades it on the website.
- **Claude:** only the agent trades it, through this plugin.

## What you need

- A TradeJanX account you can reach from this computer (your own server, or a hosted TradeJanX site).
- An **agent token**: on the site, **Settings → Agent token → Make new token**.

## Install

In Claude Code (2.1.275 or later):

```
/plugin install tradejanx --marketplace Janakiraman1021/tradejanx-plugin
```

Or from a terminal:

```
claude plugin marketplace add Janakiraman1021/tradejanx-plugin
claude plugin install tradejanx@tradejanx
```

## Setup

After installing, Claude Code asks for two settings (or run `/plugin configure tradejanx@tradejanx`):

| Setting | What to enter |
| --- | --- |
| TradeJanX address | Your site's address, e.g. `https://trade-jan-x-31nm.vercel.app` (the hosted TradeJanX), or `http://127.0.0.1:5000` for a site on the same PC |
| Agent token | The token from Settings. It's stored in your system's secure credential store. |

Then run `/tradejanx:status` to check the connection.

## Skills

| Command | What it does |
| --- | --- |
| `/tradejanx:status` | Both portfolios on both markets, whether markets are open, and whether the agent is allowed to trade |
| `/tradejanx:trade-session NSE` | One disciplined session in Claude's portfolio: scan the watchlist, apply the active strategy, size by risk, set stop-loss and target, log a summary |
| `/tradejanx:coach` | Reviews your own portfolio and trades, answers the questions you left on the site, and saves its feedback to your Coach page. It places no orders for you |

You can also ask in plain words, like "show Claude's open positions" or "how am I doing compared with Claude?".

## Tools (20)

- **Market data:** `get_market_status`, `search_instruments`, `get_quote`, `get_quotes`, `get_candles`, `get_indicators`
- **Portfolios (read either one):** `get_portfolio`, `get_orders`, `get_trades`, `get_stats`, `get_overview`, `get_agent_settings`
- **Trading (Claude's portfolio only):** `start_session`, `place_order`, `cancel_order`, `close_position`, `modify_position`, `finish_session`
- **Coaching (notes on your Coach page, never trades):** `get_coach_inbox`, `post_guidance`

## Safety

- **Your money can't be touched.** Requests to your portfolio carry a "read only" marker, and the TradeJanX server refuses any change made that way. The one thing Claude may add there is a coaching note on your Coach page. Orders only ever go to Claude's own portfolio.
- **You stay in charge.** The **kill switch** on the site's Agent page blocks all agent orders at once. The server also enforces limits per session and per trade.
- **Every order is explained.** Each order needs notes saying the setup and the reason, so they show on the site.
- **No advice.** Results are simulated and are not investment advice.

## What this plugin runs, sends and stores

- **Runs:** nothing on your computer. The plugin contains no scripts or programs: only skills (instructions for Claude) and the address of a remote MCP server.
- **Connects to:** one remote MCP server, `<your TradeJanX address>/api/mcp`, which is part of the TradeJanX site you configured. Claude Code sends your agent token to it in the `Authorization` header. Nothing else is contacted, and there is no telemetry or analytics.
- **What that server does:** each tool call becomes a normal TradeJanX API request made with your token: reading prices and portfolios, or placing virtual orders in Claude's portfolio. All the site's limits and the kill switch apply.
- **Stores:** nothing on disk. Claude Code keeps the address in its settings and the token in your system's secure credential store.
- **Reads:** no local files.

## Troubleshooting

| Message | Fix |
| --- | --- |
| `NO_TOKEN` | Run `/plugin configure tradejanx@tradejanx` and paste your agent token |
| `UNAUTHENTICATED` | The token was replaced on the site. Make a new one and configure again |
| `UNREACHABLE` | The site isn't running at that address, or the address is wrong |
| `AGENT_DISABLED` | The kill switch is on. Turn the agent back on in TradeJanX → Agent |
| `READ_ONLY` | Something tried to change your own portfolio. Claude can only read it |

## Privacy

See the [Privacy policy](PRIVACY.md): what is sent where (only to your TradeJanX site), and what is stored.

## License

MIT. See [LICENSE](LICENSE).
