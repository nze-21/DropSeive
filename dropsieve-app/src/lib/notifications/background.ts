import * as BackgroundFetch from 'expo-background-fetch'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { CoinGeckoClient } from '@/lib/coingecko/client'
import { findNewRealDrops, mintSet, sieveHoldings } from '@/lib/sieve/sieve'
import { draftRealDropNotifications } from '@/lib/sieve/notify'

export const DROPSIEVE_BACKGROUND_TASK = 'dropsieve-check'

/** Storage key for the mint set from the last background scan. */
export const LAST_SCAN_MINTS_KEY = 'dropsieve:last-scan-mints'

export interface BackgroundCheckDeps {
  client: CoinGeckoClient
  address: string
  /** Real mints already notified in previous scans. */
  previousMints: ReadonlySet<string>
  /** Optional mints explicitly watched for launch by the user. */
  watchedMints?: ReadonlySet<string>
  notify: (draft: { title: string; body: string; mint: string }) => Promise<void>
}

/**
 * One background check. Pure apart from the injected client and notify
 * callback, so it can be tested without a phone. Re-evaluates Pending and
 * watched holdings every 15 minutes; returns only the real mint set so a
 * Pending holding that later passes the sieve flips to Real and notifies.
 */
export async function runBackgroundCheck(deps: BackgroundCheckDeps): Promise<Set<string>> {
  const holdings = await deps.client.getBalances(deps.address)
  const result = sieveHoldings(holdings, undefined, deps.watchedMints)
  const newDrops = findNewRealDrops(deps.previousMints, result)
  for (const draft of draftRealDropNotifications(newDrops)) {
    await deps.notify(draft)
  }
  return mintSet(result.real)
}

export async function scheduleBackgroundNotifications(): Promise<void> {
  await Notifications.requestPermissionsAsync()
  await Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
}

export function defineBackgroundTask(
  loadClientAndAddress: () => Promise<{ client: CoinGeckoClient; address: string } | null>,
  loadPreviousMints: () => Promise<Set<string>>,
  saveMints: (mints: Set<string>) => Promise<void>,
  loadWatchedMints?: () => Promise<Set<string>>,
): void {
  TaskManager.defineTask(DROPSIEVE_BACKGROUND_TASK, async () => {
    try {
      const loaded = await loadClientAndAddress()
      if (!loaded) return BackgroundFetch.BackgroundFetchResult.NoData
      const previous = await loadPreviousMints()
      const watchedMints = loadWatchedMints ? await loadWatchedMints() : undefined
      const next = await runBackgroundCheck({
        ...loaded,
        previousMints: previous,
        watchedMints,
        notify: async (draft) => {
          await Notifications.scheduleNotificationAsync({
            content: { title: draft.title, body: draft.body, data: { mint: draft.mint } },
            trigger: null,
          })
        },
      })
      await saveMints(next)
      return BackgroundFetch.BackgroundFetchResult.NewData
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed
    }
  })
}

export async function registerBackgroundCheck(): Promise<void> {
  await BackgroundFetch.registerTaskAsync(DROPSIEVE_BACKGROUND_TASK, {
    minimumInterval: 60 * 15,
    stopOnTerminate: false,
    startOnBoot: true,
  })
}
