import type { Holding } from '@/lib/sieve/types'

/**
 * Seeded demo holdings. Labelled as demo everywhere they are shown.
 * One real airdrop, three spam tokens, two dead accounts. Values are made
 * up for the demo and are not real market data.
 */
export const DEMO_WALLET_ADDRESS = 'DemoWallet1111111111111111111111111111111111'

export const DEMO_HOLDINGS: Holding[] = [
  {
    mint: 'SeekerAirdrop11111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountReal111111111111111111111111',
    symbol: 'SKR',
    name: 'Seeker (demo airdrop)',
    balanceRaw: '2500000000',
    decimals: 9,
    balanceUi: 2.5,
    usdValue: 42.5,
    liquidityUsd: 1_240_000,
    priceUsd: 17,
    priceChange24hPct: 6.42,
  },
  {
    mint: 'PendingToken11111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountPending111111111111111111111',
    symbol: 'PRE',
    name: 'Pre-launch drop (demo)',
    balanceRaw: '250000000000',
    decimals: 9,
    balanceUi: 250,
    usdValue: 0,
    liquidityUsd: null,
    priceUsd: null,
    priceChange24hPct: null,
  },
  {
    mint: 'SpamToken11111111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountSpam11111111111111111111111',
    symbol: 'FREE',
    name: 'FREE SOL GIVEAWAY',
    balanceRaw: '1000000000000',
    decimals: 9,
    balanceUi: 1000,
    usdValue: 0.02,
    liquidityUsd: 12,
    priceUsd: 0.00000002,
    priceChange24hPct: -18.4,
  },
  {
    mint: 'DrainerBait111111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountDrainer11111111111111111111',
    symbol: 'CLAIM',
    name: 'Claim your reward now',
    balanceRaw: '5000000000',
    decimals: 9,
    balanceUi: 5,
    usdValue: 3.1,
    liquidityUsd: 0,
    priceUsd: 0.62,
  },
  {
    mint: 'IlliquidJunk11111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountJunk1111111111111111111111',
    symbol: 'JUNK',
    name: 'Junk token',
    balanceRaw: '900000000',
    decimals: 6,
    balanceUi: 900,
    usdValue: 18.4,
    liquidityUsd: 240,
    priceUsd: 0.0204,
  },
  {
    mint: 'DeadToken11111111111111111111111111111111111',
    tokenAccount: 'DemoTokenAccountDead1111111111111111111111',
    symbol: 'DEAD',
    name: 'Dead token',
    balanceRaw: '0',
    decimals: 9,
    balanceUi: 0,
    usdValue: 0,
    liquidityUsd: 0,
    priceUsd: null,
  },
  {
    mint: 'DeadToken22222222222222222222222222222222222',
    tokenAccount: 'DemoTokenAccountDead2222222222222222222222',
    symbol: 'GONE',
    name: 'Gone token',
    balanceRaw: '0',
    decimals: 9,
    balanceUi: 0,
    usdValue: 0,
    liquidityUsd: 0,
    priceUsd: null,
  },
]

export const DEMO_NOTE =
  'Demo data. These holdings are made up for the demo. No real wallet, token, or transaction is involved.'
