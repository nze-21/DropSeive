import { Image, Text, View } from 'react-native'
import { Stack } from 'expo-router/stack'

import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

const DROPSIEVE_LOGO = require('../../../assets/images/icon.png')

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
          headerRight: () => <ClusterUiSelect contentWidth={260} triggerClassName="min-w-28 rounded-xl px-3 py-1.5" />,
          headerTitle: () => (
            <View className="flex-row items-center gap-2.5">
              <Image source={DROPSIEVE_LOGO} style={{ width: 28, height: 28, borderRadius: 8 }} />
              <Text className="text-lg font-bold tracking-tight" style={{ color: foregroundColor }}>
                DropSieve
              </Text>
            </View>
          ),
          title: 'DropSieve',
        }}
      />
      <Stack.Screen
        name="activity"
        options={{
          headerRight: () => <ClusterUiSelect contentWidth={260} triggerClassName="min-w-28 rounded-xl px-3 py-1.5" />,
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
