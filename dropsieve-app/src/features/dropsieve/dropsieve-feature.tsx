import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { createMMKV } from 'react-native-mmkv'
import { CoinGeckoClient } from '@/lib/coingecko/client'
import { getProxyBaseUrl } from '@/lib/config'
import { DEMO_HOLDINGS, DEMO_NOTE } from '@/lib/demo/seed'
import {
  defineBackgroundTask,
  registerBackgroundCheck,
  scheduleBackgroundNotifications,
} from '@/lib/notifications/background'
import { findNewRealDrops, mintSet, sieveHoldings } from '@/lib/sieve/sieve'
import type { ClassifiedHolding, SieveResult } from '@/lib/sieve/types'
import { SWEEP_TARGETS, type SweepTarget } from '@/lib/solana/constants'
import { signAndSendCloseAccount } from '@/lib/solana/close-account'
import { fetchSwapQuote, signAndSendSwap, type SwapQuote } from '@/lib/solana/swap'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { HoldingCard } from './ui/holding-card'

const storage = createMMKV({ id: 'dropsieve' })
const SEEN_MINTS_KEY = 'dropsieve:seen-mints'

function loadSeenMints(): Set<string> {
  try {
    return new Set(JSON.parse(storage.getString(SEEN_MINTS_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function saveSeenMints(mints: Set<string>): void {
  storage.set(SEEN_MINTS_KEY, JSON.stringify([...mints]))
}

type Mode = 'live' | 'demo'

export function DropSieveFeature() {
  const { account, connect, signTransactions } = useMobileWallet()
  const { client } = useAppCluster()
  const { mutedColor, tintColor } = useTheme()
  const [mode, setMode] = useState<Mode>('demo')
  const [result, setResult] = useState<SieveResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<ClassifiedHolding | null>(null)
  const [sweepTarget, setSweepTarget] = useState<SweepTarget>('SOL')
  const [quote, setQuote] = useState<SwapQuote | null>(null)
  const [busy, setBusy] = useState(false)
  const [lastAction, setLastAction] = useState<string | null>(null)
  const [notificationsOn, setNotificationsOn] = useState(false)
  const seenRef = useRef<Set<string>>(loadSeenMints())
  const proxyUrl = getProxyBaseUrl()

  useEffect(() => {
    defineBackgroundTask(
      async () => {
        const c = CoinGeckoClient.fromEnv()
        return account && c ? { client: c, address: account.address } : null
      },
      async () => loadSeenMints(),
      async (mints) => saveSeenMints(mints),
    )
  }, [account])

  const scan = useCallback(async () => {
    setError(null)
    setSelected(null)
    setQuote(null)
    setLastAction(null)
    setScanning(true)
    try {
      if (mode === 'demo') {
        // Demo data is labelled in the UI. No wallet, proxy, or transaction needed.
        await new Promise((r) => setTimeout(r, 400))
        const demoResult = sieveHoldings(DEMO_HOLDINGS)
        const newDrops = findNewRealDrops(seenRef.current, demoResult)
        if (newDrops.length > 0) {
          Alert.alert(
            'Demo notification',
            `${newDrops[0].symbol} is a real airdrop. This is what the push notification says.`,
          )
        }
        seenRef.current = mintSet(DEMO_HOLDINGS)
        saveSeenMints(seenRef.current)
        setResult(demoResult)
        return
      }
      const cg = CoinGeckoClient.fromEnv()
      if (!cg) {
        throw new Error('No proxy set. Set EXPO_PUBLIC_DROPSIEVE_PROXY_URL, or use Demo mode.')
      }
      if (!account) throw new Error('Connect a wallet first.')
      const holdings = await cg.getBalances(account.address)
      const scanned = sieveHoldings(holdings)
      const newDrops = findNewRealDrops(seenRef.current, scanned)
      if (newDrops.length > 0 && notificationsOn) {
        Alert.alert('New real airdrop', `${newDrops.map((h) => h.symbol).join(', ')} passed the sieve.`)
      }
      seenRef.current = mintSet(holdings)
      saveSeenMints(seenRef.current)
      setResult(scanned)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed.')
    } finally {
      setScanning(false)
    }
  }, [account, mode, notificationsOn])

  const enableNotifications = useCallback(async () => {
    try {
      await scheduleBackgroundNotifications()
      await registerBackgroundCheck()
      setNotificationsOn(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notifications could not be turned on.')
    }
  }, [])

  const getQuote = useCallback(async () => {
    if (!selected || !proxyUrl) return
    setBusy(true)
    setError(null)
    try {
      const amount = String(Math.floor(selected.balanceUi * 10 ** selected.decimals))
      const q = await fetchSwapQuote({
        proxyBaseUrl: proxyUrl,
        inputMint: selected.mint,
        outputMint: SWEEP_TARGETS[sweepTarget].mint,
        amount,
      })
      setQuote(q)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No swap route for this token.')
      setQuote(null)
    } finally {
      setBusy(false)
    }
  }, [proxyUrl, selected, sweepTarget])

  const sweep = useCallback(async () => {
    if (!selected) return
    if (mode === 'demo') {
      setLastAction(
        `Demo sweep: no transaction was sent. Live, this would swap ${selected.symbol} into ${sweepTarget} through Jupiter, signed in your wallet.`,
      )
      return
    }
    if (!quote || !account) return
    setBusy(true)
    setError(null)
    try {
      const res = await signAndSendSwap({
        proxyBaseUrl: proxyUrl ?? '',
        quote,
        userPublicKey: account.address,
        client,
        signTransactions,
        account,
      })
      setLastAction(`Swept. Signature ${res.signature}. ${res.explorerUrl}`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Swap failed. Nothing was sent unless your wallet shows a signature.',
      )
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, proxyUrl, quote, selected, signTransactions, sweepTarget])

  const closeAccount = useCallback(async () => {
    if (!selected?.tokenAccount) return
    if (mode === 'demo') {
      setLastAction(
        'Demo close: no transaction was sent. Live, this would close the empty token account and return about 0.002 SOL of rent to your wallet.',
      )
      return
    }
    if (!account) return
    setBusy(true)
    setError(null)
    try {
      const res = await signAndSendCloseAccount({
        client,
        account,
        signTransactions,
        tokenAccount: selected.tokenAccount,
      })
      setLastAction(`Closed. Signature ${res.signature}. ${res.explorerUrl}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Close failed.')
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, selected, signTransactions])

  const sections = useMemo(() => {
    if (!result) return []
    return [
      { title: `Real · $${result.realUsdTotal.toFixed(2)}`, items: result.real },
      { title: `Spam · ${result.spam.length}`, items: result.spam },
      { title: `Dead · ${result.deadRentSolTotal.toFixed(4)} SOL rent`, items: result.dead },
    ] as const
  }, [result])

  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">DropSieve</Text>
        <Text className="text-sm" style={{ color: mutedColor }}>
          Seeker wallets collect random tokens. Most are spam. DropSieve only pings you for the ones that are liquid and
          worth something.
        </Text>
      </View>

      <View className="flex-row gap-2">
        {(['live', 'demo'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m)
              setResult(null)
              setSelected(null)
            }}
            className="rounded-full border px-4 py-2"
            style={{ borderColor: mode === m ? tintColor : '#D1D5DB' }}
          >
            <Text style={{ color: mode === m ? tintColor : mutedColor }}>
              {m === 'live' ? 'Live wallet' : 'Demo wallet'}
            </Text>
          </Pressable>
        ))}
      </View>

      {mode === 'demo' && <Text className="text-xs text-amber-700 dark:text-amber-400">{DEMO_NOTE}</Text>}
      {mode === 'live' && !proxyUrl && (
        <Text className="text-xs text-amber-700 dark:text-amber-400">
          No proxy set. Live mode needs EXPO_PUBLIC_DROPSIEVE_PROXY_URL. Demo mode works without it.
        </Text>
      )}

      {!account && mode === 'live' ? (
        <WalletUiConnectButton connect={connect} size="lg">
          Connect Wallet
        </WalletUiConnectButton>
      ) : (
        <Button onPress={scan} isDisabled={scanning}>
          <Button.Label>{scanning ? 'Scanning…' : 'Scan wallet'}</Button.Label>
        </Button>
      )}

      <Pressable
        onPress={enableNotifications}
        className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800"
      >
        <Text className="font-semibold text-neutral-900 dark:text-neutral-100">
          {notificationsOn ? 'Notifications on' : 'Turn on real-drop notifications'}
        </Text>
        <Text className="mt-1 text-xs" style={{ color: mutedColor }}>
          Background checks run every 15 minutes. You only get a notification for a new real drop. Spam never pings you.
        </Text>
      </Pressable>

      {error && <Text className="text-sm text-red-600 dark:text-red-400">{error}</Text>}
      {lastAction && <Text className="text-sm text-neutral-700 dark:text-neutral-300">{lastAction}</Text>}

      {result && (
        <View className="gap-4">
          {sections.map((section) => (
            <View key={section.title} className="gap-2">
              <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">{section.title}</Text>
              {section.items.length === 0 ? (
                <Text className="text-sm" style={{ color: mutedColor }}>
                  None.
                </Text>
              ) : (
                section.items.map((holding) => (
                  <HoldingCard key={holding.mint} holding={holding} onPress={() => setSelected(holding)} />
                ))
              )}
            </View>
          ))}
          <Text className="text-xs" style={{ color: mutedColor }}>
            A holding is real only when it is worth more than $5 and its pool liquidity is above $10,000. Data by
            CoinGecko.
          </Text>
        </View>
      )}

      {selected && (
        <View className="gap-3 rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
          <Text className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            {selected.symbol} · {selected.name}
          </Text>
          <Text className="text-sm" style={{ color: mutedColor }}>
            {selected.reason}
          </Text>
          <Text className="text-sm text-neutral-700 dark:text-neutral-300">
            Value ${selected.usdValue.toFixed(2)} · Liquidity{' '}
            {selected.liquidityUsd === null ? 'not reported' : `$${selected.liquidityUsd.toFixed(0)}`} · Balance{' '}
            {selected.balanceUi.toLocaleString()}
          </Text>

          {selected.kind === 'real' && (
            <View className="gap-2">
              <Text className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">Sweep into</Text>
              <View className="flex-row gap-2">
                {(['SOL', 'USDC', 'SKR'] as const).map((target) => (
                  <Pressable
                    key={target}
                    onPress={() => {
                      setSweepTarget(target)
                      setQuote(null)
                    }}
                    className="rounded-full border px-3 py-1"
                    style={{ borderColor: sweepTarget === target ? tintColor : '#D1D5DB' }}
                  >
                    <Text style={{ color: sweepTarget === target ? tintColor : mutedColor }}>{target}</Text>
                  </Pressable>
                ))}
              </View>
              {mode === 'live' ? (
                <>
                  <Button onPress={getQuote} isDisabled={busy}>
                    <Button.Label>Get quote</Button.Label>
                  </Button>
                  {quote && (
                    <Text className="text-sm text-neutral-700 dark:text-neutral-300">
                      Quote: {quote.inAmount} {selected.symbol} for about {quote.outAmount} {sweepTarget}. Price impact{' '}
                      {quote.priceImpactPct}%.
                    </Text>
                  )}
                  <Button onPress={sweep} isDisabled={busy || !quote}>
                    <Button.Label>{busy ? 'Waiting for wallet…' : 'Sign swap in wallet'}</Button.Label>
                  </Button>
                  <Text className="text-xs" style={{ color: mutedColor }}>
                    The swap runs through Jupiter. Your wallet asks you to approve it. If there is no route, the app
                    says so instead of faking one.
                  </Text>
                </>
              ) : (
                <Button onPress={sweep}>
                  <Button.Label>Simulate sweep (demo)</Button.Label>
                </Button>
              )}
            </View>
          )}

          {selected.kind === 'dead' && (
            <View className="gap-2">
              <Text className="text-sm text-neutral-700 dark:text-neutral-300">
                Closing this empty account returns about 0.002 SOL of rent to your wallet.
              </Text>
              <Button onPress={closeAccount} isDisabled={busy}>
                <Button.Label>{mode === 'demo' ? 'Simulate close (demo)' : 'Close account in wallet'}</Button.Label>
              </Button>
            </View>
          )}

          {selected.kind === 'spam' && (
            <Text className="text-sm" style={{ color: mutedColor }}>
              DropSieve does not prove this token is a drainer. It only shows the token fails the liquidity and value
              check, so it stays silent and out of your notifications.
            </Text>
          )}

          <Pressable onPress={() => setSelected(null)}>
            <Text style={{ color: tintColor }}>Close</Text>
          </Pressable>
        </View>
      )}

      <Text className="text-xs" style={{ color: mutedColor }}>
        Data by CoinGecko. Wallet data: CoinGecko onchain wallet balances, transfers, trades, and PnL.
      </Text>
    </ShellUiPage>
  )
}
