import { Image, Pressable, Text, View } from 'react-native'
import { Stack } from 'expo-router/stack'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { TOKENS } from '@/features/dropsieve/ui/tokens'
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
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: isMainnet ? TOKENS.accentSoft : TOKENS.warnSoft,
        borderWidth: 1,
        borderColor: isMainnet ? TOKENS.borderTint : TOKENS.border,
      }}
    >
      <Text
        style={{
          color: isMainnet ? TOKENS.accent : TOKENS.warn,
          fontSize: 12,
          fontWeight: '600',
        }}
      >
        {cluster.label}
      </Text>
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
              <Image source={DROPSIEVE_LOGO} style={{ width: 28, height: 28, borderRadius: 8 }} />
              <Text style={{ color: TOKENS.ink, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 }}>DropSieve</Text>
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
