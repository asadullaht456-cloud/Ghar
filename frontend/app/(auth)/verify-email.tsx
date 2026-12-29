import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import { sendEmailVerification } from 'firebase/auth';
import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { getFriendlyAuthError } from '../../lib/authErrors';
import { auth } from '../../lib/firebase';

export default function VerifyEmailScreen() {
  const { colors } = useAppTheme();
  const { user, logout } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  async function handleCheckVerification() {
    if (!auth.currentUser) return;

    try {
      setChecking(true);
      setError('');
      setMessage('');

      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);

      if (auth.currentUser.emailVerified) {
        router.replace('/');
      } else {
        setError(
          'Your email is not verified yet. Please click the link in your inbox and try again.'
        );
      }
    } catch (err) {
      setError(getFriendlyAuthError(err, 'verify'));
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    if (!auth.currentUser || cooldown > 0) return;

    try {
      setResending(true);
      setError('');
      setMessage('');
      await sendEmailVerification(auth.currentUser);
      setMessage('A new verification email has been sent.');
      setCooldown(30);
    } catch (err) {
      setError(getFriendlyAuthError(err, 'verify'));
    } finally {
      setResending(false);
    }
  }

  async function handleSignOut() {
    await logout();
    router.replace('/(auth)/login');
  }

  return (
    <KeyboardScreen
      header={<BackHeader title="Verify Email" onBack={handleSignOut} />}
    >
      <View style={styles.container}>
        <View style={styles.brand}>
          <BrandLogo variant="header" size={42} />
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.statusPill,
              { backgroundColor: colors.surfaceSecondary },
            ]}
          >
            <Text style={[styles.statusLabel, { color: colors.accent }]}>
              Status: Not verified
            </Text>
          </View>

          <Text style={[styles.heading, { color: colors.text }]}>
            Verify your email
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Verification link sent to:
          </Text>
          <Text style={[styles.email, { color: colors.primary }]}>
            {user.email}
          </Text>
          <Text style={[styles.instructions, { color: colors.textSecondary }]}>
            Open the link in your inbox, then tap the button below to continue.
          </Text>

          {message ? (
            <View
              style={[
                styles.statusBox,
                { backgroundColor: colors.surfaceSecondary },
              ]}
            >
              <Text style={[styles.successText, { color: colors.success }]}>
                {message}
              </Text>
            </View>
          ) : null}

          {error ? (
            <View
              style={[
                styles.statusBox,
                { backgroundColor: colors.surfaceSecondary },
              ]}
            >
              <Text style={[styles.errorText, { color: colors.error }]}>
                {error}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[
              styles.primaryButton,
              { backgroundColor: colors.primary },
              checking && styles.disabled,
            ]}
            onPress={handleCheckVerification}
            disabled={checking || resending}
            activeOpacity={0.85}
          >
            {checking ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text
                style={[styles.primaryButtonText, { color: colors.onPrimary }]}
              >
                I&apos;ve Verified — Continue
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
              (resending || cooldown > 0) && styles.disabled,
            ]}
            onPress={handleResend}
            disabled={checking || resending || cooldown > 0}
            activeOpacity={0.85}
          >
            {resending ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text
                style={[styles.secondaryButtonText, { color: colors.primary }]}
              >
                {cooldown > 0
                  ? `Resend Email (${cooldown}s)`
                  : 'Resend Verification Email'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.switchAccount}
          onPress={handleSignOut}
        >
          <Text style={[styles.switchText, { color: colors.textSecondary }]}>
            Wrong email?{' '}
            <Text style={{ color: colors.accent, fontWeight: '800' }}>
              Return to Sign In
            </Text>
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  brand: {
    alignItems: 'center',
    marginBottom: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 12,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  heading: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  email: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 5,
    marginBottom: 10,
  },
  instructions: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 18,
  },
  statusBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  successText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
  },
  switchAccount: {
    alignItems: 'center',
    marginTop: 22,
  },
  switchText: {
    fontSize: 14,
  },
});
