import Ionicons from '@expo/vector-icons/Ionicons'
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'

const DROPSIEVE_LOGO = require('../../../../assets/images/icon.png')

const HIGHLIGHTS = [
  {
    icon: 'funnel-outline' as const,
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.14)',
    title: 'Strict Real-Drop Sieve',
    body: 'Only pings when a drop is worth > $5 with > $10K pool liquidity. Spam stays silent.',
  },
  {
    icon: 'swap-horizontal-outline' as const,
    color: '#22D3EE',
    bg: 'rgba(34, 211, 238, 0.14)',
    title: 'Instant Jupiter Sweep',
    body: 'Convert verified drops straight into SOL, USDC, or SKR — signed in your wallet.',
  },
  {
    icon: 'sparkles-outline' as const,
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    title: 'Reclaim Dead Rent',
    body: 'Close empty zero-balance token accounts to recover ~0.002 SOL each.',
  },
] as const

export function LandingView({
  connecting,
  error,
  onConnectLive,
  onEnterDemo,
}: {
  connecting: boolean
  error: string | null
  onConnectLive: () => void
  onEnterDemo: () => void
}) {
  return (
    <View style={{ gap: 20, paddingTop: 6, paddingBottom: 12 }}>
      {/* Brand hero */}
      <View
        style={{
          backgroundColor: '#111827',
          borderRadius: 28,
          borderWidth: 1,
          borderColor: '#1F2937',
          padding: 22,
          alignItems: 'center',
          gap: 14,
        }}
      >
        <View
          style={{
            padding: 4,
            borderRadius: 26,
            borderWidth: 1,
            borderColor: 'rgba(16, 185, 129, 0.4)',
            backgroundColor: 'rgba(16, 185, 129, 0.08)',
          }}
        >
          <Image source={DROPSIEVE_LOGO} style={{ width: 84, height: 84, borderRadius: 22 }} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 11,
            paddingVertical: 5,
            borderRadius: 999,
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            borderWidth: 1,
            borderColor: 'rgba(16, 185, 129, 0.3)',
          }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: '#10B981' }} />
          <Text style={{ color: '#34D399', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 }}>
            SEEKER AIRDROP FILTER · COINGECKO
          </Text>
        </View>

        <Text
          style={{
            color: '#F8FAFC',
            fontSize: 27,
            fontWeight: '800',
            textAlign: 'center',
            letterSpacing: -0.6,
            lineHeight: 33,
          }}
        >
          Keep Real Airdrops.{'\n'}Silence Wallet Spam.
        </Text>

        <Text style={{ color: '#94A3B8', fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
          DropSieve filters Seeker token clutter in the background, sweeps liquid drops via Jupiter, and reclaims SOL
          rent from dead accounts.
        </Text>

        {/* Entry CTAs */}
        <View style={{ width: '100%', gap: 10, marginTop: 4 }}>
          <Pressable
            onPress={onConnectLive}
            disabled={connecting}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#10B981',
              borderRadius: 16,
              paddingVertical: 15,
              opacity: connecting ? 0.75 : pressed ? 0.88 : 1,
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

          <Pressable
            onPress={onEnterDemo}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#090D16',
              borderWidth: 1,
              borderColor: '#334155',
              borderRadius: 16,
              paddingVertical: 14,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="play-circle-outline" size={18} color="#22D3EE" />
            <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>Explore Demo Wallet</Text>
          </Pressable>
        </View>

        {error && (
          <View
            style={{
              width: '100%',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: 'rgba(239, 68, 68, 0.35)',
              padding: 10,
            }}
          >
            <Text style={{ color: '#FCA5A5', fontSize: 12, textAlign: 'center' }}>{error}</Text>
          </View>
        )}
      </View>

      {/* Feature highlights */}
      <View style={{ gap: 10 }}>
        {HIGHLIGHTS.map((item) => (
          <View
            key={item.title}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 13,
              backgroundColor: '#111827',
              borderRadius: 18,
              borderWidth: 1,
              borderColor: '#1F2937',
              padding: 14,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: item.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={item.icon} size={19} color={item.color} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>{item.title}</Text>
              <Text style={{ color: '#94A3B8', fontSize: 12, lineHeight: 17 }}>{item.body}</Text>
            </View>
          </View>
        ))}
      </View>

      <Text style={{ color: '#475569', fontSize: 11, textAlign: 'center' }}>
        Data by CoinGecko · Mobile Wallet Adapter · Non-custodial
      </Text>
    </View>
  )
}
