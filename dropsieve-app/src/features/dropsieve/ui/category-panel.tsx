import { useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { ClassifiedHolding } from '@/lib/sieve/types'
import { HoldingCard } from './holding-card'

export function CategoryPanel({
  title,
  badge,
  accent,
  emptyText,
  items,
  maxHeight = 290,
  defaultOpen = true,
  onSelect,
}: {
  title: string
  badge: string
  accent: string
  emptyText: string
  items: ClassifiedHolding[]
  maxHeight?: number
  defaultOpen?: boolean
  onSelect: (holding: ClassifiedHolding) => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const scrollable = items.length > 2

  return (
    <View
      style={{
        backgroundColor: '#0E1525',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#1E293B',
        overflow: 'hidden',
      }}
    >
      {/* Panel header */}
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 15,
          paddingVertical: 13,
          backgroundColor: '#111827',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: accent }} />
          <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '800' }}>{title}</Text>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: '#1E293B',
            }}
          >
            <Text style={{ color: accent, fontSize: 11, fontWeight: '800' }}>{badge}</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {open && scrollable && (
            <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '600' }}>Scroll</Text>
          )}
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color="#94A3B8" />
        </View>
      </Pressable>

      {/* Bounded-height scrollable container */}
      {open && (
        <View style={{ padding: 12 }}>
          {items.length === 0 ? (
            <Text style={{ color: '#64748B', fontSize: 12, paddingVertical: 8, paddingHorizontal: 4 }}>{emptyText}</Text>
          ) : (
            <ScrollView
              nestedScrollEnabled
              showsVerticalScrollIndicator
              indicatorStyle="white"
              style={{ maxHeight }}
              contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
            >
              {items.map((holding) => (
                <HoldingCard key={holding.mint} holding={holding} onPress={() => onSelect(holding)} />
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  )
}
