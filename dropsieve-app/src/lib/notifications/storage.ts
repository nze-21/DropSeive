import { createMMKV } from 'react-native-mmkv'

const storage = createMMKV({ id: 'dropsieve' })

export const SEEN_MINTS_KEY = 'dropsieve:seen-mints'
export const WATCHED_MINTS_KEY = 'dropsieve:watched-mints'
export const WALLET_ADDRESS_KEY = 'dropsieve:wallet-address'

export function loadMintSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(storage.getString(key) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function saveMintSet(key: string, mints: Set<string>): void {
  storage.set(key, JSON.stringify([...mints]))
}

export function loadWalletAddress(): string | null {
  const value = storage.getString(WALLET_ADDRESS_KEY)
  return value && value.trim().length > 0 ? value : null
}

export function saveWalletAddress(address: string | null): void {
  if (address && address.trim().length > 0) {
    storage.set(WALLET_ADDRESS_KEY, address)
  } else {
    storage.remove(WALLET_ADDRESS_KEY)
  }
}
