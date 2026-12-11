import { Image, Pressable, Text, View } from 'react-native'
import { Stack } from 'expo-router/stack'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

const DROPSIEVE_LOGO = require('../../../assets/images/icon.png')

function NetworkBadge() {
  const { cluster, clusters, setCluster } = useAppCluster()
  const isMainnet = cluster.id === 'solana:mainnet'

  const toggleCluster = () => {
    const nextId = isMainnet ? 'solana:devnet' : 'solana:mainnet'
    const target = clusters.find((c) => c.id === nextId && c.isEnabled)
    if (target) setCluster(target.id)
  }

  return (
    <Pressable
      onPress={toggleCluster}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: isMainnet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)',
      }}
    >
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 999,
          backgroundColor: isMainnet ? '#10B981' : '#F59E0B',
        }}
      />
      <Text style={{ color: '#F8FAFC', fontSize: 12, fontWeight: '600' }}>{cluster.label}</Text>
    </Pressable>
  )
}

export default function WalletLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack
      screenOptions={{
        gestureEnabled: true,
        ...navigationHeaderOptions,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerRight: () => <NetworkBadge />,
          headerTitle: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={DROPSIEVE_LOGO} style={{ width: 30, height: 30, borderRadius: 9 }} />
              <Text style={{ color: '#F8FAFC', fontSize: 18, fontWeight: '800', letterSpacing: -0.3 }}>DropSieve</Text>
            </View>
          ),
          title: 'DropSieve',
        }}
      />
      <Stack.Screen
        name="activity"
        options={{
          headerRight: () => <NetworkBadge />,
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="time-outline"
              tintColor={tintColor}
              title="Activity"
            />
          ),
          title: 'Activity',
        }}
      />
    </Stack>
  )
}
