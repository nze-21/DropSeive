import { useState } from 'react'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { ClassifiedHolding } from '@/lib/sieve/types'
import { HoldingCard } from './holding-card'
import { TOKENS } from './tokens'

export function CategoryPanel({
  title,
  summary,
  summaryColor,
  emptyText,
  items,
  maxHeight = 300,
  defaultOpen = true,
  onSelect,
  onWatchForLaunch,
  footerActionLabel,
  onFooterAction,
}: {
  title: string
  summary: string
  summaryColor: string
  emptyText: string
  items: ClassifiedHolding[]
  maxHeight?: number
  defaultOpen?: boolean
  onSelect: (holding: ClassifiedHolding) => void
  onWatchForLaunch?: (mint: string) => void
  footerActionLabel?: string
  onFooterAction?: () => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const scrollable = items.length > 3

  return (
    <View
      style={{
        backgroundColor: TOKENS.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: TOKENS.border,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: open ? 1 : 0,
          borderBottomColor: TOKENS.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700' }}>{title}</Text>
          <Text style={{ color: TOKENS.inkMuted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{items.length}</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: summaryColor, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
            {summary}
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={TOKENS.inkMuted} />
        </View>
      </Pressable>

      {open && (
        <View>
          {items.length === 0 ? (
            <Text style={{ color: TOKENS.inkMuted, fontSize: 13, paddingHorizontal: 16, paddingVertical: 16 }}>
              {emptyText}
            </Text>
          ) : (
            <>
              <ScrollView
                nestedScrollEnabled
                showsVerticalScrollIndicator
                style={{ maxHeight }}
              >
                {items.map((holding, idx) => (
                  <HoldingCard
                    key={holding.mint}
                    holding={holding}
                    isLast={idx === items.length - 1}
                    onPress={() => onSelect(holding)}
                    onWatchForLaunch={onWatchForLaunch}
                  />
                ))}
              </ScrollView>
              {scrollable && (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: TOKENS.border,
                    backgroundColor: TOKENS.surfacePressed,
                    paddingVertical: 7,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>Scroll to view all {items.length} items</Text>
                </View>
              )}
              {footerActionLabel && onFooterAction && (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: TOKENS.border,
                    padding: 12,
                    backgroundColor: TOKENS.surfacePressed,
                  }}
                >
                  <Pressable
                    onPress={onFooterAction}
                    style={({ pressed }) => ({
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: TOKENS.accent,
                      borderRadius: 12,
                      paddingVertical: 11,
                      opacity: pressed ? 0.88 : 1,
                    })}
                  >
                    <Text style={{ color: TOKENS.accentInk, fontSize: 13, fontWeight: '700' }}>
                      {footerActionLabel}
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          )}
        </View>
      )}
    </View>
  )
}
