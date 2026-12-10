# DropSieve demo

Run this on an Android phone or emulator with the APK installed. It takes
about 3 minutes. Record it in one take if you can.

## Before you start

- Install the APK from the EAS build (see `SUBMIT.md`).
- Install the Fake Wallet app from the Solana Mobile docs if you want to
  test the live wallet flow. Demo mode does not need it.
- Have the proxy URL set if you want to show live mode. Demo mode works
  without it.

## 0:00 — Open the app

The home screen is DropSieve. It says what the app does in two lines. Tap
"Demo wallet". A yellow line says the data is demo data.

## 0:20 — Scan

Tap "Scan wallet". The app classifies the seeded demo holdings:

- Real: 1 holding, SKR, $42.50, $1,240,000 of pool liquidity
- Spam: 3 holdings, including one worth $0.02 and one with $0 liquidity
- Dead: 2 holdings, both with a zero balance

A demo notification pops up for the SKR holding. Say out loud that spam
never sends a notification — only this one did.

## 0:50 — Open the real holding

Tap the SKR card. The detail view shows the value, the liquidity, and the
reason it passed the sieve. Pick a sweep target: SOL, USDC, or SKR.

Tap "Simulate sweep (demo)". The app says no transaction was sent and
explains what would happen live: a Jupiter quote, then a signature request
in the wallet.

## 1:20 — Close a dead account

Go back. Tap a dead holding. The detail view says closing it returns about
0.002 SOL of rent. Tap "Simulate close (demo)". The app says no transaction
was sent and explains the live step: a close-account transaction, signed in
the wallet.

## 1:45 — Turn on notifications

Tap "Turn on real-drop notifications". The app asks for notification
permission and registers a background check every 15 minutes. Say that the
check only notifies for a new real holding.

## 2:10 — Live mode (only if the proxy is deployed)

Switch to "Live wallet". Connect a wallet with the Fake Wallet or a real
wallet. Tap "Scan wallet". The same three groups appear, now from CoinGecko
data through the proxy. "Data by CoinGecko" is shown under each holding.

If the wallet is empty, say so on camera and switch back to demo mode.
Do not present demo data as live data.

## 2:40 — Close

End on the home screen. One sentence: DropSieve only pings you for airdrops
that are liquid and worth something.

## If something fails on camera

- No proxy set: the app says so and demo mode still works. Show demo mode.
- No swap route: the app says there is no route. Do not claim a swap
  happened. Show the quote step failing and the message it shows.
- Wallet signing fails: show the error the app shows. Do not re-record a
  fake success.
