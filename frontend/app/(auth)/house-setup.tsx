import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';

import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import { useAppTheme } from '../../constants/theme';
import {
  createGroup,
  InvitePreview,
  joinGroup,
  previewInvitation,
  syncUserWithBackend,
  uploadImageToBackend,
} from '../../lib/api';
import {
  clearPendingInviteCode,
  getPendingInviteCode,
} from '../../lib/invites';
import {
  captureImageWithCamera,
  PickedImage,
  pickImageFromGallery,
} from '../../lib/media';

type SetupMode = 'create' | 'join';

const GROUP_TYPES = [
  'Family',
  'Couple',
  'Roommates',
  'Friends',
  'Students',
  'Travel',
  'Office',
  'Other',
] as const;

const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'SAR', 'AED'] as const;

export default function HouseSetupScreen() {
  const { colors } = useAppTheme();
  const { user, logout } = useAuth();
  const { groups, refreshGroups, selectGroup } = useGroups();

  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);
  const detectedTimezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );

  const [mode, setMode] = useState<SetupMode>('create');
  const [houseName, setHouseName] = useState('');
  const [groupType, setGroupType] = useState<string>('Family');
  const [currency, setCurrency] = useState<string>('PKR');
  const [description, setDescription] = useState('');
  const [housePhoto, setHousePhoto] = useState<PickedImage | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);
  const [checkingInvite, setCheckingInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void getPendingInviteCode().then((code) => {
      if (code) {
        setMode('join');
        setInviteCode(code);
        void handlePreviewCode(code);
      }
    });
  }, []);

  async function handlePreviewCode(rawCode: string) {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    try {
      setCheckingInvite(true);
      setError('');
      const info = await previewInvitation(trimmed);
      setInvitePreview(info);
    } catch (err) {
      setInvitePreview(null);
      setError(
        err instanceof Error ? err.message : 'Invitation code is invalid.'
      );
    } finally {
      setCheckingInvite(false);
    }
  }

  async function handlePickHousePhoto(source: 'camera' | 'gallery') {
    try {
      setError('');
      const image =
        source === 'camera'
          ? await captureImageWithCamera([16, 9])
          : await pickImageFromGallery([16, 9]);
      if (image) {
        setHousePhoto(image);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not select house photo.'
      );
    }
  }

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  async function handleSubmit() {
    const currentUser = user;
    if (!currentUser) {
      setError('Please sign in again.');
      return;
    }

    setError('');

    if (mode === 'create' && !houseName.trim()) {
      setError('Please enter a house or group name.');
      return;
    }

    if (mode === 'join' && !inviteCode.trim()) {
      setError('Please enter your invitation code.');
      return;
    }

    try {
      setBusy(true);

      await syncUserWithBackend(currentUser);

      let createdOrJoinedId: string;
      if (mode === 'create') {
        let backgroundPhotoUrl: string | null = null;
        if (housePhoto) {
          backgroundPhotoUrl = await uploadImageToBackend(
            currentUser,
            housePhoto.uri,
            'groups',
            housePhoto.mimeType,
            housePhoto.fileName,
            housePhoto.base64
          );
        }

        const created = await createGroup(currentUser, {
          name: houseName.trim(),
          description: description.trim(),
          groupType,
          currency,
          timeZone: detectedTimezone,
          backgroundPhotoUrl,
        });
        createdOrJoinedId = created.id;
      } else {
        const joined = await joinGroup(currentUser, inviteCode.trim());
        await clearPendingInviteCode();
        createdOrJoinedId = joined.id;
      }

      await refreshGroups();
      await selectGroup(createdOrJoinedId);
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

  const hasExistingGroups = groups.length > 0;

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={
        hasExistingGroups ? (
          <BackHeader
            title={mode === 'create' ? 'Create Group' : 'Join Group'}
            onBack={() => router.replace('/(tabs)')}
          />
        ) : (
          <View style={styles.topUtilityBar}>
            <BrandLogo variant="header" size={30} />
            <TouchableOpacity
              onPress={async () => {
                await logout();
                router.replace('/(auth)/welcome');
              }}
            >
              <Text style={[styles.signOutLink, { color: colors.accent }]}>
                Sign Out
              </Text>
            </TouchableOpacity>
          </View>
        )
      }
    >
      <View style={styles.container}>
        <Text style={[styles.heading, { color: colors.text }]}>
          Your space starts here.
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          A group keeps its own members, money, lists, and tasks. You can belong
          to multiple groups with one account.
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
              mode === 'create' && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                {
                  color:
                    mode === 'create' ? colors.primary : colors.textSecondary,
                },
              ]}
            >
              Create Group
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setMode('join');
              setError('');
            }}
            style={[
              styles.modeButton,
              mode === 'join' && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                {
                  color:
                    mode === 'join' ? colors.primary : colors.textSecondary,
                },
              ]}
            >
              Join Group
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
                Create a new group
              </Text>
              <Text
                style={[styles.cardSubtitle, { color: colors.textSecondary }]}
              >
                You&apos;ll automatically become the Owner.
              </Text>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                HOUSE BACKGROUND PHOTO (OPTIONAL)
              </Text>
              <View style={styles.photoRow}>
                <TouchableOpacity
                  style={[
                    styles.photoBtn,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handlePickHousePhoto('camera')}
                >
                  <Ionicons
                    name="camera-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={[styles.photoBtnText, { color: colors.primary }]}>
                    Camera
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.photoBtn,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handlePickHousePhoto('gallery')}
                >
                  <Ionicons
                    name="images-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={[styles.photoBtnText, { color: colors.primary }]}>
                    Gallery
                  </Text>
                </TouchableOpacity>
                {housePhoto ? (
                  <TouchableOpacity
                    style={[
                      styles.photoBtn,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => setHousePhoto(null)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={colors.error}
                    />
                    <Text style={[styles.photoBtnText, { color: colors.error }]}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {housePhoto ? (
                <Image
                  source={{ uri: housePhoto.uri }}
                  style={styles.housePhotoPreview}
                  resizeMode="cover"
                />
              ) : null}

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                GROUP / HOUSE NAME *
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
                placeholder="e.g. Gulberg House or My Family"
                placeholderTextColor={colors.textMuted}
                value={houseName}
                onChangeText={(value) => {
                  setHouseName(value);
                  if (error) setError('');
                }}
                maxLength={120}
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => descriptionRef.current?.focus()}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                GROUP TYPE
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {GROUP_TYPES.map((type) => {
                  const selected = groupType === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setGroupType(type)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? colors.primary
                            : colors.background,
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected
                              ? colors.onPrimary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {type}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DEFAULT CURRENCY
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {CURRENCIES.map((code) => {
                  const selected = currency === code;
                  return (
                    <TouchableOpacity
                      key={code}
                      onPress={() => setCurrency(code)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? colors.accent
                            : colors.background,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: selected ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {code}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                TIMEZONE
              </Text>
              <View
                style={[
                  styles.readonlyRow,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.readonlyText, { color: colors.text }]}>
                  {detectedTimezone}
                </Text>
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DESCRIPTION (OPTIONAL)
              </Text>
              <TextInput
                ref={descriptionRef}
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
            </>
          ) : (
            <>
              <Text style={[styles.cardHeading, { color: colors.text }]}>
                Join an existing group
              </Text>
              <Text
                style={[styles.cardSubtitle, { color: colors.textSecondary }]}
              >
                Ask a house owner or admin to share an invitation code with you.
              </Text>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                INVITATION CODE *
              </Text>
              <View style={styles.inviteInputRow}>
                <TextInput
                  style={[
                    styles.input,
                    styles.inviteInput,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  placeholder="GHR-XXXX-XXXX"
                  placeholderTextColor={colors.textMuted}
                  value={inviteCode}
                  onChangeText={(value) => {
                    setInviteCode(value);
                    setInvitePreview(null);
                    if (error) setError('');
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                />
                <TouchableOpacity
                  style={[
                    styles.scanInlineBtn,
                    {
                      backgroundColor: colors.surfaceSecondary,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => router.push('/scan-invite')}
                  accessibilityLabel="Scan QR code"
                >
                  <Ionicons
                    name="qr-code-outline"
                    size={20}
                    color={colors.primary}
                  />
                </TouchableOpacity>
              </View>

              {inviteCode.trim() && !invitePreview ? (
                <TouchableOpacity
                  style={styles.previewAction}
                  onPress={() => handlePreviewCode(inviteCode)}
                  disabled={checkingInvite}
                >
                  <Text style={[styles.previewActionText, { color: colors.accent }]}>
                    {checkingInvite ? 'Checking code...' : 'Preview House Details'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {invitePreview ? (
                <View
                  style={[
                    styles.previewBox,
                    { backgroundColor: colors.primaryDark },
                  ]}
                >
                  <Text style={styles.previewInvitedBy}>
                    Invited by {invitePreview.invitedByName}
                  </Text>
                  <Text style={styles.previewTitle}>{invitePreview.name}</Text>
                  <Text style={styles.previewMeta}>
                    {invitePreview.groupType} • {invitePreview.memberCount}{' '}
                    members • {invitePreview.currency}
                  </Text>
                </View>
              ) : null}

              <Text style={[styles.helper, { color: colors.textMuted }]}>
                You will join as a Member. Invitation codes expire after their
                configured window.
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
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={[styles.submitText, { color: colors.onPrimary }]}>
                {mode === 'create' ? 'Create Group' : 'Join Group'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  topUtilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  signOutLink: {
    fontSize: 13,
    fontWeight: '800',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingBottom: 20,
  },
  heading: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 20,
  },
  modeContainer: {
    flexDirection: 'row',
    padding: 5,
    borderRadius: 14,
    marginBottom: 16,
  },
  modeButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '800',
  },
  formCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  cardHeading: {
    fontSize: 19,
    fontWeight: '800',
  },
  cardSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
    marginBottom: 18,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    marginBottom: 16,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 16,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  readonlyRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  readonlyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  descriptionInput: {
    minHeight: 82,
  },
  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  photoBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  housePhotoPreview: {
    width: '100%',
    height: 110,
    borderRadius: 12,
    marginBottom: 16,
  },
  inviteInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  inviteInput: {
    flex: 1,
  },
  scanInlineBtn: {
    height: 46,
    width: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewAction: {
    marginTop: -6,
    marginBottom: 14,
  },
  previewActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  previewBox: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  previewInvitedBy: {
    color: '#E7D8C7',
    fontSize: 11,
    fontWeight: '600',
  },
  previewTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  previewMeta: {
    color: '#E7D8C7',
    fontSize: 11,
    marginTop: 4,
  },
  helper: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: -6,
    marginBottom: 16,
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
  submitButton: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.65,
  },
});
