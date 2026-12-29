import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { TabPage } from '../../components/TabPage';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import {
  ThemePreference,
  useThemePreference,
} from '../../contexts/ThemePreferenceContext';

const THEME_OPTIONS: {
  label: string;
  value: ThemePreference;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { label: 'System', value: 'system', icon: 'phone-portrait-outline' },
  { label: 'Light', value: 'light', icon: 'sunny-outline' },
  { label: 'Dark', value: 'dark', icon: 'moon-outline' },
];

type SettingsRowItem = {
  title: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  danger?: boolean;
};

function CategoryBlock({
  title,
  items,
}: {
  title: string;
  items: SettingsRowItem[];
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.categoryWrap}>
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
        {title}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <TouchableOpacity
              key={item.title}
              style={[
                styles.row,
                !isLast && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
              onPress={item.onPress}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={item.danger ? colors.error : colors.accent}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[
                    styles.rowTitle,
                    { color: item.danger ? colors.error : colors.text },
                  ]}
                >
                  {item.title}
                </Text>
                {item.subtitle ? (
                  <Text
                    style={[styles.rowSub, { color: colors.textSecondary }]}
                  >
                    {item.subtitle}
                  </Text>
                ) : null}
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function MoreTab() {
  const { colors } = useAppTheme();
  const { preference, setPreference } = useThemePreference();
  const { logout } = useAuth();
  const { activeGroup } = useGroups();

  const isAdmin =
    activeGroup?.role === 'Owner' || activeGroup?.role === 'Admin';

  function confirmLogout() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of GHAR?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
            router.replace('/(auth)/welcome');
          } catch (error) {
            Alert.alert(
              'Logout failed',
              error instanceof Error ? error.message : 'Please try again.'
            );
          }
        },
      },
    ]);
  }

  return (
    <TabPage subtitle="SETTINGS">
      {/* Category 1: House Admin (Owners & Admins only) */}
      {isAdmin ? (
        <CategoryBlock
          title="HOUSE ADMINISTRATION"
          items={[
            {
              title: 'House Admin Dashboard',
              subtitle: `Manage ${activeGroup?.name ?? 'house'}, background photo & invites`,
              icon: 'shield-checkmark-outline',
              onPress: () => router.push('/house-admin'),
            },
          ]}
        />
      ) : null}

      {/* Category 2: Households & Groups */}
      <CategoryBlock
        title="HOUSEHOLDS & GROUPS"
        items={[
          {
            title: 'Members & Invites',
            subtitle: isAdmin
              ? 'View members & generate house QR codes'
              : 'View active house members',
            icon: 'people-outline',
            onPress: () => router.push('/invitations'),
          },
          {
            title: 'Create or Join a Group',
            subtitle: 'Start a new house or enter an invite code',
            icon: 'add-circle-outline',
            onPress: () => router.push('/(auth)/house-setup'),
          },
          {
            title: 'Scan House QR Code',
            subtitle: 'Use your camera to join another group',
            icon: 'qr-code-outline',
            onPress: () => router.push('/scan-invite'),
          },
        ]}
      />

      {/* Category 3: Workspace & Insights */}
      <CategoryBlock
        title="WORKSPACE & INSIGHTS"
        items={[
          {
            title: 'Household Inventory',
            subtitle: 'Track stock, storage & low-stock alerts',
            icon: 'cube-outline',
            onPress: () =>
              Alert.alert(
                'Household Inventory',
                `Inventory for ${activeGroup?.name ?? 'your group'} is part of the upcoming module release.`
              ),
          },
          {
            title: 'Reports & Analytics',
            subtitle: 'Spending trends, categories & exports',
            icon: 'bar-chart-outline',
            onPress: () =>
              Alert.alert(
                'Reports & Analytics',
                `Reports for ${activeGroup?.name ?? 'your group'} are part of the upcoming module release.`
              ),
          },
          {
            title: 'Activity History',
            subtitle: 'Audit log of group changes & settlements',
            icon: 'time-outline',
            onPress: () =>
              Alert.alert(
                'Activity History',
                `Activity log for ${activeGroup?.name ?? 'your group'} is part of the upcoming module release.`
              ),
          },
        ]}
      />

      {/* Category 4: Appearance */}
      <View style={styles.categoryWrap}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          APPEARANCE
        </Text>
        <View
          style={[
            styles.appearanceCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => setPreference(option.value)}
                  style={[
                    styles.themeChip,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={15}
                    color={selected ? colors.onPrimary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.themeChipText,
                      { color: selected ? colors.onPrimary : colors.text },
                    ]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* Category 5: Account & Support */}
      <CategoryBlock
        title="ACCOUNT & SUPPORT"
        items={[
          {
            title: 'Edit Profile',
            subtitle: 'Update your name and profile picture',
            icon: 'person-outline',
            onPress: () => router.push('/edit-profile'),
          },
          {
            title: 'Notifications & Alerts',
            subtitle: 'View notification history and live updates',
            icon: 'notifications-outline',
            onPress: () => router.push('/notifications'),
          },
          {
            title: 'Notification Preferences',
            subtitle: 'Push, in-app, SignalR connection & alert categories',
            icon: 'options-outline',
            onPress: () => router.push('/notification-settings'),
          },
          {
            title: 'Help & Support',
            subtitle: 'FAQs, contact support & legal policies',
            icon: 'help-circle-outline',
            onPress: () =>
              Alert.alert(
                'Help & Support',
                'Help guides, FAQ, and support tickets will appear here.'
              ),
          },
          {
            title: 'View Product Tour',
            subtitle: 'Replay the 4-step GHAR overview',
            icon: 'compass-outline',
            onPress: () => router.push('/(auth)/onboarding'),
          },
          {
            title: 'Sign Out',
            subtitle: 'Sign out of this device',
            icon: 'log-out-outline',
            danger: true,
            onPress: confirmLogout,
          },
        ]}
      />
    </TabPage>
  );
}

const styles = StyleSheet.create({
  categoryWrap: {
    marginBottom: 18,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  appearanceCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  themeChip: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeChipText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
