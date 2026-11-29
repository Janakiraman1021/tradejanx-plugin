---
description: Quick TradeJanX snapshot of both portfolios (Claude's and the person's), markets open or closed, and whether the agent may trade. Use when asked for TradeJanX status, balances, how both portfolios are doing, or to check the connection.
---

# TradeJanX status

1. `get_overview`.
   - If it fails with `NO_TOKEN`, `UNAUTHENTICATED` or `UNREACHABLE`, explain the fix in one or two lines (start the site, or make a new agent token in Settings → Agent token, then `/plugin configure tradejanx@tradejanx`) and stop.
2. `get_market_status` for NSE and US.
3. `get_coach_inbox`: mention how many questions the person is waiting on, if any.

Reply with one compact table:

| | Claude NSE | You NSE | Claude US | You US |
|---|---|---|---|---|

Rows: equity, cash, day P&L, realised P&L, open positions, pending orders. Then one line each for: market NSE and US (open or closed, next event), agent (allowed or blocked by the kill switch, active strategy).

Keep it short. Virtual money only.
