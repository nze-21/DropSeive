import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, Text, View } from 'react-native'
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import type { ClassifiedHolding } from '@/lib/sieve/types'

const KIND_THEME: Record<
  ClassifiedHolding['kind'],
  { label: string; accent: string; softBg: string; border: string }
> = {
  real: {
    label: 'REAL',
    accent: '#10B981',
    softBg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.30)',
  },
  spam: {
    label: 'SPAM',
    accent: '#F59E0B',
    softBg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(148, 163, 184, 0.14)',
  },
  dead: {
    label: 'DEAD',
    accent: '#22D3EE',
    softBg: 'rgba(34, 211, 238, 0.12)',
    border: 'rgba(34, 211, 238, 0.26)',
  },
}

function monogram(symbol: string): string {
  const clean = symbol.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  return (clean.slice(0, 2) || '??').padEnd(1, '?')
}

export function HoldingCard({
  holding,
  onPress,
}: {
  holding: ClassifiedHolding
  onPress: () => void
}) {
  const tone = KIND_THEME[holding.kind] ?? KIND_THEME.spam

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: '#111827',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: tone.border,
        padding: 14,
        opacity: pressed ? 0.92 : 1,
      })}
    >
      {/* Top row: Avatar + Symbol/Name + USD/Balance */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 13,
            backgroundColor: tone.softBg,
            borderWidth: 1,
            borderColor: tone.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: tone.accent, fontSize: 14, fontWeight: '800', letterSpacing: 0.4 }}>
            {monogram(holding.symbol)}
          </Text>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: '#F8FAFC', fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
              {holding.symbol}
            </Text>
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: tone.softBg,
              }}
            >
              <Text style={{ color: tone.accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>
                {tone.label}
              </Text>
            </View>
          </View>
          <Text style={{ color: '#94A3B8', fontSize: 12 }} numberOfLines={1}>
            {holding.name}
            {holding.liquidityUsd !== null && holding.liquidityUsd > 0
              ? ` · Liq ${formatCompactUsd(holding.liquidityUsd)}`
              : ''}
          </Text>
        </View>

        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Text style={{ color: '#F8FAFC', fontSize: 15, fontWeight: '800' }}>
            {formatCompactUsd(holding.usdValue)}
          </Text>
          <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
            {formatTokenAmount(holding.balanceUi)} {holding.symbol}
          </Text>
        </View>
      </View>

      {/* Reason */}
      <Text style={{ color: '#94A3B8', fontSize: 12, lineHeight: 17, marginTop: 10 }}>{holding.reason}</Text>

      {/* Footer: Attribution + direct Sweep / Close CTA */}
      <View
        style={{
          marginTop: 12,
          paddingTop: 10,
          borderTopWidth: 1,
          borderTopColor: 'rgba(148, 163, 184, 0.10)',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '500' }}>Data by CoinGecko</Text>

        {holding.kind === 'real' && (
          <Pressable
            onPress={onPress}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: '#10B981',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 10,
            }}
          >
            <Ionicons name="swap-horizontal" size={14} color="#052E16" />
            <Text style={{ color: '#052E16', fontSize: 12, fontWeight: '800' }}>Sweep</Text>
          </Pressable>
        )}

        {holding.kind === 'dead' && (
          <Pressable
            onPress={onPress}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: 'rgba(34, 211, 238, 0.16)',
              borderWidth: 1,
              borderColor: 'rgba(34, 211, 238, 0.45)',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 10,
            }}
          >
            <Ionicons name="sparkles-outline" size={13} color="#22D3EE" />
            <Text style={{ color: '#22D3EE', fontSize: 12, fontWeight: '800' }}>
              Close · +{formatSol(holding.rentSol)}
            </Text>
          </Pressable>
        )}

        {holding.kind === 'spam' && (
          <Text style={{ color: '#64748B', fontSize: 11, fontWeight: '600' }}>Muted</Text>
        )}
      </View>
    </Pressable>
  )
}
