import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import { updateGroup, uploadImageToBackend } from '../lib/api';
import {
  captureImageWithCamera,
  PickedImage,
  pickImageFromGallery,
  resolveMediaUrl,
} from '../lib/media';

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

export default function EditHouseScreen() {
  const { colors, mode } = useAppTheme();
  const { user } = useAuth();
  const { activeGroup, refreshGroups } = useGroups();

  const [name, setName] = useState(activeGroup?.name ?? '');
  const [description, setDescription] = useState(
    activeGroup?.description ?? ''
  );
  const [groupType, setGroupType] = useState(
    activeGroup?.groupType || 'Family'
  );
  const [currency, setCurrency] = useState(activeGroup?.currency || 'PKR');
  const [pickedBg, setPickedBg] = useState<PickedImage | null>(null);
  const [clearBg, setClearBg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  const currentGroup = activeGroup;
  const canEdit =
    currentGroup.role === 'Owner' || currentGroup.role === 'Admin';
  const previewBgUri = clearBg
    ? null
    : pickedBg?.uri ?? resolveMediaUrl(currentGroup.backgroundPhotoUrl);

  async function handlePickBg(source: 'camera' | 'gallery') {
    try {
      setError('');
      const image =
        source === 'camera'
          ? await captureImageWithCamera([16, 9])
          : await pickImageFromGallery([16, 9]);

      if (image) {
        setPickedBg(image);
        setClearBg(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not select house photo.'
      );
    }
  }

  async function handleSave() {
    if (!canEdit) {
      setError('Only an Owner or Admin can edit house settings.');
      return;
    }

    if (!name.trim()) {
      setError('House name is required.');
      return;
    }

    if (!user) return;

    try {
      setBusy(true);
      setError('');

      let backgroundPhotoUrl: string | null | undefined =
        currentGroup.backgroundPhotoUrl ?? null;

      if (pickedBg) {
        backgroundPhotoUrl = await uploadImageToBackend(
          user,
          pickedBg.uri,
          'groups',
          pickedBg.mimeType,
          pickedBg.fileName,
          pickedBg.base64
        );
      }

      await updateGroup(user, currentGroup.id, {
        name: name.trim(),
        description: description.trim(),
        groupType,
        currency,
        timeZone:
          currentGroup.timeZone ||
          Intl.DateTimeFormat().resolvedOptions().timeZone ||
          'UTC',
        backgroundPhotoUrl: clearBg ? null : backgroundPhotoUrl,
        clearBackgroundPhoto: clearBg,
      });

      await refreshGroups();
      Alert.alert('House updated', 'Your house details have been saved.');
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update house details.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Edit House" />}
    >
      <View style={styles.container}>
        {/* Live Preview of Dashboard Background Hero */}
        <View
          style={[
            styles.previewCard,
            {
              backgroundColor:
                mode === 'dark' ? colors.surface : colors.primaryDark,
              borderColor: colors.border,
            },
          ]}
        >
          {previewBgUri ? (
            <Image
              source={{ uri: previewBgUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
          ) : null}
          <View style={styles.previewOverlay}>
            <Text style={styles.previewEyebrow}>DASHBOARD HERO PREVIEW</Text>
            <Text style={styles.previewTitle}>
              {name.trim() || currentGroup.name}
            </Text>
            <Text style={styles.previewMeta}>
              {groupType} • {currency}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            HOUSE BACKGROUND PHOTO
          </Text>
          <View style={styles.photoRow}>
            <TouchableOpacity
              style={[
                styles.photoButton,
                { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => handlePickBg('camera')}
              disabled={!canEdit}
            >
              <Ionicons
                name="camera-outline"
                size={16}
                color={colors.onPrimary}
              />
              <Text
                style={[styles.photoButtonText, { color: colors.onPrimary }]}
              >
                Take Photo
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
              onPress={() => handlePickBg('gallery')}
              disabled={!canEdit}
            >
              <Ionicons
                name="images-outline"
                size={16}
                color={colors.primary}
              />
              <Text style={[styles.photoButtonText, { color: colors.primary }]}>
                Gallery
              </Text>
            </TouchableOpacity>

            {previewBgUri ? (
              <TouchableOpacity
                style={[
                  styles.photoButton,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => {
                  setPickedBg(null);
                  setClearBg(true);
                }}
                disabled={!canEdit}
              >
                <Ionicons name="trash-outline" size={16} color={colors.error} />
                <Text style={[styles.photoButtonText, { color: colors.error }]}>
                  Remove
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={[styles.label, { color: colors.textSecondary }]}>
            HOUSE NAME *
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
            value={name}
            onChangeText={(value) => {
              setName(value);
              if (error) setError('');
            }}
            editable={canEdit}
            maxLength={120}
            placeholder="House name"
            placeholderTextColor={colors.textMuted}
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
                  disabled={!canEdit}
                  onPress={() => setGroupType(type)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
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
            CURRENCY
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
                  disabled={!canEdit}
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
            DESCRIPTION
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
            value={description}
            onChangeText={setDescription}
            editable={canEdit}
            maxLength={1000}
            multiline
            textAlignVertical="top"
            placeholder="Describe your house or group..."
            placeholderTextColor={colors.textMuted}
          />

          {!canEdit ? (
            <Text style={[styles.permissionNote, { color: colors.textMuted }]}>
              Only the house Owner or Admin can modify house settings.
            </Text>
          ) : null}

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

          {canEdit ? (
            <TouchableOpacity
              style={[
                styles.saveButton,
                { backgroundColor: colors.primary },
                busy && styles.disabled,
              ]}
              onPress={handleSave}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[styles.saveText, { color: colors.onPrimary }]}>
                  Save House Changes
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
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
    paddingBottom: 20,
  },
  previewCard: {
    borderRadius: 20,
    borderWidth: 1,
    minHeight: 118,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  previewImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.24,
  },
  previewOverlay: {
    padding: 18,
  },
  previewEyebrow: {
    color: '#E7D8C7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  previewTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  previewMeta: {
    color: '#E7D8C7',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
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
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    marginBottom: 16,
  },
  descriptionInput: {
    minHeight: 84,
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
  permissionNote: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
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
