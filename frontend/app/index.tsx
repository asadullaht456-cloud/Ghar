import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';

import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import { useAppTheme } from '../constants/theme';
import { joinGroup, syncUserWithBackend } from '../lib/api';
import {
  clearPendingInviteCode,
  getPendingInviteCode,
} from '../lib/invites';
import { ONBOARDING_COMPLETED_KEY } from './(auth)/onboarding';

type Destination = 'onboarding' | 'welcome' | 'house-setup' | 'dashboard';

export default function Index() {
  const { user, loading } = useAuth();
  const { refreshGroups } = useGroups();
  const theme = useAppTheme();

  const [destination, setDestination] = useState<Destination | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function resolveStartRoute() {
      if (loading) return;

      setChecking(true);
      setDestination(null);
      setError('');

      if (!user) {
        try {
          const completed = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
          if (!cancelled) {
            setDestination(completed === 'true' ? 'welcome' : 'onboarding');
            setChecking(false);
          }
        } catch {
          if (!cancelled) {
            setDestination('welcome');
            setChecking(false);
          }
        }
        return;
      }

      try {
        await syncUserWithBackend(user);

        const pendingCode = await getPendingInviteCode();
        if (pendingCode) {
          try {
            const joined = await joinGroup(user, pendingCode);
            await clearPendingInviteCode();
            await refreshGroups();
            if (!cancelled) {
              setDestination('dashboard');
            }
            void joined;
            return;
          } catch {
            // Fall through to normal group check or house-setup if code failed.
          }
        }

        const list = await refreshGroups();
        if (!cancelled) {
          setDestination(list.length > 0 ? 'dashboard' : 'house-setup');
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not connect to GHAR.'
          );
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }

    void resolveStartRoute();

    return () => {
      cancelled = true;
    };
  }, [user, loading, refreshGroups, retry]);

  if (destination === 'onboarding') {
    return <Redirect href="/(auth)/onboarding" />;
  }
  if (destination === 'welcome') {
    return <Redirect href="/(auth)/welcome" />;
  }
  if (destination === 'house-setup') {
    return <Redirect href="/(auth)/house-setup" />;
  }
  if (destination === 'dashboard') {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: theme.colors.background },
      ]}
      edges={['top', 'bottom']}
    >
      <BrandLogo variant="hero" size={140} style={styles.splashLogo} />

      {loading || checking ? (
        <View style={styles.statusBlock}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.message, { color: theme.colors.textSecondary }]}>
            {user ? 'Loading your houses...' : 'Starting GHAR...'}
          </Text>
        </View>
      ) : (
        <View style={styles.statusBlock}>
          <Text style={[styles.error, { color: theme.colors.error }]}>
            {error || 'Unable to load your account.'}
          </Text>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={() => setRetry((value) => value + 1)}
          >
            <Text style={[styles.buttonText, { color: theme.colors.onPrimary }]}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  splashLogo: {
    marginBottom: 24,
  },
  statusBlock: {
    alignItems: 'center',
  },
  message: {
    marginTop: 16,
    fontSize: 14,
  },
  error: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  button: {
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonText: {
    fontWeight: '800',
  },
});
