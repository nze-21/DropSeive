import {
  address,
  appendTransactionMessageInstruction,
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
 * Close one empty token account and send its rent back to the owner.
 * Built with the SPL Token program's close-account instruction, signed
 * through Mobile Wallet Adapter, then sent to the cluster RPC.
 * The account must hold a zero balance; the program rejects a close otherwise.
 */
export async function signAndSendCloseAccount(args: {
  client: SolanaClient
  account: Account
  signTransactions: SignTransactions
  /** Token account to close. */
  tokenAccount: string
}): Promise<{ signature: string; explorerUrl: string }> {
  const owner = address(args.account.address)
  const tokenAccount = address(args.tokenAccount)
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

/** Signature of a signed transaction, for display after a successful close. */
export function signatureFromSignedTransaction(signed: unknown): string | null {
  try {
    return getSignatureFromTransaction(signed as never)
  } catch {
    return null
  }
}
