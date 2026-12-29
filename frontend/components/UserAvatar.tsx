import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../constants/theme';
import { resolveMediaUrl } from '../lib/media';

interface UserAvatarProps {
  name?: string | null;
  email?: string | null;
  photoUrl?: string | null;
  size?: number;
  showEditBadge?: boolean;
}

/**
 * Displays a user's profile picture when set (including backend `/uploads/...` paths),
 * or a branded monogram avatar with optional edit badge.
 */
export function UserAvatar({
  name,
  email,
  photoUrl,
  size = 40,
  showEditBadge = false,
}: UserAvatarProps) {
  const { colors } = useAppTheme();

  const labelSource = (name || email || 'G').trim();
  const parts = labelSource.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : labelSource.slice(0, 2).toUpperCase();

  const isPresetColor = photoUrl?.startsWith('preset:');
  const presetBg = isPresetColor
    ? photoUrl?.slice('preset:'.length) || colors.primary
    : colors.primary;
  const resolvedImageUri = !isPresetColor ? resolveMediaUrl(photoUrl) : null;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {resolvedImageUri ? (
        <Image
          source={{ uri: resolvedImageUri }}
          style={[
            styles.image,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: colors.border,
            },
          ]}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: presetBg,
              borderColor: colors.accent,
            },
          ]}
        >
          <Text
            style={[
              styles.initials,
              {
                color: isPresetColor ? '#FFFFFF' : colors.onPrimary,
                fontSize: Math.max(12, Math.round(size * 0.36)),
              },
            ]}
          >
            {initials}
          </Text>
        </View>
      )}

      {showEditBadge ? (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: colors.accent,
              borderColor: colors.surface,
            },
          ]}
        >
          <Ionicons name="camera" size={11} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    borderWidth: 1.5,
  },
  fallback: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  badge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
