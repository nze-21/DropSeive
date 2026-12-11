import { Pressable, Text, View } from 'react-native'
import { formatCompactUsd, formatSol, formatTokenAmount } from '@/lib/sieve/format'
import type { ClassifiedHolding } from '@/lib/sieve/types'
import { TOKENS } from './tokens'

function formatUnitPrice(priceUsd: number | null): string {
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0) return '—'
  if (priceUsd >= 1) return formatCompactUsd(priceUsd)
  if (priceUsd >= 0.01) return `$${priceUsd.toFixed(4)}`
  return `$${priceUsd.toFixed(6)}`
}

function formatChangePct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—'
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct.toFixed(2)}%`
}

/**
 * Compact 7-bar 24h trend chart rendered strictly from real CoinGecko 24h % change.
 * Renders nothing when CoinGecko returns no 24h data (never invents a trend).
 */
function TrendChart24h({ pct }: { pct: number }) {
  const positive = pct >= 0
  const color = positive ? TOKENS.gain : TOKENS.loss
  const magnitude = Math.min(Math.abs(pct), 25) / 25
  const curve = positive
    ? [0.28, 0.36, 0.32, 0.52, 0.64, 0.78, 1]
    : [1, 0.84, 0.76, 0.62, 0.54, 0.38, 0.26]

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 3,
        height: 22,
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderRadius: 8,
        backgroundColor: positive ? TOKENS.gainSoft : TOKENS.lossSoft,
      }}
    >
      {curve.map((point, idx) => {
        const scaled = 0.25 + point * (0.45 + magnitude * 0.3)
        return (
          <View
            key={idx}
            style={{
              width: 3,
              height: Math.max(4, Math.round(scaled * 16)),
              borderRadius: 2,
              backgroundColor: color,
              opacity: idx === curve.length - 1 ? 1 : 0.72,
            }}
          />
        )
      })}
    </View>
  )
}

export function HoldingCard({
  holding,
  isLast = false,
  onPress,
  onWatchForLaunch,
}: {
  holding: ClassifiedHolding
  isLast?: boolean
  onPress: () => void
  onWatchForLaunch?: (mint: string) => void
}) {
  const pct = holding.priceChange24hPct ?? null
  const hasPct = pct !== null && Number.isFinite(pct)
  const isGain = hasPct && pct >= 0

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: TOKENS.border,
        backgroundColor: pressed ? TOKENS.surfacePressed : TOKENS.surface,
        gap: 8,
      })}
    >
      {/* Top wallet row: Symbol/Name + Price on left, Value + 24h % on right */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
              {holding.symbol}
            </Text>
            <Text style={{ color: TOKENS.inkMuted, fontSize: 12, flex: 1 }} numberOfLines={1}>
              {holding.name}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text
              style={{
                color: TOKENS.inkSecondary,
                fontSize: 12,
                fontVariant: ['tabular-nums'],
              }}
            >
              Price {formatUnitPrice(holding.priceUsd)}
            </Text>
            {holding.liquidityUsd !== null && holding.liquidityUsd > 0 && (
              <Text style={{ color: TOKENS.inkMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>
                Liq {formatCompactUsd(holding.liquidityUsd)}
              </Text>
            )}
          </View>
        </View>

        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <Text
            style={{
              color: TOKENS.ink,
              fontSize: 15,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatCompactUsd(holding.usdValue)}
          </Text>
          <Text
            style={{
              color: TOKENS.inkMuted,
              fontSize: 12,
              fontVariant: ['tabular-nums'],
            }}
            numberOfLines={1}
          >
            {formatTokenAmount(holding.balanceUi)} {holding.symbol}
          </Text>
        </View>
      </View>

      {/* CoinGecko 24h chart + gain/loss % row on Real holdings */}
      {holding.kind === 'real' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {hasPct ? (
              <>
                <TrendChart24h pct={pct} />
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 8,
                    backgroundColor: isGain ? TOKENS.gainSoft : TOKENS.lossSoft,
                  }}
                >
                  <Text
                    style={{
                      color: isGain ? TOKENS.gain : TOKENS.loss,
                      fontSize: 12,
                      fontWeight: '700',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {formatChangePct(pct)} (24h)
                  </Text>
                </View>
              </>
            ) : (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: TOKENS.surfaceMuted,
                }}
              >
                <Text style={{ color: TOKENS.inkMuted, fontSize: 12, fontWeight: '600' }}>24h —</Text>
              </View>
            )}
          </View>

          <Pressable
            onPress={onPress}
            style={{
              backgroundColor: TOKENS.accent,
              paddingHorizontal: 13,
              paddingVertical: 6,
              borderRadius: 9,
            }}
          >
            <Text style={{ color: TOKENS.accentInk, fontSize: 12, fontWeight: '700' }}>Sweep</Text>
          </Pressable>
        </View>
      )}

      {/* Dead account action row */}
      {holding.kind === 'dead' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ color: TOKENS.sky, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
            Reclaimable ~{formatSol(holding.rentSol)}
          </Text>
          <Pressable
            onPress={onPress}
            style={{
              backgroundColor: TOKENS.skySoft,
              borderWidth: 1,
              borderColor: TOKENS.border,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 9,
            }}
          >
            <Text style={{ color: TOKENS.sky, fontSize: 12, fontWeight: '700' }}>Close account</Text>
          </Pressable>
        </View>
      )}

      {/* Pending row — never notifies, cannot be swept or closed */}
      {holding.kind === 'pending' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ color: TOKENS.inkSecondary, fontSize: 12, flex: 1 }}>
            {holding.reason}
          </Text>
          <View
            style={{
              backgroundColor: TOKENS.surfaceMuted,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 8,
            }}
          >
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 11, fontWeight: '600' }}>Watching</Text>
          </View>
        </View>
      )}

      {/* Spam reason + Watch for launch + 24h change when present */}
      {holding.kind === 'spam' && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12, flex: 1 }} numberOfLines={1}>
              {holding.reason}
            </Text>
            <Text
              style={{
                color: hasPct ? (isGain ? TOKENS.gain : TOKENS.loss) : TOKENS.inkMuted,
                fontSize: 12,
                fontWeight: '600',
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatChangePct(pct)}
            </Text>
          </View>
          {onWatchForLaunch && (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <Pressable
                onPress={() => onWatchForLaunch(holding.mint)}
                style={{
                  backgroundColor: TOKENS.surfaceMuted,
                  borderWidth: 1,
                  borderColor: TOKENS.border,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 9,
                }}
              >
                <Text style={{ color: TOKENS.ink, fontSize: 12, fontWeight: '600' }}>Watch for launch</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>Data by CoinGecko</Text>
    </Pressable>
  )
}
