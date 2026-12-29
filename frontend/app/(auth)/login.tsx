import { ComponentRef, useRef, useState } from 'react';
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
import { signInWithEmailAndPassword } from 'firebase/auth';
import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { PasswordInput } from '../../components/PasswordInput';
import { useAppTheme } from '../../constants/theme';
import { getFriendlyAuthError } from '../../lib/authErrors';
import { auth } from '../../lib/firebase';

export default function LoginScreen() {
  const { colors } = useAppTheme();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [emailFocused, setEmailFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    try {
      setBusy(true);
      setError('');
      await signInWithEmailAndPassword(auth, normalizedEmail, password);
      router.replace('/');
    } catch (err) {
      setError(getFriendlyAuthError(err, 'login'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardScreen header={<BackHeader title="Sign In" />}>
      <View style={styles.content}>
        <View style={styles.brand}>
          <BrandLogo variant="header" size={44} />
        </View>

        <View style={styles.headingContainer}>
          <Text style={[styles.heading, { color: colors.text }]}>
            Welcome back.
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Your home, your people, everything in one place.
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            EMAIL ADDRESS
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: emailFocused ? colors.accent : colors.border,
                color: colors.text,
              },
            ]}
            placeholder="Enter your email"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            blurOnSubmit={false}
            onFocus={() => setEmailFocused(true)}
            onBlur={() => setEmailFocused(false)}
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (error) setError('');
            }}
          />

          <PasswordInput
            ref={passwordRef}
            label="PASSWORD"
            placeholder="Enter your password"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (error) setError('');
            }}
          />

          <View style={styles.optionsRow}>
            <TouchableOpacity
              style={styles.rememberRow}
              onPress={() => setRememberMe((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberMe }}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: rememberMe ? colors.primary : colors.border,
                    backgroundColor: rememberMe
                      ? colors.primary
                      : colors.surface,
                  },
                ]}
              >
                {rememberMe ? (
                  <Ionicons
                    name="checkmark"
                    size={13}
                    color={colors.onPrimary}
                  />
                ) : null}
              </View>
              <Text
                style={[styles.rememberText, { color: colors.textSecondary }]}
              >
                Keep me signed in
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={[styles.forgotLink, { color: colors.accent }]}>
                Forgot password?
              </Text>
            </TouchableOpacity>
          </View>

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
            onPress={handleLogin}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={[styles.buttonText, { color: colors.onPrimary }]}>
                Sign In
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            New here?{' '}
          </Text>
          <Link
            href="/(auth)/register"
            style={[styles.link, { color: colors.accent }]}
          >
            Create account
          </Link>
        </View>

        <Text style={[styles.bottomNote, { color: colors.textMuted }]}>
          MANAGE  •  SHARE  •  SETTLE  •  TOGETHER
        </Text>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  content: {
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
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 8,
    lineHeight: 21,
  },
  form: {
    width: '100%',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 8,
    marginTop: 4,
  },
  input: {
    borderWidth: 1.25,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 14,
    fontSize: 15,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 18,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  rememberText: {
    fontSize: 13,
    fontWeight: '600',
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: '700',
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
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    minHeight: 54,
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 0.4,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontWeight: '800',
    fontSize: 14,
  },
  bottomNote: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 32,
  },
});
