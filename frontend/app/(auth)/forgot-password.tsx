import { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, router } from 'expo-router';
import { sendPasswordResetEmail } from 'firebase/auth';
import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { getFriendlyAuthError } from '../../lib/authErrors';
import { auth } from '../../lib/firebase';

export default function ForgotPasswordScreen() {
  const { colors } = useAppTheme();

  const [email, setEmail] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSendReset() {
    const normalized = email.trim();

    if (!normalized || !normalized.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    try {
      setBusy(true);
      setError('');
      await sendPasswordResetEmail(auth, normalized);
      setSent(true);
    } catch (err) {
      setError(getFriendlyAuthError(err, 'reset'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardScreen header={<BackHeader title="Forgot Password" />}>
      <View style={styles.container}>
        <View style={styles.brand}>
          <BrandLogo variant="header" size={42} />
        </View>

        <View style={styles.headingContainer}>
          <Text style={[styles.heading, { color: colors.text }]}>
            Reset your password
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Enter your registered email address and we&apos;ll send you a link
            to choose a new password.
          </Text>
        </View>

        {sent ? (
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
                styles.statusBadge,
                { backgroundColor: colors.surfaceSecondary },
              ]}
            >
              <Ionicons
                name="checkmark-circle"
                size={15}
                color={colors.success}
              />
              <Text style={[styles.badgeText, { color: colors.success }]}>
                Reset email requested
              </Text>
            </View>
            <Text style={[styles.successTitle, { color: colors.text }]}>
              Check your inbox
            </Text>
            <Text style={[styles.successBody, { color: colors.textSecondary }]}>
              If an account exists for {email.trim()}, you will receive a
              password reset link shortly.
            </Text>

            <TouchableOpacity
              style={[styles.button, { backgroundColor: colors.primary }]}
              onPress={() => router.replace('/(auth)/login')}
              activeOpacity={0.85}
            >
              <Text style={[styles.buttonText, { color: colors.onPrimary }]}>
                Back to Sign In
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.resendRow}
              onPress={handleSendReset}
              disabled={busy}
            >
              <Text style={[styles.resendText, { color: colors.accent }]}>
                {busy ? 'Sending...' : 'Resend reset email'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              EMAIL ADDRESS
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: focused ? colors.accent : colors.border,
                  color: colors.text,
                },
              ]}
              placeholder="Enter your email"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="send"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={handleSendReset}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (error) setError('');
              }}
            />

            {error ? (
              <View
                style={[
                  styles.errorBox,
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
                styles.button,
                { backgroundColor: colors.primary },
                busy && styles.buttonDisabled,
              ]}
              onPress={handleSendReset}
              disabled={busy}
              activeOpacity={0.85}
            >
              {busy ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: colors.onPrimary }]}>
                  Send Reset Link
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Remembered your password?{' '}
          </Text>
          <Link
            href="/(auth)/login"
            style={[styles.link, { color: colors.accent }]}
          >
            Sign In
          </Link>
        </View>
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
    marginBottom: 22,
  },
  headingContainer: {
    marginBottom: 22,
  },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 8,
    lineHeight: 21,
  },
  form: {
    width: '100%',
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  successTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 8,
  },
  successBody: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1.25,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    fontSize: 15,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  button: {
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  resendRow: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 4,
  },
  resendText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 26,
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontWeight: '800',
    fontSize: 14,
  },
});
