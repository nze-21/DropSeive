import { Pressable, Text, View } from 'react-native'
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import type { ClassifiedHolding } from '@/lib/sieve/types'

const KIND_STYLE: Record<
  ClassifiedHolding['kind'],
  { label: string; textColor: string; badgeBg: string; borderColor: string }
> = {
  real: {
    label: 'Real',
    textColor: '#10B981',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  spam: {
    label: 'Spam',
    textColor: '#F59E0B',
    badgeBg: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.22)',
  },
  dead: {
    label: 'Dead',
    textColor: '#38BDF8',
    badgeBg: 'rgba(56, 189, 248, 0.14)',
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
}

export function HoldingCard({
  holding,
  onPress,
}: {
  holding: ClassifiedHolding
  onPress: () => void
}) {
  const style = KIND_STYLE[holding.kind] ?? KIND_STYLE.spam

  return (
    <Pressable
      onPress={onPress}
      className="rounded-2xl border bg-white p-4 dark:bg-neutral-900"
      style={{ borderColor: style.borderColor }}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-base font-bold text-neutral-900 dark:text-neutral-100" numberOfLines={1}>
              {holding.symbol}
            </Text>
            <Text className="flex-1 text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
              {holding.name}
            </Text>
          </View>
          <View className="mt-1.5 flex-row flex-wrap items-baseline gap-2">
            <Text className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
              {formatCompactUsd(holding.usdValue)}
            </Text>
            <Text className="text-xs text-neutral-500 dark:text-neutral-400">
              {formatTokenAmount(holding.balanceUi)} {holding.symbol}
            </Text>
            {holding.liquidityUsd !== null && holding.liquidityUsd > 0 && (
              <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                · Liq {formatCompactUsd(holding.liquidityUsd)}
              </Text>
            )}
          </View>
        </View>
        <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: style.badgeBg }}>
          <Text style={{ color: style.textColor }} className="text-xs font-semibold">
            {style.label}
          </Text>
        </View>
      </View>

      <Text className="mt-2 text-xs leading-4 text-neutral-600 dark:text-neutral-400">{holding.reason}</Text>

      <View className="mt-3 flex-row items-center justify-between gap-2">
        <Text className="text-[11px] text-neutral-400 dark:text-neutral-500" numberOfLines={1}>
          Data by CoinGecko
        </Text>

        {holding.kind === 'real' && (
          <Pressable
            onPress={onPress}
            className="rounded-xl px-3.5 py-1.5"
            style={{ backgroundColor: '#10B981' }}
          >
            <Text className="text-xs font-bold text-neutral-950">Sweep →</Text>
          </Pressable>
        )}

        {holding.kind === 'dead' && (
          <Pressable
            onPress={onPress}
            className="rounded-xl px-3.5 py-1.5"
            style={{ backgroundColor: '#0EA5E9' }}
          >
            <Text className="text-xs font-bold text-neutral-950">Close · +{formatSol(holding.rentSol)}</Text>
          </Pressable>
        )}
      </View>
    </Pressable>
  )
}
