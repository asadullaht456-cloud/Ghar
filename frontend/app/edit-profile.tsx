import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { UserAvatar } from '../components/UserAvatar';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import {
  captureImageWithCamera,
  PickedImage,
  pickImageFromGallery,
} from '../lib/media';

const AVATAR_PRESETS = [
  { label: 'Espresso', value: 'preset:#3B241A' },
  { label: 'Mocha', value: 'preset:#6F4E37' },
  { label: 'Caramel', value: 'preset:#C68B59' },
  { label: 'Olive', value: 'preset:#6B7055' },
] as const;

export default function EditProfileScreen() {
  const { colors } = useAppTheme();
  const { user, profile, avatarUrl, saveUserProfile } = useAuth();

  const [fullName, setFullName] = useState(
    profile?.fullName ?? user?.displayName ?? ''
  );
  const [pickedImage, setPickedImage] = useState<PickedImage | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(
    avatarUrl?.startsWith('preset:') ? avatarUrl : null
  );
  const [clearPhoto, setClearPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  const previewPhotoUrl = clearPhoto
    ? null
    : pickedImage?.uri ?? selectedPreset ?? avatarUrl;

  async function handlePick(source: 'camera' | 'gallery') {
    try {
      setError('');
      const image =
        source === 'camera'
          ? await captureImageWithCamera([1, 1])
          : await pickImageFromGallery([1, 1]);

      if (image) {
        setPickedImage(image);
        setSelectedPreset(null);
        setClearPhoto(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not select image.'
      );
    }
  }

  async function handleSave() {
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }

    try {
      setBusy(true);
      setError('');

      await saveUserProfile({
        fullName: fullName.trim(),
        localImage: pickedImage,
        presetOrUrl: selectedPreset ?? undefined,
        clearPhoto,
      });

      Alert.alert('Profile updated', 'Your profile changes have been saved.');
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/more');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update profile.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Edit Profile" />}
    >
      <View style={styles.container}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.avatarSection}>
            <UserAvatar
              name={fullName || profile?.fullName || user.displayName}
              email={user.email}
              photoUrl={previewPhotoUrl}
              size={92}
            />

            <View style={styles.photoActions}>
              <TouchableOpacity
                style={[
                  styles.photoButton,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                ]}
                onPress={() => handlePick('camera')}
              >
                <Ionicons
                  name="camera-outline"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text
                  style={[styles.photoButtonText, { color: colors.onPrimary }]}
                >
                  Camera
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.photoButton,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => handlePick('gallery')}
              >
                <Ionicons
                  name="images-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text
                  style={[styles.photoButtonText, { color: colors.primary }]}
                >
                  Gallery
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.photoButton,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => {
                  setPickedImage(null);
                  setSelectedPreset(null);
                  setClearPhoto(true);
                }}
              >
                <Ionicons
                  name="trash-outline"
                  size={16}
                  color={colors.error}
                />
                <Text style={[styles.photoButtonText, { color: colors.error }]}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.presetLabel, { color: colors.textSecondary }]}>
              OR PICK MONOGRAM COLOR
            </Text>
            <View style={styles.presetRow}>
              {AVATAR_PRESETS.map((preset) => {
                const selected =
                  !pickedImage && !clearPhoto && selectedPreset === preset.value;
                return (
                  <TouchableOpacity
                    key={preset.value}
                    style={[
                      styles.presetDot,
                      {
                        backgroundColor: preset.value.slice('preset:'.length),
                        borderColor: selected ? colors.accent : colors.border,
                        borderWidth: selected ? 3 : 1.5,
                      },
                    ]}
                    onPress={() => {
                      setPickedImage(null);
                      setSelectedPreset(preset.value);
                      setClearPhoto(false);
                    }}
                    accessibilityLabel={`${preset.label} preset`}
                  />
                );
              })}
            </View>
          </View>

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            FULL NAME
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
            placeholder="Your full name"
            placeholderTextColor={colors.textMuted}
            value={fullName}
            onChangeText={(value) => {
              setFullName(value);
              if (error) setError('');
            }}
            autoCapitalize="words"
            maxLength={150}
          />

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            EMAIL ADDRESS
          </Text>
          <View
            style={[
              styles.readonlyInput,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.readonlyText, { color: colors.textSecondary }]}>
              {user.email}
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
              styles.saveButton,
              { backgroundColor: colors.primary },
              busy && styles.disabled,
            ]}
            onPress={handleSave}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={[styles.saveText, { color: colors.onPrimary }]}>
                Save Profile
              </Text>
            )}
          </TouchableOpacity>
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
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 22,
  },
  photoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
  },
  photoButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 16,
    marginBottom: 10,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 14,
  },
  presetDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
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
    fontSize: 15,
    marginBottom: 16,
  },
  readonlyInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 18,
  },
  readonlyText: {
    fontSize: 14,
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
  saveButton: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: 15,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
  },
});
