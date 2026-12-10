import { getBase64Decoder, getBase64Encoder, getTransactionDecoder, getTransactionEncoder } from '@solana/kit'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { JUPITER_QUOTE_PATH, JUPITER_SWAP_PATH } from './constants'

export interface SwapQuote {
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  otherAmountThreshold: string
  priceImpactPct: string
  /** Raw Jupiter quote response, passed back unchanged to the swap call. */
  raw: Record<string, unknown>
}

export interface SwapResult {
  signature: string
  /** Solscan link for the submitted transaction. */
  explorerUrl: string
}

type SignTransactions = ReturnType<typeof useMobileWallet>['signTransactions']

// In @solana/kit the base64 encoder turns a base64 string into bytes and
// the decoder turns bytes back into a base64 string.
function decodeBase64(value: string): Uint8Array {
  return new Uint8Array(getBase64Encoder().encode(value))
}

function encodeBase64(bytes: Uint8Array): string {
  return getBase64Decoder().decode(bytes)
}

/** Decode a Jupiter swap transaction (base64 versioned transaction) into a transaction object. */
export function decodeSwapTransaction(base64: string) {
  return getTransactionDecoder().decode(decodeBase64(base64))
}

export async function fetchSwapQuote(args: {
  proxyBaseUrl: string
  inputMint: string
  outputMint: string
  amount: string
  slippageBps?: number
}): Promise<SwapQuote> {
  const params = new URLSearchParams({
    inputMint: args.inputMint,
    outputMint: args.outputMint,
    amount: args.amount,
    slippageBps: String(args.slippageBps ?? 100),
  })
  const response = await fetch(`${args.proxyBaseUrl}${JUPITER_QUOTE_PATH}?${params.toString()}`)
  if (!response.ok) throw new Error(`Jupiter quote failed with ${response.status}`)
  const raw = (await response.json()) as Record<string, unknown>
  if (typeof raw.outAmount !== 'string') throw new Error('Jupiter returned a quote without an output amount.')
  return {
    inputMint: args.inputMint,
    outputMint: args.outputMint,
    inAmount: String(raw.inAmount ?? args.amount),
    outAmount: raw.outAmount,
    otherAmountThreshold: String(raw.otherAmountThreshold ?? ''),
    priceImpactPct: String(raw.priceImpactPct ?? ''),
    raw,
  }
}

/**
 * Sign and send a Jupiter swap transaction.
 *
 * The proxy returns the swap transaction as base64. The app decodes it, asks
 * the connected wallet to sign it through Mobile Wallet Adapter, then sends
 * the signed transaction to the cluster RPC. Nothing is sent without the
 * user approving the signature in their wallet.
 */
export async function signAndSendSwap(args: {
  proxyBaseUrl: string
  quote: SwapQuote
  userPublicKey: string
  client: SolanaClient
  signTransactions: SignTransactions
  account: Account
}): Promise<SwapResult> {
  const response = await fetch(`${args.proxyBaseUrl}${JUPITER_SWAP_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ quoteResponse: args.quote.raw, userPublicKey: args.userPublicKey }),
  })
  if (!response.ok) throw new Error(`Jupiter swap failed with ${response.status}`)
  const body = (await response.json()) as { swapTransaction?: string }
  if (typeof body.swapTransaction !== 'string' || body.swapTransaction.length === 0) {
    throw new Error('Jupiter returned no swap transaction.')
  }
  const transaction = decodeSwapTransaction(body.swapTransaction)
  const signed = (await args.signTransactions(transaction as never)) as unknown
  // signTransactions returns the signed transaction; re-encode it for send.
  const signedBytes = new Uint8Array(getTransactionEncoder().encode(signed as never))
  const signature = await args.client.rpc
    .sendTransaction(encodeBase64(signedBytes) as never, { encoding: 'base64' })
    .send()
  const sig = String(signature)
  return { signature: sig, explorerUrl: `https://solscan.io/tx/${sig}` }
}
