import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import { useNotifications } from '../contexts/NotificationContext';
import { AppNotification, sendGroupAnnouncement } from '../lib/api';
import { formatRelativeTime } from '../lib/format';

type NotificationFilter = 'All' | 'Unread' | 'Shopping' | 'Groups';

function getIconForType(type: string): keyof typeof Ionicons.glyphMap {
  if (type.includes('Shopping') || type.includes('Checkout')) {
    return 'cart-outline';
  }
  if (type.includes('Invite') || type.includes('Member')) {
    return 'people-outline';
  }
  if (type.includes('Expense') || type.includes('Debt') || type.includes('Settlement')) {
    return 'wallet-outline';
  }
  if (type.includes('Budget')) {
    return 'pie-chart-outline';
  }
  if (type.includes('Task')) {
    return 'checkbox-outline';
  }
  if (type.includes('Announcement')) {
    return 'megaphone-outline';
  }
  return 'notifications-outline';
}

export default function NotificationsScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { activeGroup } = useGroups();
  const {
    notifications,
    unreadCount,
    loading,
    realtimeStatus,
    refreshNotifications,
    markRead,
    markUnread,
    markAllRead,
    removeNotification,
    clearAll,
    navigateForNotification,
  } = useNotifications();

  const [filter, setFilter] = useState<NotificationFilter>('All');
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceMsg, setAnnounceMsg] = useState('');
  const [sendingAnnounce, setSendingAnnounce] = useState(false);

  const isAdmin =
    activeGroup?.role === 'Owner' || activeGroup?.role === 'Admin';

  useFocusEffect(
    useCallback(() => {
      void refreshNotifications();
    }, [refreshNotifications])
  );

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'Unread') return !n.isRead;
      if (filter === 'Shopping') {
        return n.type.includes('Shopping') || n.type.includes('Checkout');
      }
      if (filter === 'Groups') {
        return (
          n.type.includes('Invite') ||
          n.type.includes('Member') ||
          n.type.includes('Announcement')
        );
      }
      return true;
    });
  }, [notifications, filter]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  function confirmClearAll() {
    Alert.alert(
      'Clear Notifications',
      'Remove all notifications from your history?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => void clearAll(),
        },
      ]
    );
  }

  async function handleSendAnnouncement() {
    if (!user || !activeGroup) return;
    if (!announceMsg.trim()) {
      Alert.alert('Message required', 'Enter your announcement message.');
      return;
    }

    try {
      setSendingAnnounce(true);
      await sendGroupAnnouncement(user, activeGroup.id, {
        title: announceTitle.trim() || undefined,
        message: announceMsg.trim(),
      });
      setAnnounceOpen(false);
      setAnnounceTitle('');
      setAnnounceMsg('');
      Alert.alert('Sent', `Announcement sent to ${activeGroup.name}.`);
    } catch (err) {
      Alert.alert(
        'Failed',
        err instanceof Error ? err.message : 'Could not send announcement.'
      );
    } finally {
      setSendingAnnounce(false);
    }
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={
        <BackHeader
          title="Notifications"
          rightElement={
            <TouchableOpacity
              onPress={() => router.push('/notification-settings')}
              style={[
                styles.settingsBtn,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                },
              ]}
              accessibilityLabel="Notification preferences"
            >
              <Ionicons
                name="settings-outline"
                size={18}
                color={colors.primary}
              />
            </TouchableOpacity>
          }
        />
      }
    >
      <View style={styles.container}>
        {/* Connection Status & Bulk Actions */}
        <View
          style={[
            styles.statusBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.liveWrap}>
            <View
              style={[
                styles.liveDot,
                {
                  backgroundColor:
                    realtimeStatus === 'connected'
                      ? colors.success
                      : realtimeStatus === 'connecting'
                        ? colors.accent
                        : colors.error,
                },
              ]}
            />
            <Text style={[styles.liveText, { color: colors.textSecondary }]}>
              {realtimeStatus === 'connected'
                ? 'Live SignalR active'
                : realtimeStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Syncing on refresh'}{' '}
              • {unreadCount} unread
            </Text>
          </View>

          <View style={styles.bulkActions}>
            {unreadCount > 0 ? (
              <TouchableOpacity onPress={() => void markAllRead()}>
                <Text style={[styles.linkText, { color: colors.accent }]}>
                  Mark all read
                </Text>
              </TouchableOpacity>
            ) : null}
            {notifications.length > 0 ? (
              <TouchableOpacity onPress={confirmClearAll}>
                <Text style={[styles.linkText, { color: colors.error }]}>
                  Clear
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {isAdmin && activeGroup ? (
          <TouchableOpacity
            style={[
              styles.announceBtn,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
            onPress={() => setAnnounceOpen(true)}
          >
            <Ionicons
              name="megaphone-outline"
              size={17}
              color={colors.primary}
            />
            <Text style={[styles.announceText, { color: colors.primary }]}>
              Send Announcement to {activeGroup.name}
            </Text>
          </TouchableOpacity>
        ) : null}

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(['All', 'Unread', 'Shopping', 'Groups'] as NotificationFilter[]).map(
            (tab) => {
              const selected = filter === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  onPress={() => setFilter(tab)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.surfaceSecondary,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color: selected
                          ? colors.onPrimary
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {tab}
                  </Text>
                </TouchableOpacity>
              );
            }
          )}
        </ScrollView>

        {loading && notifications.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : filtered.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons
              name="notifications-off-outline"
              size={32}
              color={colors.accent}
            />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              You&apos;re all caught up
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Invitations, shopping list updates, item purchases, and checkout
              notifications will show up here in real time.
            </Text>
          </View>
        ) : (
          filtered.map((item: AppNotification) => (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.85}
              onPress={() => void navigateForNotification(item)}
              style={[
                styles.notifCard,
                {
                  backgroundColor: item.isRead
                    ? colors.surface
                    : colors.surfaceSecondary,
                  borderColor: item.isRead ? colors.border : colors.accent,
                },
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.background },
                ]}
              >
                <Ionicons
                  name={getIconForType(item.type)}
                  size={18}
                  color={colors.primary}
                />
              </View>

              <View style={styles.notifContent}>
                <View style={styles.titleRow}>
                  <Text
                    style={[styles.notifTitle, { color: colors.text }]}
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>
                  {!item.isRead ? (
                    <View
                      style={[
                        styles.unreadDot,
                        { backgroundColor: colors.accent },
                      ]}
                    />
                  ) : null}
                </View>

                <Text
                  style={[styles.notifBody, { color: colors.textSecondary }]}
                >
                  {item.body}
                </Text>

                <View style={styles.metaRow}>
                  <Text style={[styles.timeText, { color: colors.textMuted }]}>
                    {item.groupName ? `${item.groupName} • ` : ''}
                    {formatRelativeTime(item.createdAt)}
                  </Text>

                  <View style={styles.rowActions}>
                    <TouchableOpacity
                      onPress={() =>
                        item.isRead
                          ? void markUnread(item.id)
                          : void markRead(item.id)
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={[styles.rowAction, { color: colors.accent }]}>
                        {item.isRead ? 'Mark unread' : 'Mark read'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => void removeNotification(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={14}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* Group Announcement Modal */}
      <Modal
        visible={announceOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAnnounceOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Group Announcement
              </Text>
              <TouchableOpacity onPress={() => setAnnounceOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              TITLE (OPTIONAL)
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
              placeholder={`${activeGroup?.name ?? 'House'} Announcement`}
              placeholderTextColor={colors.textMuted}
              value={announceTitle}
              onChangeText={setAnnounceTitle}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              MESSAGE *
            </Text>
            <TextInput
              style={[
                styles.input,
                styles.textArea,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              placeholder="Share a quick update with everyone..."
              placeholderTextColor={colors.textMuted}
              value={announceMsg}
              onChangeText={setAnnounceMsg}
              multiline
              maxLength={500}
            />

            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              onPress={() => void handleSendAnnouncement()}
              disabled={sendingAnnounce}
            >
              {sendingAnnounce ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[styles.sendBtnText, { color: colors.onPrimary }]}>
                  Send to Members
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingBottom: 24,
  },
  settingsBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBar: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  liveWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveText: {
    fontSize: 12,
    fontWeight: '700',
  },
  bulkActions: {
    flexDirection: 'row',
    gap: 12,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '800',
  },
  announceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 11,
    marginBottom: 12,
  },
  announceText: {
    fontSize: 13,
    fontWeight: '800',
  },
  filterRow: {
    gap: 8,
    paddingBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 26,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  notifCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
    flexDirection: 'row',
    gap: 11,
    marginBottom: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifContent: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  notifTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  notifBody: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowAction: {
    fontSize: 11,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.0,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  sendBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
