import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabPage } from '../../components/TabPage';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import { useNotifications } from '../../contexts/NotificationContext';
import {
  archiveShoppingList,
  createShoppingList,
  deleteShoppingList,
  duplicateShoppingList,
  getGroupMembers,
  getShoppingLists,
  GroupMember,
  restoreShoppingList,
  ShoppingListStatus,
  ShoppingListSummary,
  updateShoppingList,
} from '../../lib/api';
import {
  dateOffsetIso,
  formatMoney,
  formatRelativeTime,
  formatShortDate,
  parseDateInputToUtcIso,
  toIsoDateInput,
} from '../../lib/format';

const STATUS_TABS: { label: string; value: ShoppingListStatus }[] = [
  { label: 'Active', value: 'Active' },
  { label: 'Completed', value: 'Completed' },
  { label: 'Archived', value: 'Archived' },
];

export default function ShoppingTab() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, profile } = useAuth();
  const { activeGroup } = useGroups();
  const { shoppingSyncVersion } = useNotifications();

  const [lists, setLists] = useState<ShoppingListSummary[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [statusFilter, setStatusFilter] =
    useState<ShoppingListStatus>('Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [shopperFilter, setShopperFilter] = useState<'all' | 'mine' | string>(
    'all'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyListId, setBusyListId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingList, setEditingList] = useState<ShoppingListSummary | null>(
    null
  );
  const [listName, setListName] = useState('');
  const [listDescription, setListDescription] = useState('');
  const [assignedShopperId, setAssignedShopperId] = useState<string | null>(
    null
  );
  const [dueDateInput, setDueDateInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const isViewer = activeGroup?.role === 'Viewer';
  const isAdmin =
    activeGroup?.role === 'Owner' || activeGroup?.role === 'Admin';
  const currency = activeGroup?.currency || 'PKR';

  const loadData = useCallback(
    async (silent = false) => {
      if (!user || !activeGroup) {
        setLists([]);
        setMembers([]);
        setLoading(false);
        return;
      }

      try {
        if (!silent) setLoading(true);
        setError('');
        const [allLists, groupMembers] = await Promise.all([
          getShoppingLists(user, activeGroup.id, 'All'),
          getGroupMembers(user, activeGroup.id),
        ]);
        setLists(allLists);
        setMembers(groupMembers);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load shopping lists.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, activeGroup]
  );

  useEffect(() => {
    void loadData();
  }, [loadData, shoppingSyncVersion]);

  // Refresh silently whenever screen returns into focus & every 12s as fallback to SignalR
  useFocusEffect(
    useCallback(() => {
      void loadData(true);
      const timer = setInterval(() => {
        void loadData(true);
      }, 12000);
      return () => clearInterval(timer);
    }, [loadData])
  );

  const counts = useMemo(() => {
    return {
      Active: lists.filter((l) => l.status === 'Active').length,
      Completed: lists.filter((l) => l.status === 'Completed').length,
      Archived: lists.filter((l) => l.status === 'Archived').length,
    };
  }, [lists]);

  const visibleLists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lists.filter((l) => {
      if (l.status !== statusFilter) return false;
      if (shopperFilter === 'mine' && profile?.id) {
        if (l.assignedShopperUserId !== profile.id) return false;
      } else if (
        shopperFilter !== 'all' &&
        shopperFilter !== 'mine' &&
        l.assignedShopperUserId !== shopperFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        (l.description ?? '').toLowerCase().includes(q) ||
        (l.assignedShopperName ?? '').toLowerCase().includes(q) ||
        l.createdByName.toLowerCase().includes(q)
      );
    });
  }, [lists, statusFilter, searchQuery, shopperFilter, profile?.id]);

  function openCreateModal() {
    setEditingList(null);
    setListName('');
    setListDescription('');
    setAssignedShopperId(null);
    setDueDateInput('');
    setModalError('');
    setModalOpen(true);
  }

  function openEditModal(list: ShoppingListSummary) {
    setEditingList(list);
    setListName(list.name);
    setListDescription(list.description ?? '');
    setAssignedShopperId(list.assignedShopperUserId ?? null);
    setDueDateInput(toIsoDateInput(list.dueDate));
    setModalError('');
    setModalOpen(true);
  }

  async function handleSaveList() {
    if (!user || !activeGroup) return;
    if (!listName.trim()) {
      setModalError('List name is required.');
      return;
    }

    let dueDateIso: string | null = null;
    try {
      dueDateIso = parseDateInputToUtcIso(dueDateInput);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid due date.');
      return;
    }

    try {
      setSaving(true);
      setModalError('');

      if (editingList) {
        await updateShoppingList(user, activeGroup.id, editingList.id, {
          name: listName.trim(),
          description: listDescription.trim() || null,
          assignedShopperUserId: assignedShopperId,
          dueDate: dueDateIso,
          status: editingList.status,
        });
        setModalOpen(false);
        await loadData(true);
      } else {
        const created = await createShoppingList(user, activeGroup.id, {
          name: listName.trim(),
          description: listDescription.trim() || null,
          assignedShopperUserId: assignedShopperId,
          dueDate: dueDateIso,
        });
        setModalOpen(false);
        setStatusFilter('Active');
        await loadData(true);
        router.push({
          pathname: '/shopping/[listId]',
          params: { listId: created.id },
        });
      }
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Could not save shopping list.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(list: ShoppingListSummary) {
    if (!user || !activeGroup) return;
    try {
      setBusyListId(list.id);
      await duplicateShoppingList(user, activeGroup.id, list.id);
      setStatusFilter('Active');
      await loadData(true);
    } catch (err) {
      Alert.alert(
        'Duplicate failed',
        err instanceof Error ? err.message : 'Could not duplicate list.'
      );
    } finally {
      setBusyListId(null);
    }
  }

  async function handleArchiveOrRestore(list: ShoppingListSummary) {
    if (!user || !activeGroup) return;
    try {
      setBusyListId(list.id);
      if (list.status === 'Archived') {
        await restoreShoppingList(user, activeGroup.id, list.id);
      } else {
        await archiveShoppingList(user, activeGroup.id, list.id);
      }
      await loadData(true);
    } catch (err) {
      Alert.alert(
        'Action failed',
        err instanceof Error ? err.message : 'Could not update list.'
      );
    } finally {
      setBusyListId(null);
    }
  }

  function handleDelete(list: ShoppingListSummary) {
    if (!user || !activeGroup) return;
    Alert.alert(
      'Delete Shopping List',
      `Delete "${list.name}"? Checked-out expense history remains preserved in Money.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyListId(list.id);
              await deleteShoppingList(user, activeGroup.id, list.id);
              await loadData(true);
            } catch (err) {
              Alert.alert(
                'Delete failed',
                err instanceof Error ? err.message : 'Could not delete list.'
              );
            } finally {
              setBusyListId(null);
            }
          },
        },
      ]
    );
  }

  const todayIso = dateOffsetIso(0);
  const tomorrowIso = dateOffsetIso(1);
  const weekIso = dateOffsetIso(7);

  return (
    <TabPage subtitle="SHOPPING">
      <View style={styles.container}>
        {/* Top Action + Filter Row */}
        <View style={styles.topRow}>
          <View style={styles.filterRow}>
            {STATUS_TABS.map((tab) => {
              const selected = statusFilter === tab.value;
              return (
                <TouchableOpacity
                  key={tab.value}
                  onPress={() => setStatusFilter(tab.value)}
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
                    numberOfLines={1}
                  >
                    {tab.label} ({counts[tab.value]})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Search & Shopper Filter */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search-outline" size={17} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search shopping lists or shoppers..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons
                name="close-circle"
                size={17}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.shopperFilterRow}
        >
          {[
            { label: 'All lists', value: 'all' },
            { label: 'Assigned to me', value: 'mine' },
            ...members.map((m) => ({
              label: m.fullName.split(' ')[0],
              value: m.id,
            })),
          ].map((opt) => {
            const active = shopperFilter === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                onPress={() => setShopperFilter(opt.value)}
                style={[
                  styles.shopperChip,
                  {
                    backgroundColor: active
                      ? colors.accent
                      : colors.surfaceSecondary,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.shopperChipText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {!isViewer && activeGroup ? (
          <TouchableOpacity
            style={[styles.newListBtn, { backgroundColor: colors.primary }]}
            onPress={openCreateModal}
            activeOpacity={0.85}
          >
            <Ionicons
              name="add-circle-outline"
              size={19}
              color={colors.onPrimary}
            />
            <Text style={[styles.newListText, { color: colors.onPrimary }]}>
              New Shopping List
            </Text>
          </TouchableOpacity>
        ) : null}

        {error ? (
          <View
            style={[
              styles.errorCard,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.errorText, { color: colors.error }]}>
              {error}
            </Text>
            <TouchableOpacity onPress={() => void loadData()}>
              <Text style={[styles.retryText, { color: colors.accent }]}>
                Tap to retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading && lists.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Loading shopping lists...
            </Text>
          </View>
        ) : visibleLists.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.emptyIcon,
                { backgroundColor: colors.surfaceSecondary },
              ]}
            >
              <Ionicons name="cart-outline" size={28} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No {statusFilter.toLowerCase()} lists
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              {statusFilter === 'Active'
                ? `Create a shopping list for ${activeGroup?.name ?? 'your house'}, add items with photos, assign a shopper, and check out to split expenses.`
                : `Lists marked ${statusFilter.toLowerCase()} will appear here.`}
            </Text>
          </View>
        ) : (
          visibleLists.map((list) => {
            const canDelete =
              !isViewer &&
              (isAdmin || list.createdByUserId === profile?.id);
            const isBusy = busyListId === list.id;

            return (
              <View
                key={list.id}
                style={[
                  styles.listCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/shopping/[listId]',
                      params: { listId: list.id },
                    })
                  }
                  activeOpacity={0.8}
                >
                  <View style={styles.listHeaderRow}>
                    <View
                      style={[
                        styles.initialBadge,
                        { backgroundColor: colors.surfaceSecondary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.initialText,
                          { color: colors.primary },
                        ]}
                      >
                        {list.name.trim().charAt(0).toUpperCase() || 'S'}
                      </Text>
                    </View>

                    <View style={styles.listMain}>
                      <Text
                        style={[styles.listTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {list.name}
                      </Text>
                      <Text
                        style={[
                          styles.listMeta,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={2}
                      >
                        By {list.createdByName}
                        {list.assignedShopperName
                          ? ` • Shopper ${list.assignedShopperName}`
                          : ''}
                        {list.dueDate
                          ? ` • Due ${formatShortDate(list.dueDate)}`
                          : ` • Created ${formatShortDate(list.createdAt)}`}
                      </Text>
                    </View>

                    <View style={styles.countCol}>
                      <Text
                        style={[styles.countText, { color: colors.primary }]}
                      >
                        {list.purchasedCount}/{list.actionableItemsCount}
                      </Text>
                      {list.estimatedTotal > 0 ? (
                        <Text
                          style={[
                            styles.estText,
                            { color: colors.textMuted },
                          ]}
                        >
                          {formatMoney(list.estimatedTotal, currency)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {/* Progress bar */}
                  <View style={styles.progressHeader}>
                    <Text
                      style={[
                        styles.progressLabel,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {list.pendingCheckoutCount > 0
                        ? `${list.pendingCheckoutCount} ready for checkout`
                        : list.totalItemsCount === 0
                          ? 'No items yet'
                          : `${list.neededCount} remaining`}
                    </Text>
                    <Text
                      style={[
                        styles.progressPct,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {list.progressPercent}%
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: colors.surfaceSecondary },
                    ]}
                  >
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, list.progressPercent))}%`,
                          backgroundColor: colors.accent,
                        },
                      ]}
                    />
                  </View>

                  {list.lastActivityText ? (
                    <Text
                      style={[
                        styles.activityLine,
                        { color: colors.textMuted },
                      ]}
                      numberOfLines={1}
                    >
                      ● {list.lastActivityText}{' '}
                      {list.lastActivityAt
                        ? `(${formatRelativeTime(list.lastActivityAt)})`
                        : ''}
                    </Text>
                  ) : null}
                </TouchableOpacity>

                {/* Action Row */}
                <View
                  style={[
                    styles.cardActions,
                    { borderTopColor: colors.border },
                  ]}
                >
                  {!isViewer && list.status === 'Active' ? (
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                        },
                      ]}
                      onPress={() =>
                        router.push(`/shopping/shop-mode?listId=${list.id}`)
                      }
                      disabled={isBusy}
                    >
                      <Ionicons
                        name="bag-handle-outline"
                        size={14}
                        color={colors.onPrimary}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: colors.onPrimary },
                        ]}
                      >
                        Shop
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  {!isViewer ? (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                          },
                        ]}
                        onPress={() => openEditModal(list)}
                        disabled={isBusy}
                      >
                        <Ionicons
                          name="create-outline"
                          size={14}
                          color={colors.text}
                        />
                        <Text
                          style={[styles.actionBtnText, { color: colors.text }]}
                        >
                          Edit
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                          },
                        ]}
                        onPress={() => void handleDuplicate(list)}
                        disabled={isBusy}
                      >
                        <Ionicons
                          name="copy-outline"
                          size={14}
                          color={colors.text}
                        />
                        <Text
                          style={[styles.actionBtnText, { color: colors.text }]}
                        >
                          Duplicate
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                          },
                        ]}
                        onPress={() => void handleArchiveOrRestore(list)}
                        disabled={isBusy}
                      >
                        <Ionicons
                          name={
                            list.status === 'Archived'
                              ? 'refresh-outline'
                              : 'archive-outline'
                          }
                          size={14}
                          color={colors.text}
                        />
                        <Text
                          style={[styles.actionBtnText, { color: colors.text }]}
                        >
                          {list.status === 'Archived' ? 'Restore' : 'Archive'}
                        </Text>
                      </TouchableOpacity>

                      {canDelete ? (
                        <TouchableOpacity
                          style={[
                            styles.iconActionBtn,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.border,
                            },
                          ]}
                          onPress={() => handleDelete(list)}
                          disabled={isBusy}
                          accessibilityLabel="Delete list"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={15}
                            color={colors.error}
                          />
                        </TouchableOpacity>
                      ) : null}
                    </>
                  ) : (
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/shopping/[listId]',
                          params: { listId: list.id },
                        })
                      }
                    >
                      <Text
                        style={[styles.actionBtnText, { color: colors.text }]}
                      >
                        View Items
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Create / Edit List Modal */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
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
                {editingList ? 'Edit Shopping List' : 'New Shopping List'}
              </Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                LIST NAME *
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
                placeholder="e.g. Weekly groceries"
                placeholderTextColor={colors.textMuted}
                value={listName}
                onChangeText={(v) => {
                  setListName(v);
                  if (modalError) setModalError('');
                }}
                maxLength={120}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                ASSIGNED SHOPPER (OPTIONAL)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <TouchableOpacity
                  onPress={() => setAssignedShopperId(null)}
                  style={[
                    styles.pickChip,
                    {
                      backgroundColor:
                        assignedShopperId === null
                          ? colors.primary
                          : colors.background,
                      borderColor:
                        assignedShopperId === null
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pickChipText,
                      {
                        color:
                          assignedShopperId === null
                            ? colors.onPrimary
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    Anyone
                  </Text>
                </TouchableOpacity>

                {members.map((m) => {
                  const selected = assignedShopperId === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => setAssignedShopperId(m.id)}
                      style={[
                        styles.pickChip,
                        {
                          backgroundColor: selected
                            ? colors.primary
                            : colors.background,
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pickChipText,
                          {
                            color: selected
                              ? colors.onPrimary
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {m.fullName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DUE DATE (OPTIONAL)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {[
                  { label: 'None', value: '' },
                  { label: 'Today', value: todayIso },
                  { label: 'Tomorrow', value: tomorrowIso },
                  { label: 'Next Week', value: weekIso },
                ].map((preset) => {
                  const selected = dueDateInput === preset.value;
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      onPress={() => setDueDateInput(preset.value)}
                      style={[
                        styles.pickChip,
                        {
                          backgroundColor: selected
                            ? colors.accent
                            : colors.background,
                          borderColor: selected
                            ? colors.accent
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pickChipText,
                          {
                            color: selected
                              ? '#FFFFFF'
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="YYYY-MM-DD (optional)"
                placeholderTextColor={colors.textMuted}
                value={dueDateInput}
                onChangeText={setDueDateInput}
                maxLength={10}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DESCRIPTION (OPTIONAL)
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
                placeholder="Store preference, budget note..."
                placeholderTextColor={colors.textMuted}
                value={listDescription}
                onChangeText={setListDescription}
                multiline
                maxLength={1000}
              />

              {modalError ? (
                <View
                  style={[
                    styles.modalErrorBox,
                    { backgroundColor: colors.surfaceSecondary },
                  ]}
                >
                  <Text style={[styles.errorText, { color: colors.error }]}>
                    {modalError}
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.saveListBtn,
                  { backgroundColor: colors.primary },
                  saving && styles.disabled,
                ]}
                onPress={() => void handleSaveList()}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text
                    style={[styles.saveListText, { color: colors.onPrimary }]}
                  >
                    {editingList ? 'Save Changes' : 'Create List & Add Items'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </TabPage>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  topRow: {
    marginBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 13,
  },
  shopperFilterRow: {
    gap: 7,
    paddingBottom: 12,
  },
  shopperChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  shopperChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  newListBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  newListText: {
    fontSize: 14,
    fontWeight: '800',
  },
  errorCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  loadingWrap: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 26,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  listCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  initialBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    fontSize: 17,
    fontWeight: '900',
  },
  listMain: {
    flex: 1,
    minWidth: 0,
  },
  listTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  listMeta: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  countCol: {
    alignItems: 'flex-end',
  },
  countText: {
    fontSize: 14,
    fontWeight: '900',
  },
  estText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressPct: {
    fontSize: 11,
    fontWeight: '800',
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  activityLine: {
    fontSize: 11,
    marginTop: 9,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  iconActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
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
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 7,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 14,
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  chipRow: {
    gap: 8,
    paddingBottom: 14,
  },
  pickChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  pickChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modalErrorBox: {
    padding: 11,
    borderRadius: 10,
    marginBottom: 12,
  },
  saveListBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveListText: {
    fontSize: 15,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
  },
});
