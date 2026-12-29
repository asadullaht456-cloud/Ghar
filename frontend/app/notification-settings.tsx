import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../contexts/NotificationContext';
import {
  NotificationPreferenceSettings,
  sendTestNotification,
} from '../lib/api';

const DEFAULT_PREFS: NotificationPreferenceSettings = {
  inAppEnabled: true,
  pushEnabled: true,
  emailEnabled: true,
  groupInvitesEnabled: true,
  shoppingUpdatesEnabled: true,
  shoppingAssignmentsEnabled: true,
  checkoutExpenseEnabled: true,
  settlementsEnabled: true,
  budgetsEnabled: true,
  tasksEnabled: true,
  inventoryEnabled: true,
  announcementsEnabled: true,
};

type BooleanPrefKey = Exclude<keyof NotificationPreferenceSettings, 'updatedAt'>;

const CHANNEL_ROWS: {
  key: BooleanPrefKey;
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'inAppEnabled',
    title: 'In-App Notifications',
    subtitle: 'Real-time inbox & live banners via SignalR',
  },
  {
    key: 'pushEnabled',
    title: 'Push Notifications',
    subtitle: 'Device alerts via Expo Push / Firebase Cloud Messaging',
  },
  {
    key: 'emailEnabled',
    title: 'Email Digests',
    subtitle: 'Important account & invitation emails',
  },
];

const CATEGORY_ROWS: {
  key: BooleanPrefKey;
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'groupInvitesEnabled',
    title: 'Invitations & New Members',
    subtitle: 'Group invites, acceptances, and new joins',
  },
  {
    key: 'shoppingAssignmentsEnabled',
    title: 'Shopping Assignments',
    subtitle: 'When a list or item is assigned to you',
  },
  {
    key: 'shoppingUpdatesEnabled',
    title: 'Shopping List Activity',
    subtitle: 'New lists, added items, and purchased items',
  },
  {
    key: 'checkoutExpenseEnabled',
    title: 'Checkout & Expenses',
    subtitle: 'Completed checkouts, new expenses, and recurring bills',
  },
  {
    key: 'settlementsEnabled',
    title: 'Settlements',
    subtitle: 'Payment requests, confirmations, and disputes',
  },
  {
    key: 'budgetsEnabled',
    title: 'Budget Alerts',
    subtitle: 'Threshold warnings and exceeded limits',
  },
  {
    key: 'tasksEnabled',
    title: 'Tasks & Chores',
    subtitle: 'Assignments, reminders, and overdue alerts',
  },
  {
    key: 'inventoryEnabled',
    title: 'Inventory Alerts',
    subtitle: 'Low stock and approaching expiry alerts',
  },
  {
    key: 'announcementsEnabled',
    title: 'Group Announcements',
    subtitle: 'Updates posted by house Owners & Admins',
  },
];

export default function NotificationSettingsScreen() {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const {
    preferences,
    realtimeStatus,
    pushStatus,
    pushToken,
    refreshPreferences,
    updatePreferences,
    registerPushDevice,
    refreshNotifications,
  } = useNotifications();

  const [localPrefs, setLocalPrefs] = useState<NotificationPreferenceSettings>(
    preferences ?? DEFAULT_PREFS
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    void refreshPreferences();
  }, [refreshPreferences]);

  useEffect(() => {
    if (preferences) {
      setLocalPrefs(preferences);
    }
  }, [preferences]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  async function togglePref(key: BooleanPrefKey, value: boolean) {
    const next = { ...localPrefs, [key]: value };
    setLocalPrefs(next);
    try {
      setSavingKey(key);
      await updatePreferences(next);
    } catch (err) {
      setLocalPrefs(localPrefs);
      Alert.alert(
        'Save failed',
        err instanceof Error ? err.message : 'Could not update preference.'
      );
    } finally {
      setSavingKey(null);
    }
  }

  async function handleTest() {
    if (!user) return;
    try {
      setTesting(true);
      await sendTestNotification(user);
      await refreshNotifications();
      Alert.alert(
        'Test sent',
        'A test notification was sent via SignalR and any registered push device.'
      );
    } catch (err) {
      Alert.alert(
        'Test failed',
        err instanceof Error ? err.message : 'Could not dispatch test.'
      );
    } finally {
      setTesting(false);
    }
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Notification Settings" />}
    >
      <View style={styles.container}>
        {/* Connection Diagnostics Card */}
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          DELIVERY & CONNECTION STATUS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.statusRow}>
            <Ionicons
              name="radio-outline"
              size={18}
              color={
                realtimeStatus === 'connected' ? colors.success : colors.accent
              }
            />
            <View style={styles.statusTextCol}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Real-Time SignalR Hub
              </Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                Status: {realtimeStatus}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statusRow,
              {
                borderTopColor: colors.border,
                borderTopWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <Ionicons
              name="phone-portrait-outline"
              size={18}
              color={pushToken ? colors.success : colors.accent}
            />
            <View style={styles.statusTextCol}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Push Notification Device
              </Text>
              <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                {pushStatus}
              </Text>
            </View>
          </View>

          <View style={styles.diagButtons}>
            <TouchableOpacity
              style={[
                styles.diagBtn,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                },
              ]}
              onPress={() => void registerPushDevice()}
            >
              <Text style={[styles.diagBtnText, { color: colors.primary }]}>
                Register Device
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.diagBtn, { backgroundColor: colors.primary }]}
              onPress={() => void handleTest()}
              disabled={testing}
            >
              {testing ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text
                  style={[styles.diagBtnText, { color: colors.onPrimary }]}
                >
                  Send Test Alert
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Channels */}
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          CHANNELS
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {CHANNEL_ROWS.map((row, idx) => (
            <View
              key={row.key}
              style={[
                styles.prefRow,
                idx < CHANNEL_ROWS.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={styles.prefTextCol}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {row.title}
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  {row.subtitle}
                </Text>
              </View>
              <Switch
                value={localPrefs[row.key]}
                onValueChange={(v) => void togglePref(row.key, v)}
                disabled={savingKey === row.key}
                trackColor={{
                  false: colors.border,
                  true: colors.accent,
                }}
                thumbColor={colors.surface}
              />
            </View>
          ))}
        </View>

        {/* Categories */}
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          ALERT CATEGORIES
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {CATEGORY_ROWS.map((row, idx) => (
            <View
              key={row.key}
              style={[
                styles.prefRow,
                idx < CATEGORY_ROWS.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View style={styles.prefTextCol}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {row.title}
                </Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
                  {row.subtitle}
                </Text>
              </View>
              <Switch
                value={localPrefs[row.key]}
                onValueChange={(v) => void togglePref(row.key, v)}
                disabled={savingKey === row.key}
                trackColor={{
                  false: colors.border,
                  true: colors.accent,
                }}
                thumbColor={colors.surface}
              />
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
    maxWidth: 500,
    alignSelf: 'center',
    paddingBottom: 24,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 6,
    marginBottom: 18,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  statusTextCol: {
    flex: 1,
    minWidth: 0,
  },
  diagButtons: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
  },
  diagBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  diagBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  prefTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
});
