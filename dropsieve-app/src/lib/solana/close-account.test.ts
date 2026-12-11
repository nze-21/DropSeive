import { describe, expect, it, vi } from 'vitest'
import { chunkCloseAccounts, resolveCloseableTokenAccount } from './close-account'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'

const OWNER = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY'
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const EMPTY_ATA = 'So11111111111111111111111111111111111111112'

describe('resolveCloseableTokenAccount', () => {
  it('returns the provided tokenAccount directly without hitting RPC', async () => {
    const getTokenAccountsByOwner = vi.fn()
    const client = { rpc: { getTokenAccountsByOwner } } as unknown as SolanaClient
    const resolved = await resolveCloseableTokenAccount({
      client,
      owner: OWNER,
      mint: MINT,
      tokenAccount: EMPTY_ATA,
    })
    expect(resolved).toBe(EMPTY_ATA)
    expect(getTokenAccountsByOwner).not.toHaveBeenCalled()
  })

  it('looks up the zero-balance token account via RPC when tokenAccount is null', async () => {
    const send = vi.fn().mockResolvedValue({
      value: [
        {
          pubkey: EMPTY_ATA,
          account: { data: { parsed: { info: { tokenAmount: { amount: '0', uiAmount: 0 } } } } },
        },
      ],
    })
    const getTokenAccountsByOwner = vi.fn().mockReturnValue({ send })
    const client = { rpc: { getTokenAccountsByOwner } } as unknown as SolanaClient
    const resolved = await resolveCloseableTokenAccount({
      client,
      owner: OWNER,
      mint: MINT,
      tokenAccount: null,
    })
    expect(resolved).toBe(EMPTY_ATA)
    expect(getTokenAccountsByOwner).toHaveBeenCalledTimes(1)
  })

  it('throws a clear error when no closeable account exists on-chain', async () => {
    const send = vi.fn().mockResolvedValue({ value: [] })
    const getTokenAccountsByOwner = vi.fn().mockReturnValue({ send })
    const client = { rpc: { getTokenAccountsByOwner } } as unknown as SolanaClient
    await expect(
      resolveCloseableTokenAccount({ client, owner: OWNER, mint: MINT, tokenAccount: null }),
    ).rejects.toThrow('No closeable empty token account found on-chain for this mint.')
  })
})

describe('chunkCloseAccounts', () => {
  it('splits large dead-account lists into 10-account transaction batches', () => {
    const items = Array.from({ length: 23 }, (_, i) => `Acct${i}`)
    const batches = chunkCloseAccounts(items, 10)
    expect(batches).toHaveLength(3)
    expect(batches[0]).toHaveLength(10)
    expect(batches[1]).toHaveLength(10)
    expect(batches[2]).toHaveLength(3)
  })
})
