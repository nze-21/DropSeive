import { Pressable, Text, View } from 'react-native'
import type { ClassifiedHolding } from '@/lib/sieve/types'

const KIND_STYLE: Record<string, { label: string; color: string }> = {
  real: { label: 'Real', color: '#15803D' },
  spam: { label: 'Spam', color: '#B45309' },
  dead: { label: 'Dead', color: '#6B7280' },
}

export function HoldingCard({ holding, onPress }: { holding: ClassifiedHolding; onPress: () => void }) {
  const style = KIND_STYLE[holding.kind] ?? KIND_STYLE.spam
  return (
    <Pressable
      onPress={onPress}
      className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
    >
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {holding.symbol} · {holding.name}
        </Text>
        <Text style={{ color: style.color }} className="text-xs font-semibold">
          {style.label}
        </Text>
      </View>
      <Text className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
        ${holding.usdValue.toFixed(2)} · {holding.balanceUi.toLocaleString()} {holding.symbol}
      </Text>
      <Text className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{holding.reason}</Text>
      <Text className="mt-2 text-xs text-neutral-400 dark:text-neutral-500" numberOfLines={1}>
        Data by CoinGecko
      </Text>
    </Pressable>
  )
}
