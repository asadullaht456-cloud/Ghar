import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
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
import { getGroupMembers } from '../lib/api';
import { resolveMediaUrl } from '../lib/media';

const ROLE_SUMMARY = [
  {
    role: 'Owner',
    summary: 'Full control including house edit, member roles, invites, and deletion.',
  },
  {
    role: 'Admin',
    summary: 'Manage house settings, background photo, invitations, expenses, and budgets.',
  },
  {
    role: 'Member',
    summary: 'Add shopping items, expenses, tasks, and record settlements.',
  },
  {
    role: 'Viewer',
    summary: 'Read-only access to group balances, lists, and activity.',
  },
] as const;

export default function HouseAdminScreen() {
  const { colors, mode } = useAppTheme();
  const { user } = useAuth();
  const { activeGroup } = useGroups();

  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);

  const isAdmin =
    activeGroup?.role === 'Owner' || activeGroup?.role === 'Admin';
  const houseBgUri = resolveMediaUrl(activeGroup?.backgroundPhotoUrl);

  useEffect(() => {
    let cancelled = false;
    if (!user || !activeGroup) return;

    setLoadingCount(true);
    void getGroupMembers(user, activeGroup.id)
      .then((list) => {
        if (!cancelled) setMemberCount(list.length);
      })
      .catch(() => {
        if (!cancelled) setMemberCount(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingCount(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeGroup]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="House Admin" />}
    >
      <View style={styles.container}>
        {/* House Overview Hero */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor:
                mode === 'dark' ? colors.surface : colors.primaryDark,
              borderColor: colors.border,
              borderWidth: mode === 'dark' ? 1 : 0,
            },
          ]}
        >
          {houseBgUri ? (
            <Image
              source={{ uri: houseBgUri }}
              style={styles.heroBgImage}
              resizeMode="cover"
            />
          ) : null}
          <View style={styles.heroContent}>
            <View style={styles.badgeRow}>
              <View style={[styles.roleBadge, { backgroundColor: colors.accent }]}>
                <Text style={styles.roleBadgeText}>{activeGroup.role}</Text>
              </View>
              <Text style={styles.metaText}>
                {activeGroup.groupType || 'Family'} •{' '}
                {activeGroup.currency || 'PKR'}
              </Text>
            </View>
            <Text style={styles.houseTitle}>{activeGroup.name}</Text>
            <Text style={styles.houseDesc}>
              {activeGroup.description || 'Manage house configuration, background photo, and member invitations.'}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.statPill}>
                <Text style={styles.statLabel}>Active Members</Text>
                {loadingCount ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.statValue}>
                    {memberCount ?? '—'}
                  </Text>
                )}
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statLabel}>Background</Text>
                <Text style={styles.statValue}>
                  {houseBgUri ? 'Custom' : 'Default'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {!isAdmin ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.restrictedRow}>
              <Ionicons
                name="lock-closed-outline"
                size={22}
                color={colors.error}
              />
              <View style={styles.restrictedText}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Admin Access Required
                </Text>
                <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
                  Your role in {activeGroup.name} is {activeGroup.role}. Only an
                  Owner or Admin can edit house details, change the background
                  photo, or generate invitation QR codes.
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              ADMIN CONTROLS
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <TouchableOpacity
                style={[styles.actionRow, { borderBottomColor: colors.border }]}
                onPress={() => router.push('/edit-house')}
              >
                <View
                  style={[
                    styles.iconBox,
                    { backgroundColor: colors.surfaceSecondary },
                  ]}
                >
                  <Ionicons
                    name="create-outline"
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.actionInfo}>
                  <Text style={[styles.actionTitle, { color: colors.text }]}>
                    Edit House & Background
                  </Text>
                  <Text
                    style={[styles.actionSub, { color: colors.textSecondary }]}
                  >
                    Update name, type, currency, description, and hero photo
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionRow, styles.lastRow]}
                onPress={() => router.push('/invitations')}
              >
                <View
                  style={[
                    styles.iconBox,
                    { backgroundColor: colors.surfaceSecondary },
                  ]}
                >
                  <Ionicons
                    name="qr-code-outline"
                    size={20}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.actionInfo}>
                  <Text style={[styles.actionTitle, { color: colors.text }]}>
                    Members & Invite QR Code
                  </Text>
                  <Text
                    style={[styles.actionSub, { color: colors.textSecondary }]}
                  >
                    Generate invite codes, share QR, review members, or revoke
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          </>
        )}

        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          ROLES & PERMISSIONS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {ROLE_SUMMARY.map((item, idx) => (
            <View
              key={item.role}
              style={[
                styles.roleRow,
                idx < ROLE_SUMMARY.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Text style={[styles.roleName, { color: colors.primary }]}>
                {item.role}
              </Text>
              <Text style={[styles.roleDesc, { color: colors.textSecondary }]}>
                {item.summary}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingBottom: 24,
  },
  heroCard: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 20,
    position: 'relative',
  },
  heroBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.24,
  },
  heroContent: {
    padding: 20,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roleBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  metaText: {
    color: '#E7D8C7',
    fontSize: 12,
    fontWeight: '600',
  },
  houseTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
  },
  houseDesc: {
    color: '#E7D8C7',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statPill: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 12,
    padding: 11,
  },
  statLabel: {
    color: '#E7D8C7',
    fontSize: 11,
    fontWeight: '600',
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
  },
  restrictedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  restrictedText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionInfo: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  actionSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  roleRow: {
    paddingVertical: 10,
  },
  roleName: {
    fontSize: 13,
    fontWeight: '800',
  },
  roleDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
});
