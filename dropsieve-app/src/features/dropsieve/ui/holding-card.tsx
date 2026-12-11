import { Pressable, Text, View } from 'react-native'
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import type { ClassifiedHolding } from '@/lib/sieve/types'

export function HoldingCard({
  holding,
  isLast = false,
  onPress,
}: {
  holding: ClassifiedHolding
  isLast?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 14,
        paddingVertical: 13,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: '#24272E',
        backgroundColor: pressed ? '#1C1F24' : 'transparent',
        gap: 6,
      })}
    >
      {/* Primary row: Symbol/Name on left, Value/Balance on right */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ color: '#F4F4F5', fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
              {holding.symbol}
            </Text>
            <Text style={{ color: '#71717A', fontSize: 12, flex: 1 }} numberOfLines={1}>
              {holding.name}
            </Text>
          </View>
          <Text style={{ color: '#A1A1AA', fontSize: 12 }} numberOfLines={1}>
            {holding.liquidityUsd !== null && holding.liquidityUsd > 0
              ? `Liquidity ${formatCompactUsd(holding.liquidityUsd)}`
              : holding.kind === 'dead'
                ? `Empty account · ~${formatSol(holding.rentSol)} rent`
                : 'No verified pool liquidity'}
          </Text>
        </View>

        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Text
            style={{
              color: holding.kind === 'real' ? '#4ADE80' : '#F4F4F5',
              fontSize: 15,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatCompactUsd(holding.usdValue)}
          </Text>
          <Text
            style={{
              color: '#71717A',
              fontSize: 12,
              fontVariant: ['tabular-nums'],
            }}
            numberOfLines={1}
          >
            {formatTokenAmount(holding.balanceUi)} {holding.symbol}
          </Text>
        </View>
      </View>

      {/* Secondary row: Attribution + inline action button */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
        <Text style={{ color: '#52525B', fontSize: 11, flex: 1 }} numberOfLines={1}>
          {holding.reason} · Data by CoinGecko
        </Text>

        {holding.kind === 'real' && (
          <Pressable
            onPress={onPress}
            style={{
              backgroundColor: '#F4F4F5',
              paddingHorizontal: 11,
              paddingVertical: 5,
              borderRadius: 7,
            }}
          >
            <Text style={{ color: '#0E0F11', fontSize: 12, fontWeight: '700' }}>Sweep</Text>
          </Pressable>
        )}

        {holding.kind === 'dead' && (
          <Pressable
            onPress={onPress}
            style={{
              backgroundColor: '#24272E',
              paddingHorizontal: 11,
              paddingVertical: 5,
              borderRadius: 7,
            }}
          >
            <Text style={{ color: '#E4E4E7', fontSize: 12, fontWeight: '600' }}>Close</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  )
}
