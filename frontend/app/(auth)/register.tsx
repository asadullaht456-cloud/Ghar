
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Link, router } from 'expo-router';
import {
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAppTheme } from '../../constants/theme';

export default function RegisterScreen() {
  const theme = useAppTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const styles = createStyles(theme);

  async function handleRegister() {
    if (!name.trim() || !email.trim() || !password) {
      Alert.alert('Missing details', 'Complete all fields.');
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        'Password too short',
        'Use at least 6 characters.'
      );
      return;
    }

    try {
      setBusy(true);

      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      await updateProfile(credential.user, {
        displayName: name.trim(),
      });

      await credential.user.getIdToken(true);

      // New users must create or join a house before accessing the dashboard.
      router.replace('/(auth)/house-setup');
    } catch (error: unknown) {
      Alert.alert(
        'Registration failed',
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar
        style={theme.mode === 'dark' ? 'light' : 'dark'}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.decoration} />

        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.logoMark}>
              <Text style={styles.logoLetter}>G</Text>
            </View>

            <Text style={styles.logo}>GHAR</Text>

            <Text style={styles.tagline}>
              MANAGE  •  SHARE  •  SETTLE  •  TOGETHER
            </Text>
          </View>

          <View style={styles.headingContainer}>
            <Text style={styles.heading}>
              Create your account.
            </Text>

            <Text style={styles.subtitle}>
              A better way to manage things together starts here.
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>FULL NAME</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your full name"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.label}>EMAIL ADDRESS</Text>

            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>PASSWORD</Text>

            <TextInput
              style={styles.input}
              placeholder="At least 6 characters"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              value={password}
              onChangeText={setPassword}
            />

            <TouchableOpacity
              style={[
                styles.button,
                busy && styles.buttonDisabled,
              ]}
              onPress={handleRegister}
              disabled={busy}
              activeOpacity={0.85}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>
                  Create Account
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Already have an account?{' '}
            </Text>

            <Link href="/(auth)/login" style={styles.link}>
              Sign In
            </Link>
          </View>

          <Text style={styles.bottomNote}>
            MADE FOR BETTER LIVING TOGETHER
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(theme: ReturnType<typeof useAppTheme>) {
  const { colors } = theme;

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: 28,
      paddingVertical: 40,
      overflow: 'hidden',
    },
    decoration: {
      position: 'absolute',
      top: -120,
      right: -100,
      width: 280,
      height: 280,
      borderRadius: 140,
      backgroundColor: colors.surfaceSecondary,
      opacity: 0.8,
    },
    content: {
      width: '100%',
      maxWidth: 460,
      alignSelf: 'center',
    },
    brand: {
      alignItems: 'center',
      marginBottom: 38,
    },
    logoMark: {
      width: 54,
      height: 54,
      borderRadius: 18,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 10,
    },
    logoLetter: {
      fontSize: 32,
      fontWeight: '900',
      color: '#FFFFFF',
    },
    logo: {
      fontSize: 30,
      fontWeight: '900',
      color: colors.text,
      letterSpacing: 6,
    },
    tagline: {
      color: colors.textSecondary,
      fontSize: 9,
      letterSpacing: 1.5,
      marginTop: 8,
      fontWeight: '600',
    },
    headingContainer: {
      marginBottom: 25,
    },
    heading: {
      fontSize: 29,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: -0.8,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 14,
      marginTop: 9,
      lineHeight: 21,
    },
    form: {
      width: '100%',
    },
    label: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 1.2,
      marginBottom: 9,
      marginTop: 5,
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 17,
      paddingVertical: 16,
      marginBottom: 14,
      color: colors.text,
      fontSize: 15,
    },
    button: {
      backgroundColor: colors.primary,
      padding: 18,
      borderRadius: 14,
      alignItems: 'center',
      marginTop: 10,
      minHeight: 57,
      justifyContent: 'center',
    },
    buttonDisabled: {
      opacity: 0.65,
    },
    buttonText: {
      color: '#FFFFFF',
      fontWeight: '800',
      fontSize: 16,
      letterSpacing: 0.5,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 27,
    },
    footerText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    link: {
      color: colors.accent,
      fontWeight: '800',
      fontSize: 14,
    },
    bottomNote: {
      color: colors.textMuted,
      fontSize: 9,
      fontWeight: '700',
      letterSpacing: 1.5,
      textAlign: 'center',
      marginTop: 38,
    },
  });
}
