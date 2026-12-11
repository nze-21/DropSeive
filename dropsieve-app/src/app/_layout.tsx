import '../global.css'
import '@/lib/notifications/register-task'

import { Stack } from 'expo-router/stack'
import { AppProviders } from '@/features/core/data-access/app-providers'
import { useTheme } from '@/features/shell/data-access/use-theme'

export default function Layout() {
  return (
    <AppProviders>
      <AppNavigator />
    </AppProviders>
  )
}

function AppNavigator() {
  const { backgroundColor } = useTheme()

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor },
        headerShown: false,
      }}
    >
      <Stack.Screen name="(wallet)" />
    </Stack>
  )
}
