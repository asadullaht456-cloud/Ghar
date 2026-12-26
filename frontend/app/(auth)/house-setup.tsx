
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';

import { useAuth } from '../../contexts/AuthContext';
import { useAppTheme } from '../../constants/theme';
import {
  createGroup,
  joinGroup,
  syncUserWithBackend,
} from '../../lib/api';

type SetupMode = 'create' | 'join';

export default function HouseSetupScreen() {
  const theme = useAppTheme();
  const colors = theme.colors;
  const { user } = useAuth();

  const [mode, setMode] = useState<SetupMode>('create');
  const [houseName, setHouseName] = useState('');
  const [description, setDescription] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  async function handleSubmit() {
    setError('');

    if (mode === 'create' && !houseName.trim()) {
      setError('Please enter a house name.');
      return;
    }

    if (mode === 'join' && !inviteCode.trim()) {
      setError('Please enter your invitation code.');
      return;
    }

async function handleSubmit() {
  const currentUser = user;

  if (!currentUser) {
    setError('Please sign in again.');
    return;
  }

  setError('');

  if (mode === 'create' && !houseName.trim()) {
    setError('Please enter a house name.');
    return;
  }

  if (mode === 'join' && !inviteCode.trim()) {
    setError('Please enter your invitation code.');
    return;
  }

  try {
    setBusy(true);

    await syncUserWithBackend(currentUser);

    if (mode === 'create') {
      await createGroup(
        currentUser,
        houseName.trim(),
        description.trim()
      );
    } else {
      await joinGroup(currentUser, inviteCode.trim());
    }

    router.replace('/(tabs)');
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Something went wrong. Please try again.'
    );
  } finally {
    setBusy(false);
  }
}

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <View
            style={[styles.logoMark, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.logoLetter}>G</Text>
          </View>

          <Text style={[styles.logo, { color: colors.text }]}>GHAR</Text>

          <Text style={[styles.tagline, { color: colors.textSecondary }]}>
            MANAGE  •  SHARE  •  SETTLE  •  TOGETHER
          </Text>
        </View>

        <Text style={[styles.heading, { color: colors.text }]}>
          Your space starts here.
        </Text>

        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Create a new house or join one using an invitation code.
          You can manage multiple houses with the same account.
        </Text>

        <View
          style={[
            styles.modeContainer,
            { backgroundColor: colors.surfaceSecondary },
          ]}
        >
          <TouchableOpacity
            onPress={() => {
              setMode('create');
              setError('');
            }}
            style={[
              styles.modeButton,
              mode === 'create' && {
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                {
                  color:
                    mode === 'create'
                      ? colors.primary
                      : colors.textSecondary,
                },
              ]}
            >
              Create House
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setMode('join');
              setError('');
            }}
            style={[
              styles.modeButton,
              mode === 'join' && {
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                {
                  color:
                    mode === 'join'
                      ? colors.primary
                      : colors.textSecondary,
                },
              ]}
            >
              Join House
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.formCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          {mode === 'create' ? (
            <>
              <Text style={[styles.cardHeading, { color: colors.text }]}>
                Create your house
              </Text>

              <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
                Give your shared space a name.
              </Text>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                HOUSE NAME
              </Text>

              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="e.g. My Family Home"
                placeholderTextColor={colors.textMuted}
                value={houseName}
                onChangeText={setHouseName}
                maxLength={120}
                autoCapitalize="words"
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DESCRIPTION (OPTIONAL)
              </Text>

              <TextInput
                style={[
                  styles.input,
                  styles.descriptionInput,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="A little about your house..."
                placeholderTextColor={colors.textMuted}
                value={description}
                onChangeText={setDescription}
                maxLength={1000}
                multiline
                textAlignVertical="top"
              />

              <Text style={[styles.helper, { color: colors.textMuted }]}>
                You'll automatically become the Owner of this house.
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.cardHeading, { color: colors.text }]}>
                Join a house
              </Text>

              <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
                Ask a house member to share an invitation code with you.
              </Text>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                INVITATION CODE
              </Text>

              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="Enter your invitation code"
                placeholderTextColor={colors.textMuted}
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="characters"
                autoCorrect={false}
              />

              <Text style={[styles.helper, { color: colors.textMuted }]}>
                Invitation codes can expire. Make sure yours is still valid.
              </Text>
            </>
          )}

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
              styles.submitButton,
              { backgroundColor: colors.primary },
              busy && styles.disabledButton,
            ]}
            onPress={handleSubmit}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>
                {mode === 'create' ? 'Create House' : 'Join House'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={[styles.footer, { color: colors.textMuted }]}>
          You can add more houses and switch between them later.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 36,
  },
  brand: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoMark: {
    width: 54,
    height: 54,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 9,
  },
  logoLetter: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
  },
  logo: {
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: 6,
  },
  tagline: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1.2,
    marginTop: 8,
  },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
    marginBottom: 25,
  },
  modeContainer: {
    flexDirection: 'row',
    padding: 5,
    borderRadius: 14,
    marginBottom: 18,
  },
  modeButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 10,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  formCard: {
    borderWidth: 1,
    borderRadius: 19,
    padding: 20,
  },
  cardHeading: {
    fontSize: 20,
    fontWeight: '800',
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 22,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 9,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 15,
    fontSize: 14,
    marginBottom: 19,
  },
  descriptionInput: {
    minHeight: 90,
  },
  helper: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: -7,
    marginBottom: 18,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 15,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  submitButton: {
    minHeight: 54,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.65,
  },
  footer: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 24,
  },
});
}
