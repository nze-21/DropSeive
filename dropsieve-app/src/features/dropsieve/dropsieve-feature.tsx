import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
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
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { CategoryPanel } from './ui/category-panel'
import { LandingView } from './ui/landing-view'

const storage = createMMKV({ id: 'dropsieve' })
const SEEN_MINTS_KEY = 'dropsieve:seen-mints'

const SCAN_STAGES = [
  'Reading balances from CoinGecko…',
  'Checking pool liquidity above $10K…',
  'Sorting real drops, spam, and dead accounts…',
] as const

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
}

function ScanningLedger({ stageIndex }: { stageIndex: number }) {
  const [pulse] = useState(() => new Animated.Value(0.35))
  const [sweep] = useState(() => new Animated.Value(0))

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.35,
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
        backgroundColor: '#16181C',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#24272E',
        overflow: 'hidden',
      }}
    >
      <View style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ActivityIndicator size="small" color="#F4F4F5" />
          <Text style={{ color: '#E4E4E7', fontSize: 13, fontWeight: '500', flex: 1 }}>
            {SCAN_STAGES[stageIndex % SCAN_STAGES.length]}
          </Text>
        </View>
        <View style={{ height: 2, backgroundColor: '#24272E', overflow: 'hidden', borderRadius: 2 }}>
          <Animated.View
            style={{
              width: 120,
              height: 2,
              backgroundColor: '#F4F4F5',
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
            borderTopColor: '#24272E',
            paddingHorizontal: 14,
            paddingVertical: 14,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            opacity: pulse,
          }}
        >
          <View style={{ gap: 6, flex: 1 }}>
            <View style={{ width: '34%', height: 11, borderRadius: 4, backgroundColor: '#24272E' }} />
            <View style={{ width: '58%', height: 9, borderRadius: 4, backgroundColor: '#1E2026' }} />
          </View>
          <View style={{ width: 52, height: 12, borderRadius: 4, backgroundColor: '#24272E' }} />
        </Animated.View>
      ))}
    </View>
  )
}

export function DropSieveFeature() {
  const { account, connect, disconnect, signTransactions } = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const [mode, setMode] = useState<Mode>('demo')
  const [entered, setEntered] = useState(false)
  const [result, setResult] = useState<SieveResult | null>(null)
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
  const seenRef = useRef<Set<string>>(loadSeenMints())
  const [toastAnim] = useState(() => new Animated.Value(0))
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
          const demoResult = sieveHoldings(DEMO_HOLDINGS)
          const firstReal = demoResult.real[0]
          if (firstReal) {
            setToast({
              title: `Demo alert · ${firstReal.symbol} (${formatCompactUsd(firstReal.usdValue)})`,
              body: 'Passed the $5 value and $10K liquidity sieve. Spam stayed silent.',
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
            title: `New real drop · ${newDrops.map((h) => h.symbol).join(', ')}`,
            body: 'Passed the $5 value and $10K liquidity sieve.',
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
    },
    [account, mode, notificationsOn],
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
      {/* Subtle non-blocking notification toast */}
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
            backgroundColor: '#16181C',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#24272E',
            borderLeftWidth: 3,
            borderLeftColor: '#4ADE80',
            paddingHorizontal: 13,
            paddingVertical: 11,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: '#F4F4F5', fontSize: 13, fontWeight: '600' }}>{toast.title}</Text>
            <Text style={{ color: '#A1A1AA', fontSize: 12, lineHeight: 16 }}>{toast.body}</Text>
          </View>
          <Pressable onPress={() => setToast(null)} hitSlop={8}>
            <Ionicons name="close" size={16} color="#71717A" />
          </Pressable>
        </Animated.View>
      )}

      {/* Mode switcher & wallet bar */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#16181C',
            borderRadius: 10,
            padding: 3,
            borderWidth: 1,
            borderColor: '#24272E',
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
                  paddingHorizontal: 13,
                  paddingVertical: 6,
                  borderRadius: 7,
                  backgroundColor: active ? '#272A30' : 'transparent',
                }}
              >
                <Text style={{ color: active ? '#F4F4F5' : '#71717A', fontSize: 13, fontWeight: '600' }}>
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
              borderRadius: 8,
              backgroundColor: '#16181C',
              borderWidth: 1,
              borderColor: '#24272E',
            }}
          >
            <Text style={{ color: '#E4E4E7', fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] }}>
              {ellipsify(account.address, 4)}
            </Text>
            <Ionicons name="log-out-outline" size={13} color="#71717A" />
          </Pressable>
        ) : (
          <Text style={{ color: mode === 'demo' ? '#FBBF24' : '#71717A', fontSize: 12, fontWeight: '500' }}>
            {mode === 'demo' ? 'Demo data' : 'Not connected'}
          </Text>
        )}
      </View>

      {/* Open ledger balance block directly on canvas */}
      <View style={{ gap: 6, paddingVertical: 4 }}>
        <Text style={{ color: '#A1A1AA', fontSize: 13 }}>Real drops value</Text>
        <Text
          style={{
            color: '#F4F4F5',
            fontSize: 40,
            fontWeight: '700',
            letterSpacing: -1.2,
            fontVariant: ['tabular-nums'],
          }}
        >
          {result ? formatCompactUsd(result.realUsdTotal) : '$0.00'}
        </Text>
        <Text style={{ color: '#A1A1AA', fontSize: 13, fontVariant: ['tabular-nums'] }}>
          {result
            ? `${result.real.length} real · ${result.spam.length} spam muted · ${formatSol(result.deadRentSolTotal)} rent`
            : mode === 'demo'
              ? DEMO_NOTE
              : 'Real only above $5 value and $10K pool liquidity.'}
        </Text>
      </View>

      {/* Action row: Primary Scan/Connect + Alerts toggle button */}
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
              backgroundColor: '#F4F4F5',
              borderRadius: 12,
              paddingVertical: 14,
              opacity: connecting ? 0.7 : pressed ? 0.86 : 1,
            })}
          >
            {connecting && <ActivityIndicator size="small" color="#0E0F11" />}
            <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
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
              backgroundColor: '#F4F4F5',
              borderRadius: 12,
              paddingVertical: 14,
              opacity: scanning ? 0.75 : pressed ? 0.86 : 1,
            })}
          >
            {scanning && <ActivityIndicator size="small" color="#0E0F11" />}
            <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
              {scanning ? 'Scanning…' : result ? 'Scan again' : 'Scan wallet'}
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
            borderRadius: 12,
            backgroundColor: '#16181C',
            borderWidth: 1,
            borderColor: notificationsOn ? '#4ADE80' : '#24272E',
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <Ionicons
            name={notificationsOn ? 'notifications' : 'notifications-outline'}
            size={17}
            color={notificationsOn ? '#4ADE80' : '#A1A1AA'}
          />
          <Text style={{ color: notificationsOn ? '#4ADE80' : '#E4E4E7', fontSize: 13, fontWeight: '600' }}>
            {notificationsOn ? 'Alerts on' : 'Alerts'}
          </Text>
        </Pressable>
      </View>

      {mode === 'live' && !proxyUrl && (
        <Text style={{ color: '#FBBF24', fontSize: 12 }}>
          No proxy set. Live mode needs EXPO_PUBLIC_DROPSIEVE_PROXY_URL.
        </Text>
      )}
      {error && <Text style={{ color: '#F87171', fontSize: 13 }}>{error}</Text>}

      {/* Active scanning animation */}
      {scanning && <ScanningLedger stageIndex={scanStage} />}

      {/* Bounded-height scrollable category ledgers */}
      {!scanning && result && (
        <View style={{ gap: 12 }}>
          <CategoryPanel
            title="Real drops"
            summary={formatCompactUsd(result.realUsdTotal)}
            accent="#4ADE80"
            emptyText="No holdings above $5 with over $10K liquidity in this scan."
            items={result.real}
            maxHeight={280}
            defaultOpen
            onSelect={openHolding}
          />
          <CategoryPanel
            title="Dead accounts"
            summary={formatSol(result.deadRentSolTotal)}
            accent="#7DD3FC"
            emptyText="No zero-balance token accounts found."
            items={result.dead}
            maxHeight={240}
            defaultOpen
            onSelect={openHolding}
          />
          <CategoryPanel
            title="Spam filtered"
            summary="Muted"
            accent="#FBBF24"
            emptyText="No spam tokens detected."
            items={result.spam}
            maxHeight={240}
            defaultOpen={result.real.length === 0 && result.dead.length === 0}
            onSelect={openHolding}
          />
        </View>
      )}

      {/* Footer */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
        <Pressable onPress={() => setEntered(false)}>
          <Text style={{ color: '#71717A', fontSize: 12 }}>← Overview</Text>
        </Pressable>
        <Text style={{ color: '#52525B', fontSize: 11 }}>Data by CoinGecko</Text>
      </View>

      {/* Bottom Sheet for Sweep / Close / Detail */}
      <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable
          onPress={closeSheet}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.65)' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: '84%',
              backgroundColor: '#16181C',
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              borderTopWidth: 1,
              borderColor: '#24272E',
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 32,
            }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 99,
                backgroundColor: '#3F3F46',
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <View style={{ gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#F4F4F5', fontSize: 19, fontWeight: '700' }}>
                        {selected.symbol} · {selected.name}
                      </Text>
                      <Text style={{ color: '#A1A1AA', fontSize: 13, lineHeight: 19, marginTop: 4 }}>
                        {selected.reason}
                      </Text>
                    </View>
                    <Pressable onPress={closeSheet} hitSlop={8}>
                      <Ionicons name="close" size={20} color="#A1A1AA" />
                    </Pressable>
                  </View>

                  {/* Hairline metrics row */}
                  <View
                    style={{
                      flexDirection: 'row',
                      borderTopWidth: 1,
                      borderBottomWidth: 1,
                      borderColor: '#24272E',
                      paddingVertical: 12,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#71717A', fontSize: 12 }}>Value</Text>
                      <Text style={{ color: '#F4F4F5', fontSize: 15, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] }}>
                        {formatCompactUsd(selected.usdValue)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#71717A', fontSize: 12 }}>Liquidity</Text>
                      <Text style={{ color: '#F4F4F5', fontSize: 15, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] }}>
                        {selected.liquidityUsd === null ? 'N/A' : formatCompactUsd(selected.liquidityUsd)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#71717A', fontSize: 12 }}>Balance</Text>
                      <Text style={{ color: '#F4F4F5', fontSize: 15, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                        {formatTokenAmount(selected.balanceUi)}
                      </Text>
                    </View>
                  </View>

                  {selected.kind === 'real' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: '#E4E4E7', fontSize: 13, fontWeight: '600' }}>Sweep into</Text>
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
                                paddingVertical: 10,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: active ? '#F4F4F5' : '#272A30',
                                backgroundColor: active ? '#272A30' : '#0E0F11',
                              }}
                            >
                              <Text style={{ color: active ? '#F4F4F5' : '#A1A1AA', fontSize: 13, fontWeight: '600' }}>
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
                              backgroundColor: '#24272E',
                              borderRadius: 12,
                              paddingVertical: 13,
                              opacity: busy ? 0.7 : pressed ? 0.85 : 1,
                            })}
                          >
                            {busy && !quote && <ActivityIndicator size="small" color="#F4F4F5" />}
                            <Text style={{ color: '#F4F4F5', fontSize: 14, fontWeight: '600' }}>
                              {busy && !quote ? 'Fetching Jupiter quote…' : 'Get Jupiter quote'}
                            </Text>
                          </Pressable>

                          {quote && (
                            <View
                              style={{
                                backgroundColor: '#0E0F11',
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: '#24272E',
                                padding: 12,
                                gap: 3,
                              }}
                            >
                              <Text style={{ color: '#F4F4F5', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                                {formatTokenAmount(selected.balanceUi)} {selected.symbol} → ~{formattedQuoteOut}{' '}
                                {sweepTarget}
                              </Text>
                              <Text style={{ color: '#71717A', fontSize: 12 }}>
                                Price impact {quote.priceImpactPct || '0'}% · Jupiter v6 ({cluster.label})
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
                              backgroundColor: '#F4F4F5',
                              borderRadius: 12,
                              paddingVertical: 14,
                              opacity: busy || !quote ? 0.4 : pressed ? 0.85 : 1,
                            })}
                          >
                            {busy && quote && <ActivityIndicator size="small" color="#0E0F11" />}
                            <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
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
                            backgroundColor: '#F4F4F5',
                            borderRadius: 12,
                            paddingVertical: 14,
                            opacity: pressed ? 0.85 : 1,
                          })}
                        >
                          <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
                            Simulate sweep into {sweepTarget} (demo)
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {selected.kind === 'dead' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: '#A1A1AA', fontSize: 13, lineHeight: 19 }}>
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
                          backgroundColor: '#F4F4F5',
                          borderRadius: 12,
                          paddingVertical: 14,
                          opacity: busy ? 0.7 : pressed ? 0.85 : 1,
                        })}
                      >
                        {busy && <ActivityIndicator size="small" color="#0E0F11" />}
                        <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
                          {busy
                            ? 'Waiting for wallet…'
                            : mode === 'demo'
                              ? 'Simulate close (demo)'
                              : 'Close account in wallet'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {selected.kind === 'spam' && (
                    <Text style={{ color: '#A1A1AA', fontSize: 13, lineHeight: 19 }}>
                      DropSieve does not prove this token is a drainer. It only shows the token fails the $5 value and
                      $10K liquidity sieve, so it stays silent and out of your notifications.
                    </Text>
                  )}

                  {sheetError && <Text style={{ color: '#F87171', fontSize: 12, lineHeight: 17 }}>{sheetError}</Text>}
                  {sheetStatus && <Text style={{ color: '#4ADE80', fontSize: 12, lineHeight: 18 }}>{sheetStatus}</Text>}

                  <Text style={{ color: '#52525B', fontSize: 11 }}>Data by CoinGecko</Text>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </ShellUiPage>
  )
}
