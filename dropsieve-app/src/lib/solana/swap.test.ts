import { describe, expect, it } from 'vitest'
import {
  appendTransactionMessageInstruction,
  compileTransaction,
  createTransactionMessage,
  getBase64Decoder,
  getTransactionDecoder,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'
import { getAddMemoInstruction } from '@solana-program/memo'
import { decodeSwapTransaction } from './swap'

describe('decodeSwapTransaction', () => {
  it('round-trips a compiled transaction through base64', () => {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer('11111111111111111111111111111111' as never, m),
      (m) =>
        setTransactionMessageLifetimeUsingBlockhash(
          { blockhash: '11111111111111111111111111111111' as never, lastValidBlockHeight: 1n } as never,
          m,
        ),
      (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo: 'dropsieve-test' }), m),
    )
    const transaction = compileTransaction(message)
    const bytes = getTransactionEncoder().encode(transaction)
    const base64 = getBase64Decoder().decode(bytes)
    const decoded = decodeSwapTransaction(base64)
    expect(getTransactionEncoder().encode(decoded)).toEqual(bytes)
    expect(getTransactionDecoder().decode(getTransactionEncoder().encode(decoded))).toBeDefined()
  })
  it('rejects an invalid base64 string', () => {
    expect(() => decodeSwapTransaction('!!!not-base64!!!')).toThrow()
  })
})
