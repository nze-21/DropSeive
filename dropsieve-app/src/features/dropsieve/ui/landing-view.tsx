import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native'
import { TOKENS } from './tokens'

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
    <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: 14, paddingBottom: 16, gap: 24 }}>
      {/* Light pastel blue/green wallet hero */}
      <View
        style={{
          backgroundColor: TOKENS.surfaceTint,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: TOKENS.borderTint,
          padding: 22,
          gap: 16,
        }}
      >
        <Image source={DROPSIEVE_LOGO} style={{ width: 52, height: 52, borderRadius: 14 }} />

        <Text
          style={{
            color: TOKENS.ink,
            fontSize: 32,
            fontWeight: '700',
            letterSpacing: -0.8,
            lineHeight: 38,
          }}
        >
          Only real airdrops reach your wallet.
        </Text>

        <Text style={{ color: TOKENS.inkSecondary, fontSize: 15, lineHeight: 22 }}>
          DropSieve checks incoming Solana tokens against CoinGecko price and pool liquidity so dust stays silent and
          liquid drops are ready to sweep.
        </Text>

        <View style={{ gap: 10, paddingTop: 4 }}>
          <Pressable
            onPress={onConnectLive}
            disabled={connecting}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: TOKENS.accent,
              borderRadius: 14,
              paddingVertical: 15,
              opacity: connecting ? 0.72 : pressed ? 0.88 : 1,
            })}
          >
            {connecting && <ActivityIndicator size="small" color={TOKENS.accentInk} />}
            <Text style={{ color: TOKENS.accentInk, fontSize: 15, fontWeight: '700' }}>
              {connecting ? 'Connecting wallet…' : 'Connect wallet'}
            </Text>
          </Pressable>

          <Pressable
            onPress={onEnterDemo}
            style={({ pressed }) => ({
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: TOKENS.surface,
              borderWidth: 1,
              borderColor: TOKENS.border,
              borderRadius: 14,
              paddingVertical: 14,
              opacity: pressed ? 0.86 : 1,
            })}
          >
            <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '600' }}>Try demo wallet</Text>
          </Pressable>
        </View>

        {error && <Text style={{ color: TOKENS.loss, fontSize: 13, lineHeight: 18 }}>{error}</Text>}
      </View>

      {/* Clean white sieve rules ledger */}
      <View
        style={{
          backgroundColor: TOKENS.surface,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: TOKENS.border,
          paddingHorizontal: 16,
        }}
      >
        {RULES.map((rule, idx) => (
          <View
            key={rule.metric}
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              paddingVertical: 14,
              borderBottomWidth: idx === RULES.length - 1 ? 0 : 1,
              borderBottomColor: TOKENS.border,
            }}
          >
            <Text
              style={{
                color: TOKENS.ink,
                fontSize: 15,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >
              {rule.metric}
            </Text>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 13, flex: 1, textAlign: 'right' }}>{rule.label}</Text>
          </View>
        ))}
      </View>

      <Text style={{ color: TOKENS.inkMuted, fontSize: 12 }}>
        Data by CoinGecko. Non-custodial via Mobile Wallet Adapter.
      </Text>
    </View>
  )
}
