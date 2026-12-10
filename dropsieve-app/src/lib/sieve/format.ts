/**
 * Human-readable number formatting for DropSieve UI and sieve reasons.
 * Formats large USD amounts compactly ($1.24M, $10K) instead of $1240000.00.
 */
export function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value)) return '$0.00'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1_000_000_000) {
    return `${sign}$${trimTrailingZeros((abs / 1_000_000_000).toFixed(2))}B`
  }
  if (abs >= 1_000_000) {
    return `${sign}$${trimTrailingZeros((abs / 1_000_000).toFixed(2))}M`
  }
  if (abs >= 10_000) {
    return `${sign}$${trimTrailingZeros((abs / 1_000).toFixed(1))}K`
  }
  if (abs >= 1_000) {
    return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  return `${sign}$${abs.toFixed(2)}`
}

export function formatTokenAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1_000_000_000) return `${sign}${trimTrailingZeros((abs / 1_000_000_000).toFixed(2))}B`
  if (abs >= 1_000_000) return `${sign}${trimTrailingZeros((abs / 1_000_000).toFixed(2))}M`
  if (abs >= 1_000) {
    return `${sign}${abs.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  }
  if (abs >= 1) return `${sign}${trimTrailingZeros(abs.toFixed(3))}`
  return `${sign}${trimTrailingZeros(abs.toFixed(4))}`
}

export function formatSol(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0 SOL'
  return `${trimTrailingZeros(value.toFixed(4))} SOL`
}

function trimTrailingZeros(numeric: string): string {
  return numeric.includes('.') ? numeric.replace(/\.?0+$/, '') : numeric
}
