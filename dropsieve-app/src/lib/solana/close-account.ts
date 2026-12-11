import {
  address,
  appendTransactionMessageInstruction,
  appendTransactionMessageInstructions,
  compileTransaction,
  createTransactionMessage,
  getBase64Decoder,
  getSignatureFromTransaction,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit'
import { getCloseAccountInstruction } from '@solana-program/token'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'

type SignTransactions = ReturnType<typeof useMobileWallet>['signTransactions']

/**
 * Resolve the SPL token account address to close. CoinGecko live balances do
 * not always include the Associated Token Account address, so we look up the
 * owner's zero-balance token account for that mint on-chain when needed.
 */
export async function resolveCloseableTokenAccount(args: {
  client: SolanaClient
  owner: string
  mint: string
  tokenAccount?: string | null
}): Promise<string> {
  if (args.tokenAccount && args.tokenAccount.trim().length > 0) {
    return args.tokenAccount
  }
  const res = await args.client.rpc
    .getTokenAccountsByOwner(address(args.owner), { mint: address(args.mint) }, { encoding: 'jsonParsed' })
    .send()
  const accounts = res.value ?? []
  const empty = accounts.find((entry) => {
    const info = (entry.account.data as { parsed?: { info?: { tokenAmount?: { uiAmount?: number; amount?: string } } } })
      ?.parsed?.info
    return info?.tokenAmount?.amount === '0' || info?.tokenAmount?.uiAmount === 0
  })
  const chosen = empty ?? accounts[0]
  if (!chosen) {
    throw new Error('No closeable empty token account found on-chain for this mint.')
  }
  return String(chosen.pubkey)
}

/**
 * Close one empty token account and send its rent back to the owner.
 * Built with the SPL Token program's close-account instruction, signed
 * through Mobile Wallet Adapter, then sent to the cluster RPC.
 * The account must hold a zero balance; the program rejects a close otherwise.
 */
export async function signAndSendCloseAccount(args: {
  client: SolanaClient
  account: Account
  signTransactions: SignTransactions
  /** Token mint (used to look up the token account if tokenAccount is omitted). */
  mint: string
  /** Token account to close, if already known. */
  tokenAccount?: string | null
}): Promise<{ signature: string; explorerUrl: string }> {
  const owner = address(args.account.address)
  const resolvedAccount = await resolveCloseableTokenAccount({
    client: args.client,
    owner: args.account.address,
    mint: args.mint,
    tokenAccount: args.tokenAccount,
  })
  const tokenAccount = address(resolvedAccount)
  const { value: latestBlockhash } = await args.client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(owner, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) =>
      appendTransactionMessageInstruction(
        getCloseAccountInstruction({ account: tokenAccount, destination: owner, owner }),
        m,
      ),
  )
  const transaction = compileTransaction(message)
  const signed = (await args.signTransactions(transaction as never)) as unknown
  const signedBytes = new Uint8Array(getTransactionEncoder().encode(signed as never))
  const signature = await args.client.rpc
    .sendTransaction(getBase64Decoder().decode(signedBytes) as never, { encoding: 'base64' })
    .send()
  const sig = String(signature)
  return { signature: sig, explorerUrl: `https://solscan.io/tx/${sig}` }
}

/** Split a list of token accounts into safe per-transaction batches (max 10 close instructions per tx). */
export function chunkCloseAccounts<T>(items: readonly T[], batchSize = 10): T[][] {
  if (batchSize <= 0) return [items.slice()]
  const batches: T[][] = []
  for (let i = 0; i < items.length; i += batchSize) {
    batches.push(items.slice(i, i + batchSize))
  }
  return batches
}

/**
 * Batch-close multiple empty SPL token accounts in as few transactions as possible
 * (up to 10 close-account instructions per Solana transaction), signed in the wallet.
 */
export async function signAndSendCloseAllAccounts(args: {
  client: SolanaClient
  account: Account
  signTransactions: SignTransactions
  holdings: readonly { mint: string; tokenAccount?: string | null }[]
}): Promise<{ signatures: string[]; closedCount: number; explorerUrls: string[] }> {
  if (args.holdings.length === 0) {
    throw new Error('No dead accounts to close.')
  }
  const owner = address(args.account.address)
  const resolvedAccounts: string[] = []
  for (const h of args.holdings) {
    const resolved = await resolveCloseableTokenAccount({
      client: args.client,
      owner: args.account.address,
      mint: h.mint,
      tokenAccount: h.tokenAccount,
    })
    resolvedAccounts.push(resolved)
  }

  const batches = chunkCloseAccounts(resolvedAccounts, 10)
  const signatures: string[] = []
  for (const batch of batches) {
    const { value: latestBlockhash } = await args.client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
    const instructions = batch.map((acct) =>
      getCloseAccountInstruction({ account: address(acct), destination: owner, owner }),
    )
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(owner, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    )
    const transaction = compileTransaction(message)
    const signed = (await args.signTransactions(transaction as never)) as unknown
    const signedBytes = new Uint8Array(getTransactionEncoder().encode(signed as never))
    const sig = String(
      await args.client.rpc
        .sendTransaction(getBase64Decoder().decode(signedBytes) as never, { encoding: 'base64' })
        .send(),
    )
    signatures.push(sig)
  }
  return {
    signatures,
    closedCount: resolvedAccounts.length,
    explorerUrls: signatures.map((sig) => `https://solscan.io/tx/${sig}`),
  }
}

/** Signature of a signed transaction, for display after a successful close. */
export function signatureFromSignedTransaction(signed: unknown): string | null {
  try {
    return getSignatureFromTransaction(signed as never)
  } catch {
    return null
  }
}
