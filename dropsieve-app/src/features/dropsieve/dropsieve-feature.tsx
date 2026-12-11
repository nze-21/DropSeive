import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { CoinGeckoClient } from '@/lib/coingecko/client'
import { getProxyBaseUrl } from '@/lib/config'
import { DEMO_HOLDINGS, DEMO_NOTE, DEMO_PNL, DEMO_TRADES, DEMO_TRANSFERS } from '@/lib/demo/seed'
import { registerBackgroundCheck, scheduleBackgroundNotifications } from '@/lib/notifications/background'
import {
  loadMintSet,
  saveMintSet,
  saveWalletAddress,
  SEEN_MINTS_KEY,
  WATCHED_MINTS_KEY,
} from '@/lib/notifications/storage'
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import { findNewRealDrops, mintSet, sieveHoldings } from '@/lib/sieve/sieve'
import type { ClassifiedHolding, Holding, PnlSummary, SieveResult, Trade, Transfer } from '@/lib/sieve/types'
import { SWEEP_TARGETS, type SweepTarget } from '@/lib/solana/constants'
import { signAndSendCloseAccount, signAndSendCloseAllAccounts } from '@/lib/solana/close-account'
import { fetchSwapQuote, signAndSendSwap, type SwapQuote } from '@/lib/solana/swap'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { ActivityPnlView } from './ui/activity-pnl-view'
import { CategoryPanel } from './ui/category-panel'
import { LandingView } from './ui/landing-view'
import { TOKENS } from './ui/tokens'

const SCAN_STAGES = [
  'Reading wallet balances from CoinGecko…',
  'Checking 24h prices and pool liquidity above $10K…',
  'Sorting real, pending, spam, and dead accounts…',
] as const

type Mode = 'live' | 'demo'
type ViewTab = 'holdings' | 'activity'
type BatchModalMode = 'sweep-all' | 'close-all' | null

interface ToastBanner {
  title: string
  body: string
}

function formatChangeLabel(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—'
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct.toFixed(2)}%`
}

function ScanningLedger({ stageIndex }: { stageIndex: number }) {
  const [pulse] = useState(() => new Animated.Value(0.45))
  const [sweep] = useState(() => new Animated.Value(0))

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    )
    const sweepLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    )
    pulseLoop.start()
    sweepLoop.start()
    return () => {
      pulseLoop.stop()
      sweepLoop.stop()
    }
  }, [pulse, sweep])

  const barTranslate = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 280],
  })

  return (
    <View
      style={{
        backgroundColor: TOKENS.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: TOKENS.border,
        overflow: 'hidden',
      }}
    >
      <View style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ActivityIndicator size="small" color={TOKENS.accent} />
          <Text style={{ color: TOKENS.ink, fontSize: 13, fontWeight: '600', flex: 1 }}>
            {SCAN_STAGES[stageIndex % SCAN_STAGES.length]}
          </Text>
        </View>
        <View style={{ height: 3, backgroundColor: TOKENS.surfaceMuted, overflow: 'hidden', borderRadius: 3 }}>
          <Animated.View
            style={{
              width: 120,
              height: 3,
              backgroundColor: TOKENS.accent,
              transform: [{ translateX: barTranslate }],
            }}
          />
        </View>
      </View>

      {[0, 1, 2].map((idx) => (
        <Animated.View
          key={idx}
          style={{
            borderTopWidth: 1,
            borderTopColor: TOKENS.border,
            paddingHorizontal: 16,
            paddingVertical: 15,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            opacity: pulse,
          }}
        >
          <View style={{ gap: 7, flex: 1 }}>
            <View style={{ width: '36%', height: 11, borderRadius: 5, backgroundColor: TOKENS.skeleton }} />
            <View style={{ width: '58%', height: 9, borderRadius: 5, backgroundColor: TOKENS.skeletonSoft }} />
          </View>
          <View style={{ width: 58, height: 12, borderRadius: 5, backgroundColor: TOKENS.skeleton }} />
        </Animated.View>
      ))}
    </View>
  )
}

export function DropSieveFeature() {
  const { account, connect, disconnect, signTransactions } = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const [mode, setMode] = useState<Mode>('demo')
  const [viewTab, setViewTab] = useState<ViewTab>('holdings')
  const [entered, setEntered] = useState(false)
  const [result, setResult] = useState<SieveResult | null>(null)
  const [pnl, setPnl] = useState<PnlSummary | null>(null)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [trades, setTrades] = useState<Trade[]>([])
  const [batchModal, setBatchModal] = useState<BatchModalMode>(null)
  const [batchStatus, setBatchStatus] = useState<string | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanStage, setScanStage] = useState(0)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<ClassifiedHolding | null>(null)
  const [sweepTarget, setSweepTarget] = useState<SweepTarget>('SOL')
  const [quote, setQuote] = useState<SwapQuote | null>(null)
  const [busy, setBusy] = useState(false)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [sheetStatus, setSheetStatus] = useState<string | null>(null)
  const [notificationsOn, setNotificationsOn] = useState(false)
  const [toast, setToast] = useState<ToastBanner | null>(null)
  const [watchedMints, setWatchedMints] = useState<Set<string>>(() => loadMintSet(WATCHED_MINTS_KEY))
  const seenRef = useRef<Set<string>>(loadMintSet(SEEN_MINTS_KEY))
  const rawHoldingsRef = useRef<Holding[]>([])
  const [toastAnim] = useState(() => new Animated.Value(0))
  const proxyUrl = getProxyBaseUrl()

  useEffect(() => {
    saveWalletAddress(account?.address ?? null)
  }, [account])

  useEffect(() => {
    if (!scanning) return
    const interval = setInterval(() => {
      setScanStage((prev) => (prev + 1) % SCAN_STAGES.length)
    }, 550)
    return () => clearInterval(interval)
  }, [scanning])

  useEffect(() => {
    if (!toast) return
    toastAnim.setValue(0)
    Animated.timing(toastAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
    const timer = setTimeout(() => setToast(null), 5500)
    return () => clearTimeout(timer)
  }, [toast, toastAnim])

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

  const handleConnect = useCallback(async () => {
    setError(null)
    setConnecting(true)
    try {
      await connect()
      setMode('live')
      setEntered(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect wallet.')
    } finally {
      setConnecting(false)
    }
  }, [connect])

  const watchForLaunch = useCallback((mint: string) => {
    setWatchedMints((prev) => {
      const next = new Set(prev)
      next.add(mint)
      saveMintSet(WATCHED_MINTS_KEY, next)
      if (rawHoldingsRef.current.length > 0) {
        setResult(sieveHoldings(rawHoldingsRef.current, undefined, next))
      }
      return next
    })
    setSelected((curr) => (curr && curr.mint === mint ? null : curr))
    setToast({
      title: 'Moved to Pending',
      body: 'Background checks re-evaluate every 15 minutes and alert you if it passes $5 + $10K liquidity.',
    })
  }, [])

  const stopWatching = useCallback((mint: string) => {
    setWatchedMints((prev) => {
      const next = new Set(prev)
      next.delete(mint)
      saveMintSet(WATCHED_MINTS_KEY, next)
      if (rawHoldingsRef.current.length > 0) {
        setResult(sieveHoldings(rawHoldingsRef.current, undefined, next))
      }
      return next
    })
    setSelected(null)
  }, [])

  const scan = useCallback(
    async (overrideMode?: Mode) => {
      const activeMode = overrideMode ?? mode
      setError(null)
      setSelected(null)
      setQuote(null)
      setSheetError(null)
      setSheetStatus(null)
      setScanStage(0)
      setScanning(true)
      try {
        if (activeMode === 'demo') {
          await new Promise((r) => setTimeout(r, 900))
          rawHoldingsRef.current = DEMO_HOLDINGS
          const demoResult = sieveHoldings(DEMO_HOLDINGS, undefined, watchedMints)
          const firstReal = demoResult.real[0]
          if (firstReal) {
            setToast({
              title: `Demo alert: ${firstReal.symbol} (${formatCompactUsd(firstReal.usdValue)})`,
              body: 'Passed the $5 value and $10K liquidity sieve. Pending and spam stayed silent.',
            })
          }
          seenRef.current = mintSet(demoResult.real)
          saveMintSet(SEEN_MINTS_KEY, seenRef.current)
          setResult(demoResult)
          setPnl(DEMO_PNL)
          setTransfers(DEMO_TRANSFERS)
          setTrades(DEMO_TRADES)
          return
        }
        const cg = CoinGeckoClient.fromEnv()
        if (!cg) {
          throw new Error('No proxy set. Set EXPO_PUBLIC_DROPSIEVE_PROXY_URL, or use Demo mode.')
        }
        if (!account) throw new Error('Connect a wallet first.')
        const holdings = await cg.getBalances(account.address)
        const [pnlRes, transfersRes, tradesRes] = await Promise.allSettled([
          cg.getPnl(account.address),
          cg.getTransfers(account.address),
          cg.getTrades(account.address),
        ])
        rawHoldingsRef.current = holdings
        const scanned = sieveHoldings(holdings, undefined, watchedMints)
        const newDrops = findNewRealDrops(seenRef.current, scanned)
        if (newDrops.length > 0 && notificationsOn) {
          setToast({
            title: `New real drop: ${newDrops.map((h) => h.symbol).join(', ')}`,
            body: 'Passed the $5 value and $10K liquidity sieve.',
          })
        }
        seenRef.current = mintSet(scanned.real)
        saveMintSet(SEEN_MINTS_KEY, seenRef.current)
        setResult(scanned)
        setPnl(pnlRes.status === 'fulfilled' ? pnlRes.value : null)
        setTransfers(transfersRes.status === 'fulfilled' ? transfersRes.value : [])
        setTrades(tradesRes.status === 'fulfilled' ? tradesRes.value : [])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Scan failed.')
      } finally {
        setScanning(false)
      }
    },
    [account, mode, notificationsOn, watchedMints],
  )

  const handleEnterDemo = useCallback(() => {
    setMode('demo')
    setEntered(true)
    void scan('demo')
  }, [scan])

  const enableNotifications = useCallback(async () => {
    try {
      await scheduleBackgroundNotifications()
      await registerBackgroundCheck()
      setNotificationsOn(true)
      setToast({
        title: 'Background alerts enabled',
        body: 'Checks every 15 minutes. Only new real drops ping you.',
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
        throw new Error(`This holding is already ${sweepTarget}. Pick a different target.`)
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
        `Demo sweep simulated — no transaction sent. Live, this swaps ${formatTokenAmount(selected.balanceUi)} ${selected.symbol} into ${sweepTarget} via Jupiter, signed in your wallet.`,
      )
      return
    }
    if (!quote || !account) {
      setSheetError('Get a Jupiter quote before signing.')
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
        `Demo close simulated — no transaction sent. Live, this closes the empty ${selected.symbol} token account and returns ~${formatSol(selected.rentSol)} of rent.`,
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

  const sweepAllReal = useCallback(async () => {
    if (!result || result.real.length === 0) return
    setBatchError(null)
    setBatchStatus(null)
    const eligible = result.real.filter((h) => h.mint !== SWEEP_TARGETS[sweepTarget].mint)
    if (eligible.length === 0) {
      setBatchError(`All real holdings are already ${sweepTarget}. Pick a different target.`)
      return
    }
    if (mode === 'demo') {
      const totalUsd = eligible.reduce((sum, h) => sum + h.usdValue, 0)
      setBatchStatus(
        `Demo batch sweep simulated — no transaction sent. Live, this quotes and swaps ${eligible.length} real holding${eligible.length === 1 ? '' : 's'} (${formatCompactUsd(totalUsd)}) into ${sweepTarget} via Jupiter, signed in your wallet.`,
      )
      return
    }
    if (!account || !proxyUrl) {
      setBatchError('Connect a wallet with a live proxy configured first.')
      return
    }
    setBusy(true)
    const outcomes: string[] = []
    try {
      for (const holding of eligible) {
        const amount =
          holding.balanceRaw && /^\d+$/.test(holding.balanceRaw) && Number(holding.balanceRaw) > 0
            ? holding.balanceRaw
            : String(Math.floor(holding.balanceUi * 10 ** holding.decimals))
        try {
          const q = await fetchSwapQuote({
            proxyBaseUrl: proxyUrl,
            inputMint: holding.mint,
            outputMint: SWEEP_TARGETS[sweepTarget].mint,
            amount,
          })
          const res = await signAndSendSwap({
            proxyBaseUrl: proxyUrl,
            quote: q,
            userPublicKey: account.address,
            client,
            signTransactions,
            account,
          })
          outcomes.push(`${holding.symbol}: swept (${res.signature.slice(0, 10)}…)`)
        } catch (err) {
          outcomes.push(`${holding.symbol}: ${err instanceof Error ? err.message : 'failed'}`)
        }
      }
      setBatchStatus(outcomes.join('\n'))
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, proxyUrl, result, signTransactions, sweepTarget])

  const closeAllDead = useCallback(async () => {
    if (!result || result.dead.length === 0) return
    setBatchError(null)
    setBatchStatus(null)
    if (mode === 'demo') {
      setBatchStatus(
        `Demo batch close simulated — no transaction sent. Live, this closes all ${result.dead.length} empty token accounts in a batched SPL Token transaction and returns ~${formatSol(result.deadRentSolTotal)} of rent.`,
      )
      return
    }
    if (!account) {
      setBatchError('Connect a wallet first.')
      return
    }
    setBusy(true)
    try {
      const res = await signAndSendCloseAllAccounts({
        client,
        account,
        signTransactions,
        holdings: result.dead.map((h) => ({ mint: h.mint, tokenAccount: h.tokenAccount })),
      })
      setBatchStatus(
        `Closed ${res.closedCount} empty accounts. Reclaimed ~${formatSol(result.deadRentSolTotal)}.\n${res.explorerUrls.join('\n')}`,
      )
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Batch close failed.')
    } finally {
      setBusy(false)
    }
  }, [account, client, mode, result, signTransactions])

  const outputDecimals = SWEEP_TARGETS[sweepTarget].decimals
  const formattedQuoteOut = quote ? formatTokenAmount(Number(quote.outAmount) / 10 ** outputDecimals) : null

  if (!entered) {
    return (
      <ShellUiPage>
        <LandingView
          connecting={connecting}
          error={error}
          onConnectLive={handleConnect}
          onEnterDemo={handleEnterDemo}
        />
      </ShellUiPage>
    )
  }

  return (
    <ShellUiPage>
      {/* Non-blocking top notification toast */}
      {toast && (
        <Animated.View
          style={{
            opacity: toastAnim,
            transform: [
              {
                translateY: toastAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-10, 0],
                }),
              },
            ],
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: TOKENS.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: TOKENS.borderTint,
            borderLeftWidth: 4,
            borderLeftColor: TOKENS.gain,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: TOKENS.ink, fontSize: 13, fontWeight: '700' }}>{toast.title}</Text>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12, lineHeight: 16 }}>{toast.body}</Text>
          </View>
          <Pressable onPress={() => setToast(null)} hitSlop={8}>
            <Ionicons name="close" size={17} color={TOKENS.inkMuted} />
          </Pressable>
        </Animated.View>
      )}

      {/* Pastel blue/green wallet portfolio hero */}
      <View
        style={{
          backgroundColor: TOKENS.surfaceTint,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: TOKENS.borderTint,
          padding: 18,
          gap: 16,
        }}
      >
        {/* Top bar: Live/Demo switcher + wallet address */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: TOKENS.surface,
              borderRadius: 12,
              padding: 3,
              borderWidth: 1,
              borderColor: TOKENS.border,
            }}
          >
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
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                    borderRadius: 9,
                    backgroundColor: active ? TOKENS.accent : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: active ? TOKENS.accentInk : TOKENS.inkSecondary,
                      fontSize: 13,
                      fontWeight: '600',
                    }}
                  >
                    {m === 'live' ? 'Live' : 'Demo'}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {mode === 'live' && account ? (
            <Pressable
              onPress={() => disconnect()}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: TOKENS.surface,
                borderWidth: 1,
                borderColor: TOKENS.border,
              }}
            >
              <Text style={{ color: TOKENS.ink, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                {ellipsify(account.address, 4)}
              </Text>
              <Ionicons name="log-out-outline" size={14} color={TOKENS.inkMuted} />
            </Pressable>
          ) : (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 9,
                backgroundColor: mode === 'demo' ? TOKENS.warnSoft : TOKENS.surface,
              }}
            >
              <Text style={{ color: mode === 'demo' ? TOKENS.warn : TOKENS.inkMuted, fontSize: 12, fontWeight: '600' }}>
                {mode === 'demo' ? 'Demo wallet' : 'Disconnected'}
              </Text>
            </View>
          )}
        </View>

        {/* Portfolio total */}
        <View style={{ gap: 4 }}>
          <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, fontWeight: '500' }}>Verified portfolio balance</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <Text
              style={{
                color: TOKENS.ink,
                fontSize: 36,
                fontWeight: '800',
                letterSpacing: -1,
                fontVariant: ['tabular-nums'],
              }}
            >
              {result ? formatCompactUsd(result.realUsdTotal) : '$0.00'}
            </Text>
            <View
              style={{
                backgroundColor: TOKENS.surfaceBlue,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderWidth: 1,
                borderColor: TOKENS.border,
              }}
            >
              <Text style={{ color: TOKENS.sky, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                +{result ? formatSol(result.deadRentSolTotal) : '0 SOL'} rent
              </Text>
            </View>
          </View>
          {mode === 'demo' && <Text style={{ color: TOKENS.warn, fontSize: 12, marginTop: 2 }}>{DEMO_NOTE}</Text>}
        </View>

        {/* Stats row */}
        <View
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderTopColor: TOKENS.borderTint,
            paddingTop: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Real</Text>
            <Text style={{ color: TOKENS.gain, fontSize: 16, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {result ? result.real.length : '—'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Pending</Text>
            <Text style={{ color: TOKENS.ink, fontSize: 16, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {result ? result.pending.length : '—'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Spam</Text>
            <Text style={{ color: TOKENS.warn, fontSize: 16, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {result ? result.spam.length : '—'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Dead</Text>
            <Text style={{ color: TOKENS.sky, fontSize: 16, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] }}>
              {result ? result.dead.length : '—'}
            </Text>
          </View>
        </View>

        {/* Wallet action buttons */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!account && mode === 'live' ? (
            <Pressable
              onPress={handleConnect}
              disabled={connecting}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: TOKENS.accent,
                borderRadius: 14,
                paddingVertical: 14,
                opacity: connecting ? 0.72 : pressed ? 0.88 : 1,
              })}
            >
              {connecting && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
              <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                {connecting ? 'Connecting…' : 'Connect wallet'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => scan()}
              disabled={scanning}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: TOKENS.accent,
                borderRadius: 14,
                paddingVertical: 14,
                opacity: scanning ? 0.75 : pressed ? 0.88 : 1,
              })}
            >
              {scanning && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
              <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                {scanning ? 'Scanning…' : result ? 'Refresh scan' : 'Scan wallet'}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={enableNotifications}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingHorizontal: 14,
              borderRadius: 14,
              backgroundColor: notificationsOn ? TOKENS.gainSoft : TOKENS.surface,
              borderWidth: 1,
              borderColor: notificationsOn ? TOKENS.borderTint : TOKENS.border,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons
              name={notificationsOn ? 'notifications' : 'notifications-outline'}
              size={17}
              color={notificationsOn ? TOKENS.gain : TOKENS.inkSecondary}
            />
            <Text style={{ color: notificationsOn ? TOKENS.gain : TOKENS.ink, fontSize: 13, fontWeight: '600' }}>
              {notificationsOn ? 'Alerts on' : 'Alerts'}
            </Text>
          </Pressable>
        </View>
      </View>

      {mode === 'live' && !proxyUrl && (
        <Text style={{ color: TOKENS.warn, fontSize: 12 }}>
          No proxy set. Live mode needs EXPO_PUBLIC_DROPSIEVE_PROXY_URL.
        </Text>
      )}
      {error && <Text style={{ color: TOKENS.loss, fontSize: 13 }}>{error}</Text>}

      {/* Active scanning ledger */}
      {scanning && <ScanningLedger stageIndex={scanStage} />}

      {/* View Switcher: Holdings | Activity & PnL */}
      {!scanning && result && (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: TOKENS.surface,
            borderRadius: 14,
            padding: 4,
            borderWidth: 1,
            borderColor: TOKENS.border,
          }}
        >
          {(
            [
              { id: 'holdings', label: 'Holdings' },
              { id: 'activity', label: 'Activity & PnL' },
            ] as const
          ).map((tab) => {
            const active = viewTab === tab.id
            return (
              <Pressable
                key={tab.id}
                onPress={() => setViewTab(tab.id)}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: active ? TOKENS.surfaceTint : 'transparent',
                }}
              >
                <Text
                  style={{
                    color: active ? TOKENS.accent : TOKENS.inkSecondary,
                    fontSize: 13,
                    fontWeight: '700',
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      )}

      {/* Activity & PnL view */}
      {!scanning && result && viewTab === 'activity' && (
        <ActivityPnlView pnl={pnl} transfers={transfers} trades={trades} isDemo={mode === 'demo'} />
      )}

      {/* Bounded-height scrollable category panels: Real -> Pending -> Spam -> Dead */}
      {!scanning && result && viewTab === 'holdings' && (
        <View style={{ gap: 14 }}>
          <CategoryPanel
            title="Real holdings"
            summary={formatCompactUsd(result.realUsdTotal)}
            summaryColor={TOKENS.gain}
            emptyText="No holdings above $5 with over $10K liquidity in this scan."
            items={result.real}
            maxHeight={320}
            defaultOpen
            onSelect={openHolding}
            footerActionLabel={
              result.real.length > 0
                ? `Sweep all real (${result.real.length}) · ${formatCompactUsd(result.realUsdTotal)}`
                : undefined
            }
            onFooterAction={() => {
              setBatchError(null)
              setBatchStatus(null)
              setBatchModal('sweep-all')
            }}
          />
          <CategoryPanel
            title="Pending"
            summary="Watching"
            summaryColor={TOKENS.inkSecondary}
            emptyText="No unpriced or watched tokens waiting for a market."
            items={result.pending}
            maxHeight={240}
            defaultOpen={result.pending.length > 0}
            onSelect={openHolding}
          />
          <CategoryPanel
            title="Spam filtered"
            summary="Muted"
            summaryColor={TOKENS.warn}
            emptyText="No spam tokens detected."
            items={result.spam}
            maxHeight={240}
            defaultOpen={result.real.length === 0 && result.pending.length === 0 && result.dead.length === 0}
            onSelect={openHolding}
            onWatchForLaunch={watchForLaunch}
          />
          <CategoryPanel
            title="Dead accounts"
            summary={`+${formatSol(result.deadRentSolTotal)}`}
            summaryColor={TOKENS.sky}
            emptyText="No zero-balance token accounts found."
            items={result.dead}
            maxHeight={240}
            defaultOpen
            onSelect={openHolding}
            footerActionLabel={
              result.dead.length > 0
                ? `Close all dead (${result.dead.length}) · +${formatSol(result.deadRentSolTotal)}`
                : undefined
            }
            onFooterAction={() => {
              setBatchError(null)
              setBatchStatus(null)
              setBatchModal('close-all')
            }}
          />
        </View>
      )}

      {/* Footer */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 }}>
        <Pressable onPress={() => setEntered(false)}>
          <Text style={{ color: TOKENS.inkSecondary, fontSize: 12, fontWeight: '600' }}>Overview</Text>
        </Pressable>
        <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>Data by CoinGecko</Text>
      </View>

      {/* Light Wallet Action Sheet Modal */}
      <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable
          onPress={closeSheet}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: TOKENS.backdrop }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: '85%',
              backgroundColor: TOKENS.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderTopWidth: 1,
              borderColor: TOKENS.border,
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 32,
            }}
          >
            <View
              style={{
                width: 38,
                height: 4,
                borderRadius: 99,
                backgroundColor: TOKENS.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <View style={{ gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: TOKENS.ink, fontSize: 20, fontWeight: '700' }}>
                        {selected.symbol} ({selected.name})
                      </Text>
                      <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19, marginTop: 4 }}>
                        {selected.reason}
                      </Text>
                    </View>
                    <Pressable onPress={closeSheet} hitSlop={8}>
                      <Ionicons name="close" size={21} color={TOKENS.inkMuted} />
                    </Pressable>
                  </View>

                  {/* Hairline metrics row */}
                  <View
                    style={{
                      flexDirection: 'row',
                      borderTopWidth: 1,
                      borderBottomWidth: 1,
                      borderColor: TOKENS.border,
                      paddingVertical: 12,
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: TOKENS.inkMuted, fontSize: 12 }}>Value</Text>
                      <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] }}>
                        {formatCompactUsd(selected.usdValue)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: TOKENS.inkMuted, fontSize: 12 }}>24h change</Text>
                      <Text
                        style={{
                          color:
                            selected.priceChange24hPct === null || selected.priceChange24hPct === undefined
                              ? TOKENS.inkMuted
                              : selected.priceChange24hPct >= 0
                                ? TOKENS.gain
                                : TOKENS.loss,
                          fontSize: 15,
                          fontWeight: '700',
                          marginTop: 3,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatChangeLabel(selected.priceChange24hPct)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: TOKENS.inkMuted, fontSize: 12 }}>Liquidity</Text>
                      <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] }}>
                        {selected.liquidityUsd === null ? '—' : formatCompactUsd(selected.liquidityUsd)}
                      </Text>
                    </View>
                  </View>

                  {selected.kind === 'real' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: TOKENS.ink, fontSize: 14, fontWeight: '700' }}>Sweep into</Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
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
                              style={{
                                flex: 1,
                                alignItems: 'center',
                                paddingVertical: 11,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: active ? TOKENS.accent : TOKENS.border,
                                backgroundColor: active ? TOKENS.accentSoft : TOKENS.surfaceMuted,
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? TOKENS.accent : TOKENS.inkSecondary,
                                  fontSize: 13,
                                  fontWeight: '700',
                                }}
                              >
                                {target}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </View>

                      {mode === 'live' ? (
                        <View style={{ gap: 10 }}>
                          <Pressable
                            onPress={getQuote}
                            disabled={busy}
                            style={({ pressed }) => ({
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 8,
                              backgroundColor: TOKENS.surfaceBlue,
                              borderWidth: 1,
                              borderColor: TOKENS.border,
                              borderRadius: 14,
                              paddingVertical: 13,
                              opacity: busy ? 0.7 : pressed ? 0.85 : 1,
                            })}
                          >
                            {busy && !quote && <ActivityIndicator size="small" color={TOKENS.sky} />}
                            <Text style={{ color: TOKENS.sky, fontSize: 14, fontWeight: '700' }}>
                              {busy && !quote ? 'Fetching Jupiter quote…' : 'Get Jupiter quote'}
                            </Text>
                          </Pressable>

                          {quote && (
                            <View
                              style={{
                                backgroundColor: TOKENS.surfaceTint,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: TOKENS.borderTint,
                                padding: 12,
                                gap: 3,
                              }}
                            >
                              <Text style={{ color: TOKENS.ink, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                                {formatTokenAmount(selected.balanceUi)} {selected.symbol} → ~{formattedQuoteOut}{' '}
                                {sweepTarget}
                              </Text>
                              <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>
                                Price impact {quote.priceImpactPct || '0'}% on Jupiter ({cluster.label})
                              </Text>
                            </View>
                          )}

                          <Pressable
                            onPress={sweep}
                            disabled={busy || !quote}
                            style={({ pressed }) => ({
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 8,
                              backgroundColor: TOKENS.accent,
                              borderRadius: 14,
                              paddingVertical: 14,
                              opacity: busy || !quote ? 0.45 : pressed ? 0.88 : 1,
                            })}
                          >
                            {busy && quote && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
                            <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                              {busy && quote ? 'Waiting for wallet…' : `Sign swap into ${sweepTarget}`}
                            </Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={sweep}
                          style={({ pressed }) => ({
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: TOKENS.accent,
                            borderRadius: 14,
                            paddingVertical: 14,
                            opacity: pressed ? 0.88 : 1,
                          })}
                        >
                          <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                            Simulate sweep into {sweepTarget} (demo)
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {selected.kind === 'dead' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                        Closing this zero-balance SPL token account returns about {formatSol(selected.rentSol)} of rent
                        to your wallet.
                      </Text>
                      <Pressable
                        onPress={closeAccount}
                        disabled={busy}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          backgroundColor: TOKENS.accent,
                          borderRadius: 14,
                          paddingVertical: 14,
                          opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                        })}
                      >
                        {busy && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
                        <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                          {busy
                            ? 'Waiting for wallet…'
                            : mode === 'demo'
                              ? 'Simulate close (demo)'
                              : 'Close account in wallet'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {selected.kind === 'pending' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                        No market yet — cannot verify value or liquidity. Pending holdings never send notifications and
                        cannot be swept or closed. Background checks re-evaluate Pending every 15 minutes; when one
                        passes $5 value and $10K liquidity it flips to Real and notifies you.
                      </Text>
                      {watchedMints.has(selected.mint) && (
                        <Pressable
                          onPress={() => stopWatching(selected.mint)}
                          style={({ pressed }) => ({
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: TOKENS.surfaceMuted,
                            borderWidth: 1,
                            borderColor: TOKENS.border,
                            borderRadius: 12,
                            paddingVertical: 12,
                            opacity: pressed ? 0.85 : 1,
                          })}
                        >
                          <Text style={{ color: TOKENS.ink, fontSize: 14, fontWeight: '600' }}>Stop watching</Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {selected.kind === 'spam' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                        DropSieve does not prove this token is a drainer. It only shows the token fails the $5 value and
                        $10K liquidity sieve, so it stays silent and out of your notifications.
                      </Text>
                      <Pressable
                        onPress={() => watchForLaunch(selected.mint)}
                        style={({ pressed }) => ({
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: TOKENS.surfaceMuted,
                          borderWidth: 1,
                          borderColor: TOKENS.border,
                          borderRadius: 12,
                          paddingVertical: 13,
                          opacity: pressed ? 0.85 : 1,
                        })}
                      >
                        <Text style={{ color: TOKENS.ink, fontSize: 14, fontWeight: '600' }}>Watch for launch</Text>
                      </Pressable>
                    </View>
                  )}

                  {sheetError && <Text style={{ color: TOKENS.loss, fontSize: 12, lineHeight: 17 }}>{sheetError}</Text>}
                  {sheetStatus && (
                    <View
                      style={{
                        backgroundColor: TOKENS.gainSoft,
                        borderRadius: 12,
                        padding: 12,
                      }}
                    >
                      <Text style={{ color: TOKENS.gain, fontSize: 12, lineHeight: 18, fontWeight: '600' }}>
                        {sheetStatus}
                      </Text>
                    </View>
                  )}

                  <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>Data by CoinGecko</Text>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Batch Sweep All Real / Close All Dead Modal */}
      <Modal visible={batchModal !== null} transparent animationType="slide" onRequestClose={() => setBatchModal(null)}>
        <Pressable
          onPress={() => setBatchModal(null)}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: TOKENS.backdrop }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: TOKENS.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderTopWidth: 1,
              borderColor: TOKENS.border,
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 32,
              gap: 16,
            }}
          >
            <View
              style={{
                width: 38,
                height: 4,
                borderRadius: 99,
                backgroundColor: TOKENS.border,
                alignSelf: 'center',
              }}
            />

            {batchModal === 'sweep-all' && result && (
              <View style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: TOKENS.ink, fontSize: 19, fontWeight: '700' }}>
                    Sweep all real ({result.real.length})
                  </Text>
                  <Pressable onPress={() => setBatchModal(null)} hitSlop={8}>
                    <Ionicons name="close" size={20} color={TOKENS.inkMuted} />
                  </Pressable>
                </View>

                <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                  Total real value: {formatCompactUsd(result.realUsdTotal)}. Pick a target token to sweep all eligible
                  real holdings via Jupiter.
                </Text>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['SOL', 'USDC', 'SKR'] as const).map((target) => {
                    const active = sweepTarget === target
                    return (
                      <Pressable
                        key={target}
                        onPress={() => {
                          setSweepTarget(target)
                          setBatchError(null)
                          setBatchStatus(null)
                        }}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          paddingVertical: 11,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: active ? TOKENS.accent : TOKENS.border,
                          backgroundColor: active ? TOKENS.accentSoft : TOKENS.surfaceMuted,
                        }}
                      >
                        <Text
                          style={{
                            color: active ? TOKENS.accent : TOKENS.inkSecondary,
                            fontSize: 13,
                            fontWeight: '700',
                          }}
                        >
                          {target}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>

                <Pressable
                  onPress={sweepAllReal}
                  disabled={busy}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: TOKENS.accent,
                    borderRadius: 14,
                    paddingVertical: 14,
                    opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                  })}
                >
                  {busy && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
                  <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                    {busy
                      ? 'Sweeping…'
                      : mode === 'demo'
                        ? `Simulate sweep all into ${sweepTarget} (demo)`
                        : `Sweep all into ${sweepTarget}`}
                  </Text>
                </Pressable>
              </View>
            )}

            {batchModal === 'close-all' && result && (
              <View style={{ gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: TOKENS.ink, fontSize: 19, fontWeight: '700' }}>
                    Close all dead ({result.dead.length})
                  </Text>
                  <Pressable onPress={() => setBatchModal(null)} hitSlop={8}>
                    <Ionicons name="close" size={20} color={TOKENS.inkMuted} />
                  </Pressable>
                </View>

                <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, lineHeight: 19 }}>
                  Closing all {result.dead.length} empty zero-balance SPL token accounts reclaims about{' '}
                  {formatSol(result.deadRentSolTotal)} of rent directly to your wallet (batched up to 10 accounts per
                  transaction).
                </Text>

                <Pressable
                  onPress={closeAllDead}
                  disabled={busy}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: TOKENS.accent,
                    borderRadius: 14,
                    paddingVertical: 14,
                    opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                  })}
                >
                  {busy && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
                  <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
                    {busy
                      ? 'Waiting for wallet…'
                      : mode === 'demo'
                        ? `Simulate close all (+${formatSol(result.deadRentSolTotal)})`
                        : `Close all ${result.dead.length} accounts (+${formatSol(result.deadRentSolTotal)})`}
                  </Text>
                </Pressable>
              </View>
            )}

            {batchError && <Text style={{ color: TOKENS.loss, fontSize: 12, lineHeight: 17 }}>{batchError}</Text>}
            {batchStatus && (
              <View style={{ backgroundColor: TOKENS.gainSoft, borderRadius: 12, padding: 12 }}>
                <Text style={{ color: TOKENS.gain, fontSize: 12, lineHeight: 18, fontWeight: '600' }}>
                  {batchStatus}
                </Text>
              </View>
            )}

            <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>Data by CoinGecko</Text>
          </Pressable>
        </Pressable>
      </Modal>
    </ShellUiPage>
  )
}
