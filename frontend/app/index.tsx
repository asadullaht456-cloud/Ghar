
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useAppTheme } from '../constants/theme';

export default function Index() {
  const { user, loading } = useAuth();
  const theme = useAppTheme();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return user
    ? <Redirect href="/(tabs)" />
    : <Redirect href="/(auth)/login" />;
}
