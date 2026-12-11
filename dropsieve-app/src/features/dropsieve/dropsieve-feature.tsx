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
  'Fetching on-chain balances from CoinGecko…',
  'Checking pool liquidity above $10K…',
  'Separating real drops, spam, and dead accounts…',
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
  tone: 'real' | 'info'
}

function ScanningOverlayCard({ stageIndex }: { stageIndex: number }) {
  const [pulse] = useState(() => new Animated.Value(0.35))
  const [sweep] = useState(() => new Animated.Value(0))

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    )
    const sweepLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1100,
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
    outputRange: [-140, 280],
  })

  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          backgroundColor: '#111827',
          borderRadius: 18,
          borderWidth: 1,
          borderColor: 'rgba(16, 185, 129, 0.35)',
          padding: 16,
          overflow: 'hidden',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Animated.View
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: 'rgba(16, 185, 129, 0.16)',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pulse,
            }}
          >
            <ActivityIndicator size="small" color="#10B981" />
          </Animated.View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>Sieve running…</Text>
            <Text style={{ color: '#94A3B8', fontSize: 12, marginTop: 2 }}>
              {SCAN_STAGES[stageIndex % SCAN_STAGES.length]}
            </Text>
          </View>
        </View>

        <View
          style={{
            height: 4,
            borderRadius: 999,
            backgroundColor: '#1E293B',
            overflow: 'hidden',
          }}
        >
          <Animated.View
            style={{
              width: 140,
              height: 4,
              borderRadius: 999,
              backgroundColor: '#10B981',
              transform: [{ translateX: barTranslate }],
            }}
          />
        </View>
      </View>

      {[0, 1].map((idx) => (
        <Animated.View
          key={idx}
          style={{
            backgroundColor: '#111827',
            borderRadius: 18,
            borderWidth: 1,
            borderColor: '#1F2937',
            padding: 14,
            opacity: pulse,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: '#1E293B' }} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ width: '42%', height: 12, borderRadius: 6, backgroundColor: '#1E293B' }} />
              <View style={{ width: '68%', height: 10, borderRadius: 5, backgroundColor: '#172033' }} />
            </View>
            <View style={{ width: 54, height: 14, borderRadius: 6, backgroundColor: '#1E293B' }} />
          </View>
          <View style={{ width: '85%', height: 10, borderRadius: 5, backgroundColor: '#172033' }} />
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
    }, 600)
    return () => clearInterval(interval)
  }, [scanning])

  useEffect(() => {
    if (!toast) return
    toastAnim.setValue(0)
    Animated.spring(toastAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 5,
    }).start()
    const timer = setTimeout(() => setToast(null), 6000)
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
          await new Promise((r) => setTimeout(r, 950))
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
      {/* Animated non-blocking notification toast */}
      {toast && (
        <Animated.View
          style={{
            opacity: toastAnim,
            transform: [
              {
                translateY: toastAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-14, 0],
                }),
              },
            ],
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: toast.tone === 'real' ? '#0D261F' : '#0E2436',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: toast.tone === 'real' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(34, 211, 238, 0.4)',
            padding: 13,
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              backgroundColor: toast.tone === 'real' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(34, 211, 238, 0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={toast.tone === 'real' ? 'sparkles' : 'notifications'}
              size={17}
              color={toast.tone === 'real' ? '#10B981' : '#22D3EE'}
            />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: toast.tone === 'real' ? '#34D399' : '#38BDF8', fontSize: 12, fontWeight: '800' }}>
              {toast.title}
            </Text>
            <Text style={{ color: '#E2E8F0', fontSize: 12, lineHeight: 16 }}>{toast.body}</Text>
          </View>
          <Pressable onPress={() => setToast(null)} hitSlop={8}>
            <Ionicons name="close" size={18} color="#94A3B8" />
          </Pressable>
        </Animated.View>
      )}

      {/* Hero Sieve Card */}
      <View
        style={{
          backgroundColor: '#111827',
          borderRadius: 24,
          borderWidth: 1,
          borderColor: '#1F2937',
          padding: 18,
          gap: 16,
        }}
      >
        {/* Top bar: Mode toggle + Wallet status */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: '#090D16',
              borderRadius: 12,
              padding: 3,
              borderWidth: 1,
              borderColor: '#1E293B',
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
                    paddingVertical: 7,
                    borderRadius: 9,
                    backgroundColor: active ? '#10B981' : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      color: active ? '#052E16' : '#94A3B8',
                      fontSize: 12,
                      fontWeight: '800',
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
                backgroundColor: '#090D16',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#1E293B',
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: '#10B981' }} />
              <Text style={{ color: '#E2E8F0', fontSize: 11, fontWeight: '700' }}>{ellipsify(account.address, 4)}</Text>
              <Ionicons name="log-out-outline" size={13} color="#64748B" />
            </Pressable>
          ) : mode === 'demo' ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                borderRadius: 10,
                paddingHorizontal: 9,
                paddingVertical: 5,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: '#F59E0B' }} />
              <Text style={{ color: '#FBBF24', fontSize: 11, fontWeight: '700' }}>Seeded Demo</Text>
            </View>
          ) : (
            <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>No wallet</Text>
          )}
        </View>

        {/* Primary balance & rent headline */}
        <View style={{ gap: 4 }}>
          <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '600', letterSpacing: 0.2 }}>
            Real Airdrops Value
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ color: '#F8FAFC', fontSize: 34, fontWeight: '800', letterSpacing: -0.8 }}>
              {result ? formatCompactUsd(result.realUsdTotal) : '$0.00'}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: 'rgba(34, 211, 238, 0.12)',
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Ionicons name="sparkles-outline" size={12} color="#22D3EE" />
              <Text style={{ color: '#22D3EE', fontSize: 11, fontWeight: '800' }}>
                +{result ? formatSol(result.deadRentSolTotal) : '0 SOL'} rent
              </Text>
            </View>
          </View>
          <Text style={{ color: '#64748B', fontSize: 12, lineHeight: 17 }}>
            {mode === 'demo'
              ? DEMO_NOTE
              : 'Real only if value > $5 and pool liquidity > $10K. Everything else stays silent.'}
          </Text>
        </View>

        {/* Stats row inside hero */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#090D16',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#1E293B',
            paddingVertical: 12,
          }}
        >
          <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '700', letterSpacing: 0.4 }}>REAL</Text>
            <Text style={{ color: '#F8FAFC', fontSize: 17, fontWeight: '800' }}>{result ? result.real.length : '—'}</Text>
          </View>
          <View style={{ width: 1, backgroundColor: '#1E293B' }} />
          <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '700', letterSpacing: 0.4 }}>SPAM</Text>
            <Text style={{ color: '#F8FAFC', fontSize: 17, fontWeight: '800' }}>{result ? result.spam.length : '—'}</Text>
          </View>
          <View style={{ width: 1, backgroundColor: '#1E293B' }} />
          <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text style={{ color: '#22D3EE', fontSize: 11, fontWeight: '700', letterSpacing: 0.4 }}>DEAD</Text>
            <Text style={{ color: '#F8FAFC', fontSize: 17, fontWeight: '800' }}>{result ? result.dead.length : '—'}</Text>
          </View>
        </View>

        {/* Primary CTA button */}
        {!account && mode === 'live' ? (
          <Pressable
            onPress={handleConnect}
            disabled={connecting}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#10B981',
              borderRadius: 15,
              paddingVertical: 15,
              opacity: connecting ? 0.7 : pressed ? 0.88 : 1,
            })}
          >
            {connecting ? (
              <ActivityIndicator size="small" color="#052E16" />
            ) : (
              <Ionicons name="wallet-outline" size={18} color="#052E16" />
            )}
            <Text style={{ color: '#052E16', fontSize: 15, fontWeight: '800' }}>
              {connecting ? 'Connecting wallet…' : 'Connect Solana Wallet'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => scan()}
            disabled={scanning}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#10B981',
              borderRadius: 15,
              paddingVertical: 15,
              opacity: scanning ? 0.8 : pressed ? 0.88 : 1,
            })}
          >
            {scanning ? (
              <ActivityIndicator size="small" color="#052E16" />
            ) : (
              <Ionicons name="scan-outline" size={18} color="#052E16" />
            )}
            <Text style={{ color: '#052E16', fontSize: 15, fontWeight: '800' }}>
              {scanning ? 'Scanning wallet…' : result ? 'Rescan Wallet' : 'Scan Wallet'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Compact Notifications Strip */}
      <Pressable
        onPress={enableNotifications}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: '#111827',
          borderRadius: 18,
          borderWidth: 1,
          borderColor: notificationsOn ? 'rgba(16, 185, 129, 0.35)' : '#1F2937',
          padding: 14,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            backgroundColor: notificationsOn ? 'rgba(16, 185, 129, 0.16)' : '#1E293B',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={notificationsOn ? 'notifications' : 'notifications-outline'}
            size={18}
            color={notificationsOn ? '#10B981' : '#94A3B8'}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '700' }}>
            {notificationsOn ? 'Real-drop alerts active' : 'Turn on real-drop alerts'}
          </Text>
          <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 2 }}>
            Background sieve every 15 min · spam never pings you
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 999,
            backgroundColor: notificationsOn ? 'rgba(16, 185, 129, 0.16)' : '#1E293B',
          }}
        >
          <Text style={{ color: notificationsOn ? '#10B981' : '#CBD5E1', fontSize: 11, fontWeight: '800' }}>
            {notificationsOn ? 'ON' : 'ENABLE'}
          </Text>
        </View>
      </Pressable>

      {/* Proxy missing or scan error */}
      {mode === 'live' && !proxyUrl && (
        <View
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(245, 158, 11, 0.35)',
            padding: 12,
          }}
        >
          <Text style={{ color: '#FBBF24', fontSize: 12 }}>
            No proxy set. Live mode needs EXPO_PUBLIC_DROPSIEVE_PROXY_URL. Demo mode works without it.
          </Text>
        </View>
      )}

      {error && (
        <View
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(239, 68, 68, 0.35)',
            padding: 12,
          }}
        >
          <Text style={{ color: '#FCA5A5', fontSize: 12 }}>{error}</Text>
        </View>
      )}

      {/* Active scanning animation + skeleton */}
      {scanning && <ScanningOverlayCard stageIndex={scanStage} />}

      {/* Bounded-height scrollable category panels */}
      {!scanning && result && (
        <View style={{ gap: 12 }}>
          <CategoryPanel
            title="Real Drops"
            badge={`${result.real.length} · ${formatCompactUsd(result.realUsdTotal)}`}
            accent="#10B981"
            emptyText="No holdings above $5 with over $10K liquidity in this scan."
            items={result.real}
            maxHeight={300}
            defaultOpen
            onSelect={openHolding}
          />
          <CategoryPanel
            title="Dead Accounts"
            badge={`${result.dead.length} · +${formatSol(result.deadRentSolTotal)}`}
            accent="#22D3EE"
            emptyText="No zero-balance token accounts found."
            items={result.dead}
            maxHeight={260}
            defaultOpen
            onSelect={openHolding}
          />
          <CategoryPanel
            title="Spam Filtered"
            badge={`${result.spam.length} muted`}
            accent="#F59E0B"
            emptyText="No spam tokens detected."
            items={result.spam}
            maxHeight={260}
            defaultOpen={result.real.length === 0 && result.dead.length === 0}
            onSelect={openHolding}
          />
        </View>
      )}

      {/* Back to landing overview + attribution */}
      <View style={{ alignItems: 'center', gap: 6, paddingTop: 4 }}>
        <Pressable onPress={() => setEntered(false)}>
          <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>← Back to overview</Text>
        </Pressable>
        <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center' }}>
          Data by CoinGecko · Onchain wallet balances, transfers, trades, and PnL
        </Text>
      </View>

      {/* Bottom-Sheet Modal for Sweep / Close / Spam Detail */}
      <Modal visible={selected !== null} transparent animationType="slide" onRequestClose={closeSheet}>
        <Pressable
          onPress={closeSheet}
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.65)' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: '84%',
              backgroundColor: '#0F172A',
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderTopWidth: 1,
              borderColor: '#1E293B',
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: 32,
            }}
          >
            {/* Drag handle */}
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 99,
                backgroundColor: '#334155',
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected && (
                <View style={{ gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#F8FAFC', fontSize: 20, fontWeight: '800' }}>
                        {selected.symbol} · {selected.name}
                      </Text>
                      <Text style={{ color: '#94A3B8', fontSize: 12, lineHeight: 18, marginTop: 4 }}>
                        {selected.reason}
                      </Text>
                    </View>
                    <Pressable
                      onPress={closeSheet}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        backgroundColor: '#1E293B',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="close" size={18} color="#CBD5E1" />
                    </Pressable>
                  </View>

                  {/* 3-column metrics strip */}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1, backgroundColor: '#111827', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#1E293B' }}>
                      <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>Value</Text>
                      <Text style={{ color: '#F8FAFC', fontSize: 15, fontWeight: '800', marginTop: 4 }}>
                        {formatCompactUsd(selected.usdValue)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: '#111827', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#1E293B' }}>
                      <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>Liquidity</Text>
                      <Text style={{ color: '#F8FAFC', fontSize: 15, fontWeight: '800', marginTop: 4 }}>
                        {selected.liquidityUsd === null ? 'N/A' : formatCompactUsd(selected.liquidityUsd)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: '#111827', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#1E293B' }}>
                      <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>Balance</Text>
                      <Text style={{ color: '#F8FAFC', fontSize: 15, fontWeight: '800', marginTop: 4 }} numberOfLines={1}>
                        {formatTokenAmount(selected.balanceUi)}
                      </Text>
                    </View>
                  </View>

                  {/* Sweep section for Real holdings */}
                  {selected.kind === 'real' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: '#E2E8F0', fontSize: 13, fontWeight: '700' }}>Sweep target</Text>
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
                                borderColor: active ? '#10B981' : '#334155',
                                backgroundColor: active ? 'rgba(16, 185, 129, 0.16)' : '#111827',
                              }}
                            >
                              <Text style={{ color: active ? '#34D399' : '#94A3B8', fontSize: 13, fontWeight: '800' }}>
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
                              backgroundColor: '#1E293B',
                              borderWidth: 1,
                              borderColor: '#334155',
                              borderRadius: 14,
                              paddingVertical: 14,
                              opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                            })}
                          >
                            {busy && !quote ? (
                              <ActivityIndicator size="small" color="#F8FAFC" />
                            ) : (
                              <Ionicons name="analytics-outline" size={17} color="#F8FAFC" />
                            )}
                            <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>
                              {busy && !quote ? 'Fetching Jupiter quote…' : 'Get Jupiter Quote'}
                            </Text>
                          </Pressable>

                          {quote && (
                            <View
                              style={{
                                backgroundColor: '#111827',
                                borderRadius: 14,
                                borderWidth: 1,
                                borderColor: 'rgba(16, 185, 129, 0.35)',
                                padding: 13,
                                gap: 3,
                              }}
                            >
                              <Text style={{ color: '#F8FAFC', fontSize: 13, fontWeight: '700' }}>
                                {formatTokenAmount(selected.balanceUi)} {selected.symbol} → ~{formattedQuoteOut}{' '}
                                {sweepTarget}
                              </Text>
                              <Text style={{ color: '#94A3B8', fontSize: 11 }}>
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
                              backgroundColor: '#10B981',
                              borderRadius: 14,
                              paddingVertical: 15,
                              opacity: busy || !quote ? 0.45 : pressed ? 0.88 : 1,
                            })}
                          >
                            {busy && quote ? (
                              <ActivityIndicator size="small" color="#052E16" />
                            ) : (
                              <Ionicons name="swap-horizontal" size={18} color="#052E16" />
                            )}
                            <Text style={{ color: '#052E16', fontSize: 14, fontWeight: '800' }}>
                              {busy && quote ? 'Waiting for wallet…' : `Sign Swap into ${sweepTarget}`}
                            </Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={sweep}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            backgroundColor: '#10B981',
                            borderRadius: 14,
                            paddingVertical: 15,
                            opacity: pressed ? 0.88 : 1,
                          })}
                        >
                          <Ionicons name="swap-horizontal" size={18} color="#052E16" />
                          <Text style={{ color: '#052E16', fontSize: 14, fontWeight: '800' }}>
                            Simulate Sweep into {sweepTarget} (Demo)
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {/* Close section for Dead holdings */}
                  {selected.kind === 'dead' && (
                    <View style={{ gap: 12 }}>
                      <Text style={{ color: '#CBD5E1', fontSize: 13, lineHeight: 19 }}>
                        Closing this zero-balance SPL token account returns about {formatSol(selected.rentSol)} of rent
                        directly to your wallet.
                      </Text>
                      <Pressable
                        onPress={closeAccount}
                        disabled={busy}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          backgroundColor: '#22D3EE',
                          borderRadius: 14,
                          paddingVertical: 15,
                          opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                        })}
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color="#082F49" />
                        ) : (
                          <Ionicons name="sparkles-outline" size={17} color="#082F49" />
                        )}
                        <Text style={{ color: '#082F49', fontSize: 14, fontWeight: '800' }}>
                          {busy
                            ? 'Waiting for wallet…'
                            : mode === 'demo'
                              ? 'Simulate Close (Demo)'
                              : 'Close Account in Wallet'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {/* Spam explanation */}
                  {selected.kind === 'spam' && (
                    <Text style={{ color: '#94A3B8', fontSize: 13, lineHeight: 19 }}>
                      DropSieve does not prove this token is a drainer. It only shows the token fails the $5 value and
                      $10K liquidity sieve, so it stays silent and out of your notifications.
                    </Text>
                  )}

                  {sheetError && (
                    <View
                      style={{
                        backgroundColor: 'rgba(239, 68, 68, 0.14)',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: 'rgba(239, 68, 68, 0.35)',
                        padding: 12,
                      }}
                    >
                      <Text style={{ color: '#FCA5A5', fontSize: 12, lineHeight: 17 }}>{sheetError}</Text>
                    </View>
                  )}

                  {sheetStatus && (
                    <View
                      style={{
                        backgroundColor: 'rgba(16, 185, 129, 0.14)',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: 'rgba(16, 185, 129, 0.38)',
                        padding: 12,
                      }}
                    >
                      <Text style={{ color: '#6EE7B7', fontSize: 12, lineHeight: 18 }}>{sheetStatus}</Text>
                    </View>
                  )}

                  <Text style={{ color: '#475569', fontSize: 11 }}>Data by CoinGecko</Text>
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </ShellUiPage>
  )
}
