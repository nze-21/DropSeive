import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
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
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import { findNewRealDrops, mintSet, sieveHoldings } from '@/lib/sieve/sieve'
import type { ClassifiedHolding, SieveResult } from '@/lib/sieve/types'
import { SWEEP_TARGETS, type SweepTarget } from '@/lib/solana/constants'
import { signAndSendCloseAccount } from '@/lib/solana/close-account'
import { fetchSwapQuote, signAndSendSwap, type SwapQuote } from '@/lib/solana/swap'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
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

interface ToastBanner {
  title: string
  body: string
  tone: 'real' | 'info'
}

export function DropSieveFeature() {
  const { account, connect, disconnect, signTransactions } = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const { isDark, mutedColor } = useTheme()
  const [mode, setMode] = useState<Mode>('demo')
  const [result, setResult] = useState<SieveResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<ClassifiedHolding | null>(null)
  const [sweepTarget, setSweepTarget] = useState<SweepTarget>('SOL')
  const [quote, setQuote] = useState<SwapQuote | null>(null)
  const [busy, setBusy] = useState(false)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [sheetStatus, setSheetStatus] = useState<string | null>(null)
  const [notificationsOn, setNotificationsOn] = useState(false)
  const [toast, setToast] = useState<ToastBanner | null>(null)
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

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])

  const openHolding = useCallback((holding: ClassifiedHolding) => {
    setSelected(holding)
    setQuote(null)
    setSheetError(null)
    setSheetStatus(null)
  }, [])

  const closeSheet = useCallback(() => {
    setSelected(null)
    setQuote(null)
    setSheetError(null)
    setSheetStatus(null)
  }, [])

  const scan = useCallback(async () => {
    setError(null)
    setSelected(null)
    setQuote(null)
    setSheetError(null)
    setSheetStatus(null)
    setScanning(true)
    try {
      if (mode === 'demo') {
        await new Promise((r) => setTimeout(r, 350))
        const demoResult = sieveHoldings(DEMO_HOLDINGS)
        const firstReal = demoResult.real[0]
        if (firstReal) {
          setToast({
            title: 'Demo notification · Real drop',
            body: `${firstReal.symbol} (${formatCompactUsd(firstReal.usdValue)}) passed the sieve. Spam stays silent.`,
            tone: 'real',
          })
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
        setToast({
          title: 'New real airdrop detected',
          body: `${newDrops.map((h) => h.symbol).join(', ')} passed the $5 value and $10K liquidity sieve.`,
          tone: 'real',
        })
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
      setToast({
        title: 'Real-drop notifications active',
        body: 'Background sieve runs every 15 minutes. Spam never pings you.',
        tone: 'info',
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Notifications could not be turned on.')
    }
  }, [])

  const getQuote = useCallback(async () => {
    if (!selected || !proxyUrl) return
    setBusy(true)
    setSheetError(null)
    setSheetStatus(null)
    try {
      const amount =
        selected.balanceRaw && /^\d+$/.test(selected.balanceRaw) && Number(selected.balanceRaw) > 0
          ? selected.balanceRaw
          : String(Math.floor(selected.balanceUi * 10 ** selected.decimals))
      if (!amount || amount === '0') {
        throw new Error('Token balance is zero — nothing to quote.')
      }
      if (selected.mint === SWEEP_TARGETS[sweepTarget].mint) {
        throw new Error(`This holding is already ${sweepTarget}. Pick a different sweep target.`)
      }
      const q = await fetchSwapQuote({
        proxyBaseUrl: proxyUrl,
        inputMint: selected.mint,
        outputMint: SWEEP_TARGETS[sweepTarget].mint,
        amount,
      })
      setQuote(q)
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'No swap route for this token.')
      setQuote(null)
    } finally {
      setBusy(false)
    }
  }, [proxyUrl, selected, sweepTarget])

  const sweep = useCallback(async () => {
    if (!selected) return
    setSheetError(null)
    if (mode === 'demo') {
      setSheetStatus(
        `Demo sweep simulated: no transaction was sent. Live, this swaps ${formatTokenAmount(selected.balanceUi)} ${selected.symbol} into ${sweepTarget} via Jupiter, signed in your wallet.`,
      )
      return
    }
    if (!quote || !account) {
      setSheetError('Fetch a Jupiter quote first before signing.')
      return
    }
    setBusy(true)
    try {
      const res = await signAndSendSwap({
        proxyBaseUrl: proxyUrl ?? '',
        quote,
        userPublicKey: account.address,
        client,
        signTransactions,
        account,
      })
      setSheetStatus(`Swept into ${sweepTarget}. Signature: ${res.signature}\n${res.explorerUrl}`)
    } catch (err) {
      setSheetError(
        err instanceof Error ? err.message : 'Swap failed. Nothing was sent unless your wallet shows a signature.',
      )
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, proxyUrl, quote, selected, signTransactions, sweepTarget])

  const closeAccount = useCallback(async () => {
    if (!selected) return
    setSheetError(null)
    if (mode === 'demo') {
      setSheetStatus(
        `Demo close simulated: no transaction was sent. Live, this closes the empty ${selected.symbol} token account and reclaims ~${formatSol(selected.rentSol)} of rent.`,
      )
      return
    }
    if (!account) {
      setSheetError('Connect a wallet first.')
      return
    }
    setBusy(true)
    try {
      const res = await signAndSendCloseAccount({
        client,
        account,
        signTransactions,
        mint: selected.mint,
        tokenAccount: selected.tokenAccount,
      })
      setSheetStatus(`Account closed. Signature: ${res.signature}\n${res.explorerUrl}`)
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Close account failed.')
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, selected, signTransactions])

  const outputDecimals = SWEEP_TARGETS[sweepTarget].decimals
  const formattedQuoteOut = quote ? formatTokenAmount(Number(quote.outAmount) / 10 ** outputDecimals) : null

  return (
    <ShellUiPage>
      {/* Non-blocking top notification toast */}
      {toast && (
        <View
          className="flex-row items-start justify-between gap-3 rounded-2xl border p-3.5"
          style={{
            backgroundColor: toast.tone === 'real' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(56, 189, 248, 0.12)',
            borderColor: toast.tone === 'real' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(56, 189, 248, 0.4)',
          }}
        >
          <View className="flex-1 gap-0.5">
            <Text
              className="text-xs font-bold"
              style={{ color: toast.tone === 'real' ? '#10B981' : '#38BDF8' }}
            >
              {toast.title}
            </Text>
            <Text className="text-xs leading-4 text-neutral-800 dark:text-neutral-200">{toast.body}</Text>
          </View>
          <Pressable onPress={() => setToast(null)} className="rounded-lg px-2 py-1">
            <Text className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Dismiss</Text>
          </Pressable>
        </View>
      )}

      {/* Hero summary */}
      <View className="gap-1">
        <Text className="text-sm leading-5" style={{ color: mutedColor }}>
          Filters spam drops out of Seeker wallets. Only alerts you when a token is worth over $5 with over $10K in
          liquidity.
        </Text>
      </View>

      {/* Segmented mode switcher */}
      <View className="flex-row rounded-2xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-neutral-900">
        {(['live', 'demo'] as const).map((m) => {
          const active = mode === m
          return (
            <Pressable
              key={m}
              onPress={() => {
                setMode(m)
                setResult(null)
                setSelected(null)
                setError(null)
                setToast(null)
              }}
              className="flex-1 items-center rounded-xl py-2.5"
              style={{
                backgroundColor: active ? (isDark ? '#10B981' : '#0F172A') : 'transparent',
              }}
            >
              <Text
                className="text-xs font-bold"
                style={{
                  color: active ? (isDark ? '#052E16' : '#FFFFFF') : mutedColor,
                }}
              >
                {m === 'live' ? 'Live wallet' : 'Demo wallet'}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {/* Mode notice / connected wallet chip */}
      {mode === 'demo' && (
        <View
          className="rounded-xl border px-3 py-2"
          style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)' }}
        >
          <Text className="text-xs text-amber-700 dark:text-amber-300">{DEMO_NOTE}</Text>
        </View>
      )}

      {mode === 'live' && !proxyUrl && (
        <View
          className="rounded-xl border px-3 py-2"
          style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.3)' }}
        >
          <Text className="text-xs text-amber-700 dark:text-amber-300">
            No proxy set. Live mode needs EXPO_PUBLIC_DROPSIEVE_PROXY_URL. Demo mode works without it.
          </Text>
        </View>
      )}

      {mode === 'live' && account && (
        <View className="flex-row items-center justify-between rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
          <View className="flex-row items-center gap-2">
            <View className="h-2 w-2 rounded-full" style={{ backgroundColor: '#10B981' }} />
            <Text className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              {ellipsify(account.address, 6)}
            </Text>
            <Text className="text-[11px]" style={{ color: mutedColor }}>
              · {cluster.label}
            </Text>
          </View>
          <Pressable onPress={() => disconnect()}>
            <Text className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Disconnect</Text>
          </Pressable>
        </View>
      )}

      {/* Primary action */}
      {!account && mode === 'live' ? (
        <WalletUiConnectButton connect={connect} size="lg">
          Connect Wallet
        </WalletUiConnectButton>
      ) : (
        <Button onPress={scan} isDisabled={scanning}>
          <Button.Label>{scanning ? 'Scanning wallet…' : 'Scan wallet'}</Button.Label>
        </Button>
      )}

      {/* Compact notifications row */}
      <Pressable
        onPress={enableNotifications}
        className="flex-row items-center justify-between rounded-2xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900"
      >
        <View className="flex-1 pr-3">
          <Text className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {notificationsOn ? 'Real-drop notifications on' : 'Turn on real-drop notifications'}
          </Text>
          <Text className="mt-0.5 text-xs" style={{ color: mutedColor }}>
            Checks every 15 min · only pings for new real drops
          </Text>
        </View>
        <View
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor: notificationsOn ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)',
          }}
        >
          <Text
            className="text-xs font-bold"
            style={{ color: notificationsOn ? '#10B981' : mutedColor }}
          >
            {notificationsOn ? 'Active' : 'Enable'}
          </Text>
        </View>
      </Pressable>

      {error && (
        <View
          className="rounded-xl border px-3.5 py-2.5"
          style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.35)' }}
        >
          <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
        </View>
      )}

      {/* Stats row + classified sections */}
      {result && (
        <View className="gap-4">
          <View className="flex-row gap-2.5">
            <View
              className="flex-1 rounded-2xl border bg-white p-3 dark:bg-neutral-900"
              style={{ borderColor: 'rgba(16, 185, 129, 0.35)' }}
            >
              <Text className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#10B981' }}>
                Real ({result.real.length})
              </Text>
              <Text className="mt-1 text-base font-bold text-neutral-900 dark:text-neutral-100" numberOfLines={1}>
                {formatCompactUsd(result.realUsdTotal)}
              </Text>
            </View>

            <View
              className="flex-1 rounded-2xl border bg-white p-3 dark:bg-neutral-900"
              style={{ borderColor: 'rgba(245, 158, 11, 0.3)' }}
            >
              <Text className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#F59E0B' }}>
                Spam
              </Text>
              <Text className="mt-1 text-base font-bold text-neutral-900 dark:text-neutral-100" numberOfLines={1}>
                {result.spam.length} muted
              </Text>
            </View>

            <View
              className="flex-1 rounded-2xl border bg-white p-3 dark:bg-neutral-900"
              style={{ borderColor: 'rgba(56, 189, 248, 0.3)' }}
            >
              <Text className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: '#38BDF8' }}>
                Dead ({result.dead.length})
              </Text>
              <Text className="mt-1 text-base font-bold text-neutral-900 dark:text-neutral-100" numberOfLines={1}>
                {formatSol(result.deadRentSolTotal)}
              </Text>
            </View>
          </View>

          {/* Real holdings */}
          <View className="gap-2.5">
            <Text className="text-sm font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Real Drops · {formatCompactUsd(result.realUsdTotal)}
            </Text>
            {result.real.length === 0 ? (
              <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <Text className="text-xs leading-4" style={{ color: mutedColor }}>
                  No holdings above $5 with over $10K liquidity found in this scan.
                </Text>
              </View>
            ) : (
              result.real.map((holding) => (
                <HoldingCard key={holding.mint} holding={holding} onPress={() => openHolding(holding)} />
              ))
            )}
          </View>

          {/* Dead accounts */}
          <View className="gap-2.5">
            <Text className="text-sm font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Dead Accounts · {formatSol(result.deadRentSolTotal)} Reclaimable
            </Text>
            {result.dead.length === 0 ? (
              <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <Text className="text-xs" style={{ color: mutedColor }}>
                  No empty token accounts found.
                </Text>
              </View>
            ) : (
              result.dead.map((holding) => (
                <HoldingCard key={holding.mint} holding={holding} onPress={() => openHolding(holding)} />
              ))
            )}
          </View>

          {/* Spam holdings */}
          <View className="gap-2.5">
            <Text className="text-sm font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              Spam Filtered · {result.spam.length}
            </Text>
            {result.spam.length === 0 ? (
              <View className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <Text className="text-xs" style={{ color: mutedColor }}>
                  No spam tokens detected.
                </Text>
              </View>
            ) : (
              result.spam.map((holding) => (
                <HoldingCard key={holding.mint} holding={holding} onPress={() => openHolding(holding)} />
              ))
            )}
          </View>
        </View>
      )}

      <Text className="pb-4 text-xs" style={{ color: mutedColor }}>
        Data by CoinGecko · Onchain wallet balances, transfers, trades, and PnL.
      </Text>

      {/* Bottom-sheet modal for Sweep / Close / Spam detail */}
      <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable
          onPress={closeSheet}
          className="flex-1 justify-end"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="max-h-[82%] rounded-t-3xl border-t border-neutral-200 bg-white px-5 pb-8 pt-5 dark:border-neutral-800 dark:bg-neutral-950"
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <View className="gap-4">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1 pr-3">
                      <Text className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
                        {selected.symbol} · {selected.name}
                      </Text>
                      <Text className="mt-1 text-xs leading-4" style={{ color: mutedColor }}>
                        {selected.reason}
                      </Text>
                    </View>
                    <Pressable onPress={closeSheet} className="rounded-xl bg-neutral-100 px-3 py-1.5 dark:bg-neutral-900">
                      <Text className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">Done</Text>
                    </Pressable>
                  </View>

                  {/* Metrics strip */}
                  <View className="flex-row gap-2">
                    <View className="flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-[11px]" style={{ color: mutedColor }}>
                        Value
                      </Text>
                      <Text className="mt-0.5 text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        {formatCompactUsd(selected.usdValue)}
                      </Text>
                    </View>
                    <View className="flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-[11px]" style={{ color: mutedColor }}>
                        Liquidity
                      </Text>
                      <Text className="mt-0.5 text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        {selected.liquidityUsd === null ? 'N/A' : formatCompactUsd(selected.liquidityUsd)}
                      </Text>
                    </View>
                    <View className="flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-[11px]" style={{ color: mutedColor }}>
                        Balance
                      </Text>
                      <Text className="mt-0.5 text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        {formatTokenAmount(selected.balanceUi)}
                      </Text>
                    </View>
                  </View>

                  {/* Sweep controls for Real holdings */}
                  {selected.kind === 'real' && (
                    <View className="gap-3">
                      <Text className="text-sm font-bold text-neutral-900 dark:text-neutral-100">Sweep into</Text>
                      <View className="flex-row gap-2">
                        {(['SOL', 'USDC', 'SKR'] as const).map((target) => {
                          const active = sweepTarget === target
                          return (
                            <Pressable
                              key={target}
                              onPress={() => {
                                setSweepTarget(target)
                                setQuote(null)
                                setSheetError(null)
                                setSheetStatus(null)
                              }}
                              className="flex-1 items-center rounded-xl border py-2.5"
                              style={{
                                borderColor: active ? '#10B981' : isDark ? '#334155' : '#D1D5DB',
                                backgroundColor: active ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                              }}
                            >
                              <Text
                                className="text-xs font-bold"
                                style={{ color: active ? '#10B981' : mutedColor }}
                              >
                                {target}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </View>

                      {mode === 'live' ? (
                        <View className="gap-2.5">
                          <Button onPress={getQuote} isDisabled={busy}>
                            <Button.Label>{busy && !quote ? 'Fetching quote…' : 'Get Jupiter quote'}</Button.Label>
                          </Button>
                          {quote && (
                            <View className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                              <Text className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                                {formatTokenAmount(selected.balanceUi)} {selected.symbol} → ~{formattedQuoteOut}{' '}
                                {sweepTarget}
                              </Text>
                              <Text className="mt-0.5 text-[11px]" style={{ color: mutedColor }}>
                                Price impact: {quote.priceImpactPct || '0'}% · Jupiter v6
                              </Text>
                            </View>
                          )}
                          <Button onPress={sweep} isDisabled={busy || !quote}>
                            <Button.Label>{busy && quote ? 'Waiting for wallet…' : 'Sign swap in wallet'}</Button.Label>
                          </Button>
                          <Text className="text-[11px]" style={{ color: mutedColor }}>
                            Swaps route through Jupiter on {cluster.label} and require your wallet signature.
                          </Text>
                        </View>
                      ) : (
                        <Button onPress={sweep}>
                          <Button.Label>Simulate sweep into {sweepTarget} (demo)</Button.Label>
                        </Button>
                      )}
                    </View>
                  )}

                  {/* Close controls for Dead holdings */}
                  {selected.kind === 'dead' && (
                    <View className="gap-3">
                      <Text className="text-xs leading-5 text-neutral-700 dark:text-neutral-300">
                        Closing this zero-balance SPL token account returns about {formatSol(selected.rentSol)} of rent
                        directly to your wallet.
                      </Text>
                      <Button onPress={closeAccount} isDisabled={busy}>
                        <Button.Label>
                          {busy
                            ? 'Waiting for wallet…'
                            : mode === 'demo'
                              ? 'Simulate close (demo)'
                              : 'Close account in wallet'}
                        </Button.Label>
                      </Button>
                    </View>
                  )}

                  {/* Spam explanation */}
                  {selected.kind === 'spam' && (
                    <Text className="text-xs leading-5" style={{ color: mutedColor }}>
                      DropSieve does not prove this token is a drainer. It only shows the token fails the $5 value and
                      $10K liquidity sieve, so it stays silent and out of your notifications.
                    </Text>
                  )}

                  {sheetError && (
                    <View
                      className="rounded-xl border px-3 py-2.5"
                      style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                    >
                      <Text className="text-xs text-red-600 dark:text-red-400">{sheetError}</Text>
                    </View>
                  )}

                  {sheetStatus && (
                    <View
                      className="rounded-xl border px-3 py-2.5"
                      style={{ backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.35)' }}
                    >
                      <Text className="text-xs leading-4 text-emerald-700 dark:text-emerald-300">{sheetStatus}</Text>
                    </View>
                  )}

                  <Text className="text-[11px]" style={{ color: mutedColor }}>
                    Data by CoinGecko
                  </Text>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </ShellUiPage>
  )
}
