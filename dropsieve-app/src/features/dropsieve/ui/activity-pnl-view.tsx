import { ScrollView, Text, View } from 'react-native'
import { formatCompactUsd } from '@/lib/sieve/format'
import type { PnlSummary, Trade, Transfer } from '@/lib/sieve/types'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { TOKENS } from './tokens'

function formatSignedUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  if (value > 0) return `+${formatCompactUsd(value)}`
  return formatCompactUsd(value)
}

function signedColor(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value === 0) return TOKENS.inkMuted
  return value > 0 ? TOKENS.gain : TOKENS.loss
}

function shortTime(ts: string | null): string {
  if (!ts) return '—'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return ts.slice(0, 16)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function ActivityPnlView({
  pnl,
  transfers,
  trades,
  isDemo,
}: {
  pnl: PnlSummary | null
  transfers: Transfer[]
  trades: Trade[]
  isDemo: boolean
}) {
  return (
    <View style={{ gap: 14 }}>
      {/* PnL Summary Card */}
      <View
        style={{
          backgroundColor: TOKENS.surface,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: TOKENS.border,
          padding: 16,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700' }}>Wallet PnL</Text>
          <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>
            {isDemo ? 'Demo data · CoinGecko schema' : 'Data by CoinGecko'}
          </Text>
        </View>

        <View
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderTopColor: TOKENS.border,
            paddingTop: 12,
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Realized PnL</Text>
            <Text
              style={{
                color: signedColor(pnl?.realizedUsd ?? null),
                fontSize: 20,
                fontWeight: '700',
                marginTop: 4,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatSignedUsd(pnl?.realizedUsd ?? null)}
            </Text>
          </View>
          <View style={{ width: 1, backgroundColor: TOKENS.border }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>Unrealized PnL</Text>
            <Text
              style={{
                color: signedColor(pnl?.unrealizedUsd ?? null),
                fontSize: 20,
                fontWeight: '700',
                marginTop: 4,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatSignedUsd(pnl?.unrealizedUsd ?? null)}
            </Text>
          </View>
        </View>
      </View>

      {/* Transfers Feed */}
      <View
        style={{
          backgroundColor: TOKENS.surface,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: TOKENS.border,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderBottomColor: TOKENS.border,
          }}
        >
          <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700' }}>Recent transfers</Text>
          <Text style={{ color: TOKENS.inkMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>
            {transfers.length}
          </Text>
        </View>

        {transfers.length === 0 ? (
          <Text style={{ color: TOKENS.inkMuted, fontSize: 13, padding: 16 }}>
            No recent token transfers returned by CoinGecko.
          </Text>
        ) : (
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 260 }}>
            {transfers.slice(0, 40).map((tx, idx) => {
              const isIn = tx.direction === 'in'
              return (
                <View
                  key={`${tx.txHash ?? tx.mint}-${idx}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderBottomWidth: idx === Math.min(transfers.length, 40) - 1 ? 0 : 1,
                    borderBottomColor: TOKENS.border,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 6,
                          backgroundColor: isIn ? TOKENS.gainSoft : TOKENS.surfaceMuted,
                        }}
                      >
                        <Text
                          style={{
                            color: isIn ? TOKENS.gain : TOKENS.inkSecondary,
                            fontSize: 11,
                            fontWeight: '700',
                          }}
                        >
                          {isIn ? 'Received' : 'Sent'}
                        </Text>
                      </View>
                      <Text
                        style={{ color: TOKENS.ink, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                        numberOfLines={1}
                      >
                        {tx.amount}
                      </Text>
                    </View>
                    <Text style={{ color: TOKENS.inkMuted, fontSize: 11, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                      Mint {ellipsify(tx.mint, 5)}
                    </Text>
                  </View>
                  <Text style={{ color: TOKENS.inkSecondary, fontSize: 12 }}>{shortTime(tx.timestamp)}</Text>
                </View>
              )
            })}
          </ScrollView>
        )}
      </View>

      {/* Trades Feed */}
      <View
        style={{
          backgroundColor: TOKENS.surface,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: TOKENS.border,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderBottomWidth: 1,
            borderBottomColor: TOKENS.border,
          }}
        >
          <Text style={{ color: TOKENS.ink, fontSize: 15, fontWeight: '700' }}>DEX trades</Text>
          <Text style={{ color: TOKENS.inkMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>{trades.length}</Text>
        </View>

        {trades.length === 0 ? (
          <Text style={{ color: TOKENS.inkMuted, fontSize: 13, padding: 16 }}>
            No recent DEX trades returned by CoinGecko.
          </Text>
        ) : (
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 240 }}>
            {trades.slice(0, 30).map((trade, idx) => {
              const isBuy = trade.side === 'buy'
              return (
                <View
                  key={trade.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderBottomWidth: idx === Math.min(trades.length, 30) - 1 ? 0 : 1,
                    borderBottomColor: TOKENS.border,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 6,
                        backgroundColor: isBuy ? TOKENS.gainSoft : TOKENS.lossSoft,
                      }}
                    >
                      <Text
                        style={{
                          color: isBuy ? TOKENS.gain : TOKENS.loss,
                          fontSize: 11,
                          fontWeight: '700',
                        }}
                      >
                        {isBuy ? 'Buy' : 'Sell'}
                      </Text>
                    </View>
                    <Text style={{ color: TOKENS.ink, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                      {trade.tokenSymbol}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={{ color: TOKENS.ink, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                      {trade.volumeUsd === null ? '—' : formatCompactUsd(trade.volumeUsd)}
                    </Text>
                    <Text style={{ color: TOKENS.inkMuted, fontSize: 11 }}>{shortTime(trade.timestamp)}</Text>
                  </View>
                </View>
              )
            })}
          </ScrollView>
        )}
      </View>

      <Text style={{ color: TOKENS.inkMuted, fontSize: 11, textAlign: 'center' }}>
        Data by CoinGecko · Onchain wallet transfers, trades, and PnL
      </Text>
    </View>
  )
}
