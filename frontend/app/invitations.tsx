import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { QrCodeMatrix } from '../components/QrCodeMatrix';
import { UserAvatar } from '../components/UserAvatar';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import {
  createGroupInvitation,
  CreateInvitationResponse,
  getGroupInvitations,
  getGroupMembers,
  GroupInvitationRecord,
  GroupMember,
  revokeGroupInvitation,
} from '../lib/api';

const EXPIRY_DAYS = [1, 3, 7, 14, 30] as const;

export default function InvitationsScreen() {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const { activeGroup } = useGroups();

  const [inviteEmail, setInviteEmail] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<number>(7);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<CreateInvitationResponse | null>(
    null
  );
  const [invitations, setInvitations] = useState<GroupInvitationRecord[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canManage =
    activeGroup?.role === 'Owner' || activeGroup?.role === 'Admin';

  const loadData = useCallback(async () => {
    if (!user || !activeGroup) return;

    try {
      setLoading(true);
      setError('');
      const memberList = await getGroupMembers(user, activeGroup.id);
      setMembers(memberList);

      if (canManage) {
        const list = await getGroupInvitations(user, activeGroup.id);
        setInvitations(list);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load invitations.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, activeGroup, canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  async function handleGenerate() {
    if (!user || !activeGroup) return;

    try {
      setGenerating(true);
      setError('');

      const result = await createGroupInvitation(user, activeGroup.id, {
        email: inviteEmail.trim() || undefined,
        expiresInDays,
      });

      setGenerated(result);
      setInviteEmail('');
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate invitation code.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleShare(item: CreateInvitationResponse) {
    await Share.share({
      message: `Join "${item.groupName}" on GHAR!\nInvite Code: ${item.inviteCode}\nScan the house QR or enter this code in GHAR:\n${item.inviteLink}`,
    });
  }

  async function handleRevoke(invitationId: string) {
    if (!user || !activeGroup) return;
    Alert.alert(
      'Revoke Invitation',
      'Members will no longer be able to join with this code. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokeGroupInvitation(user, activeGroup.id, invitationId);
              await loadData();
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'Unable to revoke invitation.'
              );
            }
          },
        },
      ]
    );
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Members & Invites" />}
    >
      <View style={styles.container}>
        <Text style={[styles.houseHeading, { color: colors.text }]}>
          {activeGroup.name}
        </Text>
        <Text style={[styles.houseSub, { color: colors.textSecondary }]}>
          {members.length} active member{members.length === 1 ? '' : 's'} • Your
          role: {activeGroup.role}
        </Text>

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

        {canManage ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Generate House Invite & QR Code
            </Text>
            <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
              Anyone who scans this QR code or enters the code can preview the
              house, sign up (if new), and join as a Member.
            </Text>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              RESTRICT TO EMAIL (OPTIONAL)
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
              placeholder="Leave blank for an open QR / code"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={inviteEmail}
              onChangeText={setInviteEmail}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              EXPIRES IN
            </Text>
            <View style={styles.expiryRow}>
              {EXPIRY_DAYS.map((day) => {
                const selected = expiresInDays === day;
                return (
                  <TouchableOpacity
                    key={day}
                    onPress={() => setExpiresInDays(day)}
                    style={[
                      styles.expiryChip,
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
                        styles.expiryText,
                        {
                          color: selected
                            ? colors.onPrimary
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {day}d
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[
                styles.generateBtn,
                { backgroundColor: colors.primary },
                generating && styles.disabled,
              ]}
              onPress={handleGenerate}
              disabled={generating}
            >
              {generating ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons
                    name="qr-code-outline"
                    size={18}
                    color={colors.onPrimary}
                  />
                  <Text
                    style={[styles.generateText, { color: colors.onPrimary }]}
                  >
                    Generate Invite & QR
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {generated ? (
              <View
                style={[
                  styles.qrPanel,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.accent,
                  },
                ]}
              >
                <QrCodeMatrix value={generated.inviteLink} size={184} />
                <Text style={[styles.codeEyebrow, { color: colors.textMuted }]}>
                  INVITATION CODE
                </Text>
                <Text style={[styles.inviteCode, { color: colors.primary }]}>
                  {generated.inviteCode}
                </Text>
                <Text
                  style={[styles.expiryMeta, { color: colors.textSecondary }]}
                >
                  Valid until{' '}
                  {new Date(generated.expiresAt).toLocaleDateString()}
                  {generated.email ? ` • For ${generated.email}` : ''}
                </Text>

                <TouchableOpacity
                  style={[styles.shareBtn, { backgroundColor: colors.accent }]}
                  onPress={() => handleShare(generated)}
                >
                  <Ionicons name="share-social-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.shareText}>Share Invite Code / Link</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
              Only an Owner or Admin can generate new invitation codes for{' '}
              {activeGroup.name}.
            </Text>
          </View>
        )}

        {/* Active Members */}
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          HOUSE MEMBERS ({members.length})
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {loading ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            members.map((member) => (
              <View
                key={member.id}
                style={[styles.memberRow, { borderBottomColor: colors.border }]}
              >
                <UserAvatar
                  name={member.fullName}
                  email={member.email}
                  photoUrl={member.profilePhotoUrl}
                  size={40}
                />
                <View style={styles.memberInfo}>
                  <Text style={[styles.memberName, { color: colors.text }]}>
                    {member.fullName}
                  </Text>
                  <Text
                    style={[styles.memberMeta, { color: colors.textSecondary }]}
                  >
                    {member.role} • {member.email}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Invitation History */}
        {canManage && invitations.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              INVITATION HISTORY ({invitations.length})
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {invitations.map((inv) => (
                <View
                  key={inv.id}
                  style={[styles.invRow, { borderBottomColor: colors.border }]}
                >
                  <View style={styles.invInfo}>
                    <Text style={[styles.invTitle, { color: colors.text }]}>
                      {inv.email || 'Open QR / Invite Code'}
                    </Text>
                    <Text
                      style={[
                        styles.invMeta,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {inv.status} • By {inv.invitedByName} • Expires{' '}
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </Text>
                  </View>
                  {inv.status === 'Pending' ? (
                    <TouchableOpacity
                      style={[
                        styles.revokeBtn,
                        { borderColor: colors.error },
                      ]}
                      onPress={() => handleRevoke(inv.id)}
                    >
                      <Text style={[styles.revokeText, { color: colors.error }]}>
                        Revoke
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        ) : null}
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
  houseHeading: {
    fontSize: 22,
    fontWeight: '800',
  },
  houseSub: {
    fontSize: 13,
    marginTop: 4,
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
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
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
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 16,
  },
  expiryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  expiryChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  expiryText: {
    fontSize: 12,
    fontWeight: '800',
  },
  generateBtn: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generateText: {
    fontSize: 14,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
  },
  qrPanel: {
    marginTop: 18,
    borderRadius: 16,
    borderWidth: 1.25,
    padding: 18,
    alignItems: 'center',
  },
  codeEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 14,
  },
  inviteCode: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  expiryMeta: {
    fontSize: 12,
    marginTop: 6,
    marginBottom: 14,
    textAlign: 'center',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  invRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  invInfo: {
    flex: 1,
  },
  invTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  invMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  revokeBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  revokeText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
