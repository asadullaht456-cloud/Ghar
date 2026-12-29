import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { TabPage } from '../../components/TabPage';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import { useAppTheme } from '../../constants/theme';
import { resolveMediaUrl } from '../../lib/media';

const HOUSE_WATERMARK = require('../../assets/images/symbol_on_dark_transparent_512.png');

const QUICK_ACTION_ROWS: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: '/(tabs)/money' | '/(tabs)/shopping' | '/(tabs)/tasks';
  filled: boolean;
}[][] = [
  [
    {
      label: 'Add Expense',
      icon: 'add-circle-outline',
      route: '/(tabs)/money',
      filled: true,
    },
    {
      label: 'Shopping List',
      icon: 'cart-outline',
      route: '/(tabs)/shopping',
      filled: true,
    },
  ],
  [
    {
      label: 'Settle Up',
      icon: 'swap-horizontal-outline',
      route: '/(tabs)/money',
      filled: false,
    },
    {
      label: 'Add Task',
      icon: 'checkmark-done-circle-outline',
      route: '/(tabs)/tasks',
      filled: false,
    },
  ],
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { user, profile, backendError, retryBackendSync } = useAuth();
  const { activeGroup, loadingGroups, groupsError, refreshGroups } =
    useGroups();
  const { colors, mode } = useAppTheme();

  const fullName = profile?.fullName ?? user?.displayName ?? 'Member';
  const firstName = fullName.split(' ')[0] || 'Member';
  const houseBgUri = resolveMediaUrl(activeGroup?.backgroundPhotoUrl);

  const heroBg = mode === 'dark' ? colors.surface : colors.primaryDark;
  const heroText = mode === 'dark' ? colors.text : '#FFFFFF';
  const heroMuted = mode === 'dark' ? colors.textSecondary : '#E7D8C7';
  const pillBg =
    mode === 'dark' ? colors.surfaceSecondary : 'rgba(255, 255, 255, 0.14)';

  return (
    <TabPage subtitle="DASHBOARD">
      {backendError || groupsError ? (
        <View
          style={[
            styles.statusCard,
            {
              backgroundColor: colors.surfaceSecondary,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.errorText, { color: colors.error }]}>
            {backendError || groupsError}
          </Text>
          <TouchableOpacity
            onPress={async () => {
              await retryBackendSync();
              await refreshGroups().catch(() => {});
            }}
          >
            <Text style={[styles.retryText, { color: colors.accent }]}>
              Retry connection
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loadingGroups && !activeGroup ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
            Loading your group overview...
          </Text>
        </View>
      ) : null}

      {/* Unified Hero Section: House Background Photo (low opacity) + Greeting + Balance Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: heroBg,
            borderColor: colors.border,
            borderWidth: mode === 'dark' ? 1 : 0,
          },
        ]}
      >
        {houseBgUri ? (
          <>
            <Image
              source={{ uri: houseBgUri }}
              style={[
                styles.housePhotoBg,
                { opacity: mode === 'dark' ? 0.2 : 0.26 },
              ]}
              resizeMode="cover"
            />
            <View
              style={[
                styles.heroScrim,
                {
                  backgroundColor:
                    mode === 'dark'
                      ? 'rgba(28, 21, 18, 0.55)'
                      : 'rgba(43, 27, 20, 0.45)',
                },
              ]}
            />
          </>
        ) : (
          <Image
            source={HOUSE_WATERMARK}
            style={[
              styles.houseWatermark,
              { opacity: mode === 'dark' ? 0.08 : 0.12 },
            ]}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        )}

        {/* Greeting */}
        <View style={styles.greetingCol}>
          <Text style={[styles.greeting, { color: heroText }]}>
            {getGreeting()}, {firstName}
          </Text>
          <View style={styles.houseBadgeRow}>
            <Ionicons name="home-outline" size={13} color={colors.accent} />
            <Text style={[styles.groupMeta, { color: heroMuted }]}>
              {activeGroup
                ? `${activeGroup.name} • ${activeGroup.role}`
                : 'Ready to organize your shared home'}
            </Text>
          </View>
        </View>

        {/* Integrated Balance Summary */}
        <View style={[styles.divider, { backgroundColor: pillBg }]} />

        <Text style={[styles.summaryEyebrow, { color: heroMuted }]}>
          SPENDING THIS MONTH
        </Text>
        <Text style={[styles.summaryAmount, { color: heroText }]}>
          {activeGroup?.currency || 'Rs'} 0
        </Text>

        <View style={styles.balanceRow}>
          <View style={[styles.balancePill, { backgroundColor: pillBg }]}>
            <Text style={[styles.balanceLabel, { color: heroMuted }]}>
              You are owed
            </Text>
            <Text style={[styles.balanceValue, { color: heroText }]}>
              {activeGroup?.currency || 'Rs'} 0
            </Text>
          </View>
          <View style={[styles.balancePill, { backgroundColor: pillBg }]}>
            <Text style={[styles.balanceLabel, { color: heroMuted }]}>
              You owe
            </Text>
            <Text style={[styles.balanceValue, { color: heroText }]}>
              {activeGroup?.currency || 'Rs'} 0
            </Text>
          </View>
        </View>

        <View style={styles.budgetWrap}>
          <View style={styles.budgetHeader}>
            <Text style={[styles.budgetLabel, { color: heroMuted }]}>
              Monthly budget
            </Text>
            <Text style={[styles.budgetLabel, { color: heroMuted }]}>
              Not configured
            </Text>
          </View>
          <View
            style={[
              styles.budgetTrack,
              {
                backgroundColor:
                  mode === 'dark'
                    ? colors.surfaceSecondary
                    : 'rgba(255, 255, 255, 0.2)',
              },
            ]}
          >
            <View
              style={[
                styles.budgetFill,
                { width: '0%', backgroundColor: colors.accent },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Quick Actions (Screen 09) */}
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
        QUICK ACTIONS
      </Text>
      <View style={styles.quickGrid}>
        {QUICK_ACTION_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.quickRow}>
            {row.map((action) => (
              <TouchableOpacity
                key={action.label}
                style={[
                  styles.quickAction,
                  action.filled
                    ? {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      }
                    : {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                ]}
                onPress={() => router.push(action.route)}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={action.icon}
                  size={19}
                  color={action.filled ? colors.onPrimary : colors.accent}
                />
                <Text
                  style={[
                    styles.quickTitle,
                    { color: action.filled ? colors.onPrimary : colors.text },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      {/* Empty State Guidance (§54.9) */}
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
        GETTING STARTED IN {activeGroup?.name?.toUpperCase() ?? 'YOUR GROUP'}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          {activeGroup?.description || 'Start collaborating with your house'}
        </Text>
        <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
          • Create your first shopping list{'\n'}
          • Start tracking your shared expenses{'\n'}
          • Manage house settings & invites from More{'\n'}
          • Set a monthly budget for your group
        </Text>
      </View>
    </TabPage>
  );
}

const styles = StyleSheet.create({
  statusCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  retryText: {
    fontWeight: '800',
    marginTop: 8,
    fontSize: 13,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  loadingText: {
    fontSize: 13,
  },
  heroCard: {
    borderRadius: 22,
    padding: 20,
    marginBottom: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  housePhotoBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  houseWatermark: {
    position: 'absolute',
    right: -28,
    bottom: -24,
    width: 210,
    height: 210,
  },
  greetingCol: {
    width: '100%',
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  houseBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  groupMeta: {
    fontSize: 13,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    marginVertical: 14,
  },
  summaryEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  summaryAmount: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 14,
  },
  balanceRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  balancePill: {
    flex: 1,
    borderRadius: 12,
    padding: 11,
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  balanceValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  budgetWrap: {
    gap: 6,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  budgetLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  budgetTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  quickGrid: {
    gap: 10,
    marginBottom: 22,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickAction: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 15,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  quickTitle: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 22,
  },
});
