import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'

const DROPSIEVE_LOGO = require('../../../../assets/images/icon.png')

const RULES = [
  { metric: '> $5', label: 'Minimum token value to alert' },
  { metric: '> $10K', label: 'Minimum DEX pool liquidity' },
  { metric: '~0.002 SOL', label: 'Rent reclaimed per closed empty account' },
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
    <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: 18, paddingBottom: 16, gap: 28 }}>
      {/* Editorial Hero — directly on canvas, no card wrapper, no eyebrow pill */}
      <View style={{ gap: 18 }}>
        <Image source={DROPSIEVE_LOGO} style={{ width: 52, height: 52, borderRadius: 14 }} />

        <Text
          style={{
            color: '#F4F4F5',
            fontSize: 34,
            fontWeight: '700',
            letterSpacing: -0.9,
            lineHeight: 40,
          }}
        >
          Only real airdrops reach you.
        </Text>

        <Text style={{ color: '#A1A1AA', fontSize: 15, lineHeight: 22 }}>
          DropSieve checks tokens arriving in your Solana wallet against CoinGecko value and pool liquidity. Dust stays
          silent; liquid drops can be swept to SOL, USDC, or SKR.
        </Text>

        {/* Primary actions */}
        <View style={{ gap: 10, paddingTop: 6 }}>
          <Pressable
            onPress={onConnectLive}
            disabled={connecting}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#F4F4F5',
              borderRadius: 12,
              paddingVertical: 15,
              opacity: connecting ? 0.7 : pressed ? 0.86 : 1,
            })}
          >
            {connecting && <ActivityIndicator size="small" color="#0E0F11" />}
            <Text style={{ color: '#0E0F11', fontSize: 15, fontWeight: '700' }}>
              {connecting ? 'Connecting wallet…' : 'Connect wallet'}
            </Text>
          </Pressable>

          <Pressable
            onPress={onEnterDemo}
            style={({ pressed }) => ({
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#16181C',
              borderWidth: 1,
              borderColor: '#272A30',
              borderRadius: 12,
              paddingVertical: 14,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <Text style={{ color: '#E4E4E7', fontSize: 15, fontWeight: '600' }}>Try demo wallet</Text>
          </Pressable>
        </View>

        {error && (
          <Text style={{ color: '#F87171', fontSize: 13, lineHeight: 18 }}>{error}</Text>
        )}
      </View>

      {/* Sieve rule ledger — hairline rows, tabular numbers, no icon boxes */}
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: '#24272E',
        }}
      >
        {RULES.map((rule) => (
          <View
            key={rule.metric}
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: '#24272E',
            }}
          >
            <Text
              style={{
                color: '#F4F4F5',
                fontSize: 15,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >
              {rule.metric}
            </Text>
            <Text style={{ color: '#A1A1AA', fontSize: 13, flex: 1, textAlign: 'right' }}>{rule.label}</Text>
          </View>
        ))}
      </View>

      <Text style={{ color: '#52525B', fontSize: 12 }}>
        Data by CoinGecko · Non-custodial via Mobile Wallet Adapter
      </Text>
    </View>
  )
}
