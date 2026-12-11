import { useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { ClassifiedHolding } from '@/lib/sieve/types'
import { HoldingCard } from './holding-card'

export function CategoryPanel({
  title,
  summary,
  accent,
  emptyText,
  items,
  maxHeight = 270,
  defaultOpen = true,
  onSelect,
}: {
  title: string
  summary: string
  accent: string
  emptyText: string
  items: ClassifiedHolding[]
  maxHeight?: number
  defaultOpen?: boolean
  onSelect: (holding: ClassifiedHolding) => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const scrollable = items.length > 3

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
      {/* Header row */}
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 14,
          paddingVertical: 13,
          borderBottomWidth: open ? 1 : 0,
          borderBottomColor: '#24272E',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: accent }} />
          <Text style={{ color: '#F4F4F5', fontSize: 14, fontWeight: '600' }}>{title}</Text>
          <Text style={{ color: '#71717A', fontSize: 13, fontVariant: ['tabular-nums'] }}>{items.length}</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: '#A1A1AA', fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] }}>
            {summary}
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color="#71717A" />
        </View>
      </Pressable>

      {/* Bounded-height scrollable ledger */}
      {open && (
        <View>
          {items.length === 0 ? (
            <Text style={{ color: '#71717A', fontSize: 13, paddingHorizontal: 14, paddingVertical: 14 }}>
              {emptyText}
            </Text>
          ) : (
            <>
              <ScrollView
                nestedScrollEnabled
                showsVerticalScrollIndicator
                indicatorStyle="white"
                style={{ maxHeight }}
              >
                {items.map((holding, idx) => (
                  <HoldingCard
                    key={holding.mint}
                    holding={holding}
                    isLast={idx === items.length - 1}
                    onPress={() => onSelect(holding)}
                  />
                ))}
              </ScrollView>
              {scrollable && (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: '#24272E',
                    paddingVertical: 7,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#71717A', fontSize: 11 }}>Scroll to see all {items.length} items</Text>
                </View>
              )}
            </>
          )}
        </View>
      )}
    </View>
  )
}
