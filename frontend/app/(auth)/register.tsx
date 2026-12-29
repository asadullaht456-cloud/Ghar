import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Link, router, useLocalSearchParams } from 'expo-router';
import {
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { PasswordInput } from '../../components/PasswordInput';
import { useAppTheme } from '../../constants/theme';
import { useGroups } from '../../contexts/GroupContext';
import { joinGroup, syncUserWithBackend } from '../../lib/api';
import { getFriendlyAuthError } from '../../lib/authErrors';
import { auth } from '../../lib/firebase';
import {
  clearPendingInviteCode,
  getPendingInviteCode,
} from '../../lib/invites';

export default function RegisterScreen() {
  const { colors } = useAppTheme();
  const { refreshGroups, selectGroup } = useGroups();
  const params = useLocalSearchParams<{ inviteCode?: string }>();

  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [focusedField, setFocusedField] = useState<'name' | 'email' | null>(null);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [pendingInvite, setPendingInvite] = useState<string | null>(
    typeof params.inviteCode === 'string' && params.inviteCode.trim()
      ? params.inviteCode.trim()
      : null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (pendingInvite) return;
    void getPendingInviteCode().then((stored) => {
      if (stored) setPendingInvite(stored);
    });
  }, [pendingInvite]);

  const matchState =
    confirmPassword.length === 0
      ? null
      : password === confirmPassword
        ? 'match'
        : 'mismatch';

  async function handleRegister() {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!acceptedTerms) {
      setError(
        'Please accept the Terms of Service and Privacy Policy to continue.'
      );
      return;
    }

    try {
      setBusy(true);
      setError('');

      const credential = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );

      await updateProfile(credential.user, {
        displayName: trimmedName,
      });

      await credential.user.getIdToken(true);

      if (pendingInvite) {
        try {
          await syncUserWithBackend(credential.user);
          const joined = await joinGroup(credential.user, pendingInvite);
          await clearPendingInviteCode();
          await refreshGroups();
          await selectGroup(joined.id);
          router.replace('/(tabs)');
          return;
        } catch {
          // Keep the invite code so the user can review/retry on house-setup.
        }
      }

      router.replace('/(auth)/house-setup');
    } catch (err) {
      setError(getFriendlyAuthError(err, 'register'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardScreen
      header={<BackHeader title="Sign Up" />}
      centerWhenIdle={false}
    >
      <View style={styles.content}>
        <View style={styles.brand}>
          <BrandLogo variant="header" size={40} />
        </View>

        <View style={styles.headingContainer}>
          <Text style={[styles.heading, { color: colors.text }]}>
            Create your account.
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            A better way to manage things together starts here.
          </Text>
        </View>

        {pendingInvite ? (
          <View
            style={[
              styles.inviteBanner,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.accent,
              },
            ]}
          >
            <Ionicons name="qr-code-outline" size={18} color={colors.accent} />
            <Text style={[styles.inviteBannerText, { color: colors.text }]}>
              Joining house automatically with invite{' '}
              <Text style={{ fontWeight: '800' }}>{pendingInvite}</Text>
            </Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            FULL NAME
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor:
                  focusedField === 'name' ? colors.accent : colors.border,
                color: colors.text,
              },
            ]}
            placeholder="Enter your full name"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
            maxLength={120}
            returnKeyType="next"
            blurOnSubmit={false}
            onFocus={() => setFocusedField('name')}
            onBlur={() => setFocusedField(null)}
            onSubmitEditing={() => emailRef.current?.focus()}
            value={name}
            onChangeText={(value) => {
              setName(value);
              if (error) setError('');
            }}
          />

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            EMAIL ADDRESS
          </Text>
          <TextInput
            ref={emailRef}
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor:
                  focusedField === 'email' ? colors.accent : colors.border,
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
            onFocus={() => setFocusedField('email')}
            onBlur={() => setFocusedField(null)}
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
            placeholder="At least 6 characters"
            showStrength
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => confirmRef.current?.focus()}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (error) setError('');
            }}
          />

          <PasswordInput
            ref={confirmRef}
            label="CONFIRM PASSWORD"
            placeholder="Re-enter your password"
            matchState={matchState}
            returnKeyType="done"
            onSubmitEditing={handleRegister}
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              if (error) setError('');
            }}
          />

          <View style={styles.termsRow}>
            <TouchableOpacity
              onPress={() => {
                setAcceptedTerms((prev) => !prev);
                if (error) setError('');
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
              style={[
                styles.checkbox,
                {
                  borderColor: acceptedTerms ? colors.primary : colors.border,
                  backgroundColor: acceptedTerms
                    ? colors.primary
                    : colors.surface,
                },
              ]}
            >
              {acceptedTerms ? (
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={colors.onPrimary}
                />
              ) : null}
            </TouchableOpacity>

            <Text style={[styles.termsText, { color: colors.textSecondary }]}>
              I accept the{' '}
              <Text
                style={{ color: colors.accent, fontWeight: '700' }}
                onPress={() => setLegalDoc('terms')}
              >
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                style={{ color: colors.accent, fontWeight: '700' }}
                onPress={() => setLegalDoc('privacy')}
              >
                Privacy Policy
              </Text>
              .
            </Text>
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
            onPress={handleRegister}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={[styles.buttonText, { color: colors.onPrimary }]}>
                Create Account
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Already have an account?{' '}
          </Text>
          <Link
            href="/(auth)/login"
            style={[styles.link, { color: colors.accent }]}
          >
            Sign In
          </Link>
        </View>

        <Text style={[styles.bottomNote, { color: colors.textMuted }]}>
          MANAGE  •  SHARE  •  SETTLE  •  TOGETHER
        </Text>
      </View>

      <Modal
        visible={legalDoc !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setLegalDoc(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </Text>
            <ScrollView style={styles.modalScroll}>
              <Text style={[styles.modalBody, { color: colors.textSecondary }]}>
                {legalDoc === 'terms'
                  ? 'GHAR provides shared household and group management tools including shopping lists, expense tracking, settlements, budgets, tasks, and inventory. You are responsible for the accuracy of group records you submit and for respecting your household permissions.'
                  : 'GHAR stores only the account and group information needed to deliver shared household features. Each group is isolated from every other group, authentication tokens are verified by the backend, and private receipts or member data are accessible only to authorized members.'}
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={() => setLegalDoc(null)}
            >
              <Text style={[styles.modalButtonText, { color: colors.onPrimary }]}>
                Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingBottom: 16,
  },
  brand: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headingContainer: {
    marginBottom: 18,
  },
  inviteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  inviteBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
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
    marginBottom: 12,
    fontSize: 15,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 2,
    marginBottom: 16,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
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
    marginTop: 22,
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
    marginTop: 24,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    maxHeight: '75%',
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 12,
  },
  modalScroll: {
    marginBottom: 16,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 22,
  },
  modalButton: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
