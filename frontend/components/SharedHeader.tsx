import { useState } from 'react';
import {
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { BrandLogo } from './BrandLogo';
import { UserAvatar } from './UserAvatar';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import { useNotifications } from '../contexts/NotificationContext';

interface SharedHeaderProps {
  subtitle?: string;
}

/**
 * Shared top navigation bar used across the 5 main tabs:
 * - GHAR symbol + current group switcher (opens Group Switcher modal)
 * - Global search (keyboard-aware modal), notifications, and profile access
 */
export function SharedHeader({ subtitle }: SharedHeaderProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, profile, avatarUrl } = useAuth();
  const { groups, activeGroup, selectGroup } = useGroups();
  const { unreadCount } = useNotifications();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredGroups = groups.filter((g) =>
    g.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.groupSelector}
          onPress={() => setSwitcherOpen(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Switch house or group"
        >
          <BrandLogo variant="symbol" size={34} />
          <View style={styles.groupText}>
            <Text style={[styles.eyebrow, { color: colors.textMuted }]}>
              {subtitle ?? 'GHAR'}
            </Text>
            <View style={styles.groupNameRow}>
              <Text
                style={[styles.groupName, { color: colors.text }]}
                numberOfLines={1}
              >
                {activeGroup ? activeGroup.name : 'Select House'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.accent} />
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[
              styles.iconButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => setSearchOpen(true)}
            accessibilityLabel="Search"
          >
            <Ionicons name="search-outline" size={18} color={colors.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.iconButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => router.push('/notifications')}
            accessibilityLabel="Notifications"
          >
            <Ionicons
              name="notifications-outline"
              size={18}
              color={colors.text}
            />
            {unreadCount > 0 ? (
              <View
                style={[
                  styles.notifBadge,
                  { backgroundColor: colors.error, borderColor: colors.surface },
                ]}
              >
                <Text style={styles.notifBadgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/edit-profile')}
            accessibilityLabel="Edit profile"
          >
            <UserAvatar
              name={profile?.fullName ?? user?.displayName}
              email={user?.email}
              photoUrl={avatarUrl}
              size={36}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Group Switcher Bottom Sheet */}
      <Modal
        visible={switcherOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setSwitcherOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom + 14, 24),
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Switch Group
              </Text>
              <TouchableOpacity onPress={() => setSwitcherOpen(false)}>
                <Text style={[styles.closeLink, { color: colors.accent }]}>
                  Done
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sheetHint, { color: colors.textSecondary }]}>
              Each group keeps its own members, expenses, shopping lists, and
              tasks isolated.
            </Text>

            <ScrollView style={styles.groupList}>
              {groups.map((group) => {
                const isSelected = group.id === activeGroup?.id;
                return (
                  <TouchableOpacity
                    key={group.id}
                    onPress={async () => {
                      await selectGroup(group.id);
                      setSwitcherOpen(false);
                    }}
                    style={[
                      styles.groupItem,
                      {
                        backgroundColor: isSelected
                          ? colors.surfaceSecondary
                          : colors.background,
                        borderColor: isSelected
                          ? colors.primary
                          : colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.groupBadge,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.groupBadgeText,
                          { color: colors.onPrimary },
                        ]}
                      >
                        {group.name.trim().charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.groupInfo}>
                      <Text
                        style={[styles.groupItemName, { color: colors.text }]}
                      >
                        {group.name}
                      </Text>
                      <Text
                        style={[
                          styles.groupItemMeta,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {group.role}
                      </Text>
                    </View>
                    <Ionicons
                      name={isSelected ? 'checkmark-circle' : 'chevron-forward'}
                      size={20}
                      color={isSelected ? colors.primary : colors.textMuted}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: colors.primary }]}
              onPress={() => {
                setSwitcherOpen(false);
                router.push('/(auth)/house-setup');
              }}
            >
              <Text style={[styles.createBtnText, { color: colors.onPrimary }]}>
                + Create or Join a Group
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Global Search Modal (Keyboard-aware & Safe-area protected) */}
      <Modal
        visible={searchOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setSearchOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                paddingBottom: Math.max(insets.bottom + 14, 24),
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Search {activeGroup?.name ?? 'GHAR'}
              </Text>
              <TouchableOpacity onPress={() => setSearchOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.searchInputRow,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons
                name="search-outline"
                size={18}
                color={colors.textMuted}
              />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Search groups, expenses, lists, tasks..."
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
                returnKeyType="search"
              />
            </View>

            <ScrollView
              style={styles.groupList}
              keyboardShouldPersistTaps="handled"
            >
              {filteredGroups.length > 0 ? (
                filteredGroups.map((group) => (
                  <TouchableOpacity
                    key={group.id}
                    onPress={async () => {
                      await selectGroup(group.id);
                      setSearchOpen(false);
                    }}
                    style={[
                      styles.groupItem,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name="home-outline"
                      size={18}
                      color={colors.accent}
                    />
                    <View style={styles.groupInfo}>
                      <Text
                        style={[styles.groupItemName, { color: colors.text }]}
                      >
                        {group.name}
                      </Text>
                      <Text
                        style={[
                          styles.groupItemMeta,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Group • {group.role}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <Text
                  style={[styles.emptySearch, { color: colors.textSecondary }]}
                >
                  No matching groups found. Expense, shopping, and task search
                  will appear here as records are added.
                </Text>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  groupSelector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 10,
  },
  groupText: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  groupNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  groupName: {
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  closeLink: {
    fontSize: 14,
    fontWeight: '800',
  },
  sheetHint: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    gap: 10,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
  },
  groupList: {
    marginBottom: 16,
  },
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    gap: 12,
  },
  groupBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupBadgeText: {
    fontSize: 16,
    fontWeight: '900',
  },
  groupInfo: {
    flex: 1,
  },
  groupItemName: {
    fontSize: 15,
    fontWeight: '800',
  },
  groupItemMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  createBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  createBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  emptySearch: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
