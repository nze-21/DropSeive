import { describe, expect, it } from 'vitest'
import { formatCompactUsd, formatSol, formatTokenAmount } from './format'

describe('formatCompactUsd', () => {
  it('formats millions and billions compactly', () => {
    expect(formatCompactUsd(1_240_000)).toBe('$1.24M')
    expect(formatCompactUsd(2_000_000)).toBe('$2M')
    expect(formatCompactUsd(1_500_000_000)).toBe('$1.5B')
  })
  it('formats ten-thousands as K and smaller values with two decimals', () => {
    expect(formatCompactUsd(10_000)).toBe('$10K')
    expect(formatCompactUsd(29_744.025)).toBe('$29.7K')
    expect(formatCompactUsd(42.5)).toBe('$42.50')
    expect(formatCompactUsd(0.02)).toBe('$0.02')
  })
})

describe('formatTokenAmount', () => {
  it('formats large and small token balances cleanly', () => {
    expect(formatTokenAmount(0)).toBe('0')
    expect(formatTokenAmount(2.5)).toBe('2.5')
    expect(formatTokenAmount(1173.526)).toBe('1,173.53')
    expect(formatTokenAmount(2_500_000)).toBe('2.5M')
  })
})

describe('formatSol', () => {
  it('formats SOL rent values cleanly', () => {
    expect(formatSol(0)).toBe('0 SOL')
    expect(formatSol(0.00203928)).toBe('0.002 SOL')
    expect(formatSol(0.00407856)).toBe('0.0041 SOL')
  })
})
