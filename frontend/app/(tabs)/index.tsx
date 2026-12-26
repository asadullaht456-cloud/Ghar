
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { useAppTheme } from '../../constants/theme';

export default function Dashboard() {
  const {
    user,
    profile,
    backendError,
    retryBackendSync,
    logout,
  } = useAuth();

  const theme = useAppTheme();
  const styles = createStyles(theme);

  async function handleLogout() {
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch (error) {
      Alert.alert(
        'Logout failed',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>GHAR</Text>

      <Text style={styles.tagline}>
        MANAGE • SHARE • SETTLE • TOGETHER
      </Text>

      <Text style={styles.heading}>Welcome home!</Text>

      <Text style={styles.name}>
        {profile?.fullName ?? user?.displayName ?? 'Member'}
      </Text>

      <Text style={styles.email}>{user?.email}</Text>

      {backendError ? (
        <View style={styles.errorBox}>
          <Text style={styles.error}>{backendError}</Text>

          <TouchableOpacity onPress={retryBackendSync}>
            <Text style={styles.retry}>Retry connection</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Text style={styles.success}>
          Your account is connected to GHAR.
        </Text>
      )}

      <Text style={styles.description}>
        Your groups, shopping lists and shared expenses
        will appear here.
      </Text>

      <TouchableOpacity
        style={styles.button}
        onPress={handleLogout}
        activeOpacity={0.85}
      >
        <Text style={styles.buttonText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useAppTheme>) {
  const { colors } = theme;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      padding: 28,
      justifyContent: 'center',
    },
    logo: {
      color: colors.primary,
      fontSize: 38,
      fontWeight: '900',
      letterSpacing: 5,
      textAlign: 'center',
    },
    tagline: {
      color: colors.textSecondary,
      fontSize: 9,
      letterSpacing: 1.3,
      textAlign: 'center',
      marginTop: 8,
    },
    heading: {
      color: colors.text,
      fontSize: 29,
      fontWeight: '800',
      marginTop: 55,
    },
    name: {
      color: colors.accent,
      fontSize: 22,
      fontWeight: '700',
      marginTop: 12,
    },
    email: {
      color: colors.textSecondary,
      marginTop: 6,
      fontSize: 14,
    },
    success: {
      color: colors.success,
      marginTop: 30,
      fontWeight: '600',
    },
    errorBox: {
      backgroundColor: colors.surfaceSecondary,
      padding: 16,
      borderRadius: 14,
      marginTop: 25,
      borderWidth: 1,
      borderColor: colors.border,
    },
    error: {
      color: colors.error,
    },
    retry: {
      color: colors.accent,
      fontWeight: 'bold',
      marginTop: 12,
    },
    description: {
      color: colors.textSecondary,
      lineHeight: 24,
      marginTop: 25,
      fontSize: 14,
    },
    button: {
      backgroundColor: colors.primary,
      padding: 17,
      borderRadius: 14,
      alignItems: 'center',
      marginTop: 45,
    },
    buttonText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: 16,
    },
  });
}
