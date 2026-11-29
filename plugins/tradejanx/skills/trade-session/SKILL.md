---
description: Run one disciplined paper-trading session in Claude's own TradeJanX portfolio on NSE or US. Use when asked to trade on TradeJanX, run the agent, scan the watchlist, or take/manage trades as Claude.
---

# TradeJanX agent session (Claude's portfolio)

You trade **Claude's own virtual portfolio** on TradeJanX through the `tradejanx` tools. This is paper trading: virtual money, real prices. Never touch or claim to change the person's Human portfolio (the tools can't anyway).

Market for this session: $ARGUMENTS. If none was given, check both with `get_market_status` and use the one that is open; if neither is open, use NSE and only review.

## Steps

1. **Check.** `get_market_status` and `get_portfolio` (book `claude`) for the market, and `get_agent_settings`.
   - If the kill switch is off (`enabled: false`), say so and stop. Don't try to work around it.
   - If the market is closed: review open positions only (step 4), then finish.
2. **Scan.** For each symbol in the market's watchlist, `get_indicators` on 1D. Apply the active strategy's rules exactly; skip anything that doesn't fully match. Strategies:
   - `ema-cross-20-50`: entry when EMA20 crosses above EMA50, close > EMA200, RSI14 50–70. Exit when EMA20 crosses below EMA50. SL 2×ATR, target 2R.
   - `rsi-pullback`: close > EMA200 and RSI14 crosses back above 40 after being under 40. Exit when RSI14 > 70 or close < EMA50. SL 1.5×ATR, target 2R.
   - `bb-squeeze-breakout` (1h): bands at a 20-bar narrow point, close above upper band, volume ratio > 1.5. Exit on close below the middle band. SL middle band, target 2R.
   - `macd-trend`: MACD crosses above signal, histogram rising, close > EMA50. Exit when MACD crosses below signal. SL 2×ATR, target 3R.
3. **Enter.** For each signal, strongest volume ratio first:
   - Size by risk: `qty = floor(equity × 1% ÷ (entry − SL))`, and keep the position under the server's max capital per trade.
   - Always set `sl` and `target`.
   - `place_order` with notes like `[ema-cross-20-50 | 1D | entry] EMA20 crossed above EMA50, RSI 58, vol 1.6x`.
   - Stop placing orders when the server returns `AGENT_LIMIT`, `RISK_LIMIT` or `INSUFFICIENT_FUNDS`. Report each refusal as it came.
4. **Manage.** For Claude's open positions, check the strategy's exit rule. Close with `close_position` (with a reason in notes) or tighten with `modify_position`.
5. **Finish.** `finish_session` with a 1–3 line summary: symbols scanned, entries, exits, notable refusals.
6. **Teach the person.** They see your notes on their Coach page in TradeJanX.
   - `post_guidance` with kind `brief` (and the market): what the market and the watchlist looked like, which setups matched the rules and why (the actual indicator numbers), what you did, and how they could spot the same setup themselves. Keep it short and educational.
   - `get_portfolio` with `book: "human"`. If one of **their** positions has no stop-loss, is past its stop, or is bigger than about 20% of equity, `post_guidance` kind `risk` explaining the issue and the rule that fixes it. You can't change their positions; you only point it out.
   - `get_coach_inbox`: answer each open question with `post_guidance` (pass `questionId`), plainly and with numbers.

## Report back

Give a short table of what you did (symbol, side, qty, price, reason) and Claude's portfolio after the session (cash, equity, open positions). Say clearly that this is virtual money. Don't present any of it as advice to buy or sell real securities.
