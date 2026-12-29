import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import 'react-native-reanimated';
import { useAppTheme } from '../constants/theme';
import { AuthProvider } from '../contexts/AuthContext';
import { GroupProvider } from '../contexts/GroupContext';
import { NotificationProvider } from '../contexts/NotificationContext';
import { ShoppingCheckoutProvider } from '../contexts/ShoppingCheckoutContext';
import { ThemePreferenceProvider } from '../contexts/ThemePreferenceContext';

function RootNavigator() {
  const theme = useAppTheme();

  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="edit-house" />
        <Stack.Screen name="house-admin" />
        <Stack.Screen name="invitations" />
        <Stack.Screen name="scan-invite" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="notification-settings" />
        <Stack.Screen name="shopping/[listId]" />
        <Stack.Screen name="shopping/item-form" />
        <Stack.Screen name="shopping/shop-mode" />
        <Stack.Screen name="shopping/checkout" />
        <Stack.Screen name="shopping/receipt-review" />
        <Stack.Screen name="shopping/checkout-details" />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemePreferenceProvider>
        <AuthProvider>
          <GroupProvider>
            <NotificationProvider>
              <ShoppingCheckoutProvider>
                <RootNavigator />
              </ShoppingCheckoutProvider>
            </NotificationProvider>
          </GroupProvider>
        </AuthProvider>
      </ThemePreferenceProvider>
    </SafeAreaProvider>
  );
}
