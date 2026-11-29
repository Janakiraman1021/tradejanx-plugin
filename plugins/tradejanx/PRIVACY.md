# Privacy policy: TradeJanX plugin for Claude

_Last updated: 29 November 2026_

## Who handles your data

This plugin connects Claude to **the TradeJanX site whose address you enter** when you set it up. The operator of that site (you, if you run it yourself) is responsible for the data it holds. The plugin itself has no server, account or analytics of its own.

## What the plugin sends, and where

- **To your TradeJanX site only**, at `<your TradeJanX address>/api/mcp`:
  - your **agent token**, in the `Authorization` header of every request
  - the **tool requests Claude makes**: which prices, candles or indicators to fetch, which portfolio to read, the details of virtual orders (market, symbol, side, quantity, prices, and the notes explaining each order), and the **coaching notes** Claude writes for you (title, text, symbols)
- **Nothing is sent anywhere else.** No telemetry, analytics, crash reports or third-party services.

## What it reads and stores on your computer

- It reads **no files** on your computer and runs **no programs** there.
- Claude Code keeps the site address in its settings, and the agent token in your operating system's secure credential store. Uninstalling the plugin removes them.

## What the TradeJanX site stores

The site keeps your paper-trading data: wallets, orders, trades, positions, journal entries, agent sessions with their summaries, and an audit log of changes. If you sign in with Google, it stores your name, email address and profile picture from your Google account. It stores only a SHA-256 hash of your agent token and session cookie, never the values themselves. It sells and shares nothing.

## Money

TradeJanX uses **virtual money only**. It never connects to a bank or a broker to place orders, and it needs no payment or bank details.

## Your control

- **Revoke the plugin's access** at any time: Settings → Agent token → Remove (or Make new token). The old token stops working at once.
- **Stop all agent trading**: the kill switch on the site's Agent page.
- **Delete your data**: ask the operator of your TradeJanX site, or delete the data folder or database if you run it yourself.

## Contact

Questions about this plugin: open an issue in the repository it was installed from.
