# TradeJanX plugin for Claude

Connects Claude (Claude Code, or Claude Desktop through MCP) to your TradeJanX paper-trading account.

| | What Claude can do |
| --- | --- |
| **Claude's portfolio** | Trade it: place, close and cancel orders, set stop-loss and target, run sessions. Server limits and your kill switch apply. |
| **Your Human portfolio** | **Read only.** Review your positions, trades and stats and coach you. The server refuses any change. |

Virtual money only. No real order ever leaves TradeJanX.

## What's inside

```
claude-plugin/                       ← marketplace (add this folder)
├─ .claude-plugin/marketplace.json
└─ plugins/tradejanx/
   ├─ .claude-plugin/plugin.json     ← asks for the site address and your agent token
   ├─ .mcp.json                      ← starts the MCP server
   ├─ server/tradejanx-mcp.mjs       ← 18 tools, plain Node (no npm install)
   └─ skills/
      ├─ trade-session/              ← /tradejanx:trade-session NSE
      ├─ coach/                      ← /tradejanx:coach
      └─ status/                     ← /tradejanx:status
```

## Install (Claude Code)

1. **Get your agent token.** On TradeJanX: **Settings → Agent token → Make new token** and copy it. Each person makes their own, and it only ever trades that person's Claude portfolio.
2. **Add the marketplace and install** (in a terminal):

   ```powershell
   claude plugin marketplace add E:\TradeJanX\claude-plugin
   ```
   ```powershell
   claude plugin install tradejanx@tradejanx
   ```
3. **Fill in the two settings.** Inside Claude Code run `/plugin configure tradejanx@tradejanx`:
   - **TradeJanX address:** `http://127.0.0.1:5000` on the same PC (or `http://localhost:3000`), or the https address of a hosted TradeJanX.
   - **Agent token:** paste it. It's stored in your system's secure credential store, not in a file.
4. Restart Claude Code, then run `/tradejanx:status` to check the connection.

For someone else: send them the `claude-plugin` folder (or put it in a git repo and `claude plugin marketplace add <repo>`). They need their own TradeJanX account and token, and the site must be reachable from their computer.

## Use it

| Ask | What happens |
| --- | --- |
| `/tradejanx:status` | Both portfolios, markets open/closed, kill switch |
| `/tradejanx:trade-session NSE` | Claude scans its watchlist, applies the active strategy, trades its own portfolio, logs a session |
| `/tradejanx:coach` | Claude reviews **your** trades and positions and gives feedback (no orders) |
| "Show me Claude's open positions" | Any question works; the tools are always available |
| "How am I doing vs Claude this month?" | Uses both portfolios |

Stop the agent any time with the **kill switch** on the TradeJanX Agent page.

## Tools

Market data: `get_market_status` · `search_instruments` · `get_quote` · `get_quotes` · `get_candles` · `get_indicators`
Portfolios (`book: "claude"` or `"human"`, read): `get_portfolio` · `get_orders` · `get_trades` · `get_stats` · `get_overview` · `get_agent_settings`
Trading (Claude's portfolio only): `start_session` · `place_order` · `cancel_order` · `close_position` · `modify_position` · `finish_session`

## Claude Desktop

Desktop uses MCP servers, not plugins. Settings → Developer → Edit Config, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "tradejanx": {
      "command": "node",
      "args": ["E:\\TradeJanX\\claude-plugin\\plugins\\tradejanx\\server\\tradejanx-mcp.mjs"],
      "env": {
        "TRADEJANX_URL": "http://127.0.0.1:5000",
        "TRADEJANX_TOKEN": "paste your agent token here"
      }
    }
  }
}
```

There the token sits in a plain config file, so keep that file private. The skills are Claude Code only; in Desktop just ask in words.

## Troubleshooting

| Message | Fix |
| --- | --- |
| `NO_TOKEN` | Run `/plugin configure tradejanx@tradejanx` and paste the token. |
| `UNAUTHENTICATED` / invalid agent token | The token was replaced. Make a new one in Settings and configure again. |
| `UNREACHABLE` | TradeJanX isn't running at that address. Start `python run.py` (and the site), or fix the address. |
| `AGENT_DISABLED` | The kill switch is on. Turn the agent back on in TradeJanX → Agent. |
| `READ_ONLY` | Something tried to change your Human portfolio. Claude can only read it. |
