import { Image, Pressable, Text, View } from 'react-native'
import { Stack } from 'expo-router/stack'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

const DROPSIEVE_LOGO = require('../../../assets/images/icon.png')

function NetworkPill() {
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
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        backgroundColor: '#16181C',
        borderWidth: 1,
        borderColor: '#24272E',
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 99,
          backgroundColor: isMainnet ? '#4ADE80' : '#FBBF24',
        }}
      />
      <Text style={{ color: '#E4E4E7', fontSize: 12, fontWeight: '500' }}>{cluster.label}</Text>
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
          headerRight: () => <NetworkPill />,
          headerTitle: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <Image source={DROPSIEVE_LOGO} style={{ width: 26, height: 26, borderRadius: 7 }} />
              <Text style={{ color: '#F4F4F5', fontSize: 16, fontWeight: '700', letterSpacing: -0.3 }}>DropSieve</Text>
            </View>
          ),
          title: 'DropSieve',
        }}
      />
      <Stack.Screen
        name="activity"
        options={{
          headerRight: () => <NetworkPill />,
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
