
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect } from 'expo-router';

import { useAuth } from '../contexts/AuthContext';
import { useAppTheme } from '../constants/theme';
import { getMyGroups, syncUserWithBackend } from '../lib/api';

type Destination = 'house-setup' | 'dashboard';

export default function Index() {
  const { user, loading } = useAuth();
  const theme = useAppTheme();

  const [destination, setDestination] = useState<Destination | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function checkMembership() {
      if (!user || loading) return;

      setChecking(true);
      setDestination(null);
      setError('');

      try {
        // Make sure the local PostgreSQL user profile exists.
        await syncUserWithBackend(user);

        // Check whether the user belongs to any active houses.
        const groups = await getMyGroups(user);

        if (!cancelled) {
          setDestination(
            groups.length > 0 ? 'dashboard' : 'house-setup'
          );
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

    void checkMembership();

    return () => {
      cancelled = true;
    };
  }, [user, loading, retry]);

  if (loading) {
    return (
      <LoadingScreen />
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (destination === 'house-setup') {
    return <Redirect href="/(auth)/house-setup" />;
  }

  if (destination === 'dashboard') {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.colors.background },
      ]}
    >
      {checking ? (
        <>
          <ActivityIndicator
            size="large"
            color={theme.colors.primary}
          />
          <Text style={[styles.message, { color: theme.colors.textSecondary }]}>
            Checking your houses...
          </Text>
        </>
      ) : (
        <>
          <Text style={[styles.error, { color: theme.colors.error }]}>
            {error || 'Unable to load your account.'}
          </Text>

          <TouchableOpacity
            style={[
              styles.button,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={() => setRetry(value => value + 1)}
          >
            <Text style={styles.buttonText}>Try Again</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

function LoadingScreen() {
  const theme = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.colors.background },
      ]}
    >
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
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
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
