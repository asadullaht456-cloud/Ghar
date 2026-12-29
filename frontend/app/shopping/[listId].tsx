import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader } from '../../components/BackHeader';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import { useNotifications } from '../../contexts/NotificationContext';
import {
  addShoppingItem,
  FrequentShoppingItem,
  getFrequentShoppingItems,
  getShoppingListDetails,
  ShoppingItemRecord,
  ShoppingItemStatus,
  ShoppingListDetailsResponse,
  updateShoppingItem,
  updateShoppingList,
} from '../../lib/api';
import {
  formatMoney,
  formatRelativeTime,
  formatShortDate,
} from '../../lib/format';
import { resolveMediaUrl } from '../../lib/media';

type FilterTab = 'All' | ShoppingItemStatus;

const ITEM_FILTERS: { label: string; value: FilterTab }[] = [
  { label: 'Needed', value: 'Needed' },
  { label: 'Partial', value: 'PartiallyPurchased' },
  { label: 'Purchased', value: 'Purchased' },
  { label: 'Unavailable', value: 'Unavailable' },
  { label: 'Not needed', value: 'NotNeeded' },
  { label: 'All', value: 'All' },
];

export default function ShoppingListDetailsScreen() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { activeGroup } = useGroups();
  const { shoppingSyncVersion } = useNotifications();

  const [details, setDetails] = useState<ShoppingListDetailsResponse | null>(
    null
  );
  const [filter, setFilter] = useState<FilterTab>('Needed');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Frequent items quick-reuse modal
  const [frequentOpen, setFrequentOpen] = useState(false);
  const [frequentItems, setFrequentItems] = useState<FrequentShoppingItem[]>(
    []
  );
  const [loadingFrequent, setLoadingFrequent] = useState(false);
  const [addingFrequentName, setAddingFrequentName] = useState<string | null>(
    null
  );

  const isViewer = activeGroup?.role === 'Viewer';
  const currency = activeGroup?.currency || 'PKR';

  const loadDetails = useCallback(
    async (silent = false) => {
      if (!user || !activeGroup || !listId) return;
      try {
        if (!silent) setLoading(true);
        setError('');
        const res = await getShoppingListDetails(
          user,
          activeGroup.id,
          String(listId)
        );
        setDetails(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load shopping list details.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, activeGroup, listId]
  );

  // Instant SignalR live refresh when another group member modifies this list
  useEffect(() => {
    if (shoppingSyncVersion > 0) {
      void loadDetails(true);
    }
  }, [shoppingSyncVersion, loadDetails]);

  useFocusEffect(
    useCallback(() => {
      void loadDetails(false);
      const timer = setInterval(() => {
        void loadDetails(true);
      }, 12000);
      return () => clearInterval(timer);
    }, [loadDetails])
  );

  const items = details?.items ?? [];
  const list = details?.list ?? null;
  const checkouts = details?.checkouts ?? [];

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((i) => i.category).filter(Boolean))
    );
    return ['All', ...unique];
  }, [items]);

  const filterCounts = useMemo(
    () => ({
      All: items.length,
      Needed: items.filter((i) => i.status === 'Needed').length,
      PartiallyPurchased: items.filter(
        (i) => i.status === 'PartiallyPurchased'
      ).length,
      Purchased: items.filter((i) => i.status === 'Purchased').length,
      Unavailable: items.filter((i) => i.status === 'Unavailable').length,
      NotNeeded: items.filter((i) => i.status === 'NotNeeded').length,
    }),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((i) => {
      if (filter !== 'All' && i.status !== filter) return false;
      if (categoryFilter !== 'All' && i.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        (i.description ?? '').toLowerCase().includes(q) ||
        (i.notes ?? '').toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
      );
    });
  }, [items, filter, categoryFilter, searchQuery]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  async function handleStatusChange(
    item: ShoppingItemRecord,
    nextStatus: ShoppingItemStatus
  ) {
    if (!user || !activeGroup || !list) return;
    if (isViewer || item.checkoutId) return;

    try {
      setUpdatingItemId(item.id);
      await updateShoppingItem(user, activeGroup.id, list.id, item.id, {
        status: nextStatus,
      });
      await loadDetails(true);
    } catch (err) {
      Alert.alert(
        'Update failed',
        err instanceof Error ? err.message : 'Could not update item status.'
      );
    } finally {
      setUpdatingItemId(null);
    }
  }

  function showStatusOptions(item: ShoppingItemRecord) {
    if (isViewer || item.checkoutId) return;
    const options: { label: string; value: ShoppingItemStatus }[] = [
      { label: 'Needed', value: 'Needed' },
      { label: 'Purchased', value: 'Purchased' },
      { label: 'Partially Purchased', value: 'PartiallyPurchased' },
      { label: 'Unavailable', value: 'Unavailable' },
      { label: 'Not Needed', value: 'NotNeeded' },
    ];
    Alert.alert(item.name, 'Change item status', [
      ...options.map((opt) => ({
        text: opt.label,
        onPress: () => void handleStatusChange(item, opt.value),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  async function handleToggleComplete() {
    if (!user || !activeGroup || !list || isViewer) return;
    const nextStatus = list.status === 'Completed' ? 'Active' : 'Completed';
    try {
      await updateShoppingList(user, activeGroup.id, list.id, {
        name: list.name,
        description: list.description,
        assignedShopperUserId: list.assignedShopperUserId,
        dueDate: list.dueDate,
        status: nextStatus,
      });
      await loadDetails(true);
    } catch (err) {
      Alert.alert(
        'Update failed',
        err instanceof Error ? err.message : 'Could not update list status.'
      );
    }
  }

  async function handleShareList() {
    if (!list) return;
    const lines = items
      .filter((i) => i.status !== 'NotNeeded')
      .map((i) => {
        const mark =
          i.status === 'Purchased'
            ? '[✓]'
            : i.status === 'PartiallyPurchased'
              ? '[~]'
              : i.status === 'Unavailable'
                ? '[✗]'
                : '[ ]';
        const price =
          i.actualPrice ?? i.estimatedPrice
            ? ` — ${formatMoney(i.actualPrice ?? i.estimatedPrice, currency)}`
            : '';
        return `${mark} ${i.name} (${i.quantity} ${i.unit})${price}`;
      });

    await Share.share({
      message: `GHAR Shopping List: ${list.name} (${activeGroup?.name ?? 'House'})\n${
        list.assignedShopperName ? `Shopper: ${list.assignedShopperName}\n` : ''
      }\n${lines.length ? lines.join('\n') : 'No items yet.'}\n\nEstimated Total: ${formatMoney(list.estimatedTotal, currency)}`,
    });
  }

  async function openFrequentModal() {
    if (!user || !activeGroup) return;
    setFrequentOpen(true);
    try {
      setLoadingFrequent(true);
      const listRes = await getFrequentShoppingItems(user, activeGroup.id);
      setFrequentItems(listRes);
    } catch {
      setFrequentItems([]);
    } finally {
      setLoadingFrequent(false);
    }
  }

  async function quickAddFrequent(item: FrequentShoppingItem) {
    if (!user || !activeGroup || !list) return;
    try {
      setAddingFrequentName(item.name);
      await addShoppingItem(user, activeGroup.id, list.id, {
        name: item.name,
        description: item.description,
        quantity: item.defaultQuantity,
        unit: item.unit,
        estimatedPrice: item.estimatedPrice,
        category: item.category,
        priority: item.priority,
        status: 'Needed',
      });
      await loadDetails(true);
      Alert.alert('Added', `${item.name} added to ${list.name}.`);
    } catch (err) {
      Alert.alert(
        'Could not add',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setAddingFrequentName(null);
    }
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={
        <BackHeader
          title={list?.name || 'List Details'}
          onBack={() => router.replace('/(tabs)/shopping')}
          rightElement={
            list ? (
              <View style={styles.headerActions}>
                <TouchableOpacity
                  onPress={() => void handleShareList()}
                  style={[
                    styles.headerIconBtn,
                    {
                      backgroundColor: colors.surfaceSecondary,
                      borderColor: colors.border,
                    },
                  ]}
                  accessibilityLabel="Share list"
                >
                  <Ionicons
                    name="share-outline"
                    size={16}
                    color={colors.primary}
                  />
                </TouchableOpacity>

                {!isViewer ? (
                  <TouchableOpacity
                    onPress={() => void handleToggleComplete()}
                    style={[
                      styles.headerPill,
                      {
                        backgroundColor: colors.surfaceSecondary,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.headerPillText, { color: colors.primary }]}
                    >
                      {list.status === 'Completed' ? 'Reopen' : 'Complete'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null
          }
        />
      }
    >
      <View style={styles.container}>
        {loading && !details ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
              Loading list items...
            </Text>
          </View>
        ) : error && !details ? (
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
            <TouchableOpacity onPress={() => void loadDetails(false)}>
              <Text style={[styles.retryText, { color: colors.accent }]}>
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : list ? (
          <>
            {/* Summary & Live Banner */}
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <View style={styles.summaryInfo}>
                  <Text
                    style={[styles.summaryMeta, { color: colors.textSecondary }]}
                  >
                    By {list.createdByName}
                    {list.assignedShopperName
                      ? ` • Shopper: ${list.assignedShopperName}`
                      : ''}
                    {list.dueDate
                      ? ` • Due ${formatShortDate(list.dueDate)}`
                      : ''}
                  </Text>
                  {list.description ? (
                    <Text
                      style={[
                        styles.summaryDesc,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {list.description}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.summaryTotalBox}>
                  <Text
                    style={[styles.summaryTotalLabel, { color: colors.textMuted }]}
                  >
                    EST / ACTUAL
                  </Text>
                  <Text
                    style={[styles.summaryTotalValue, { color: colors.primary }]}
                  >
                    {formatMoney(list.estimatedTotal, currency)}
                  </Text>
                  {list.actualTotal > 0 ? (
                    <Text
                      style={[styles.actualMeta, { color: colors.accent }]}
                    >
                      Spent: {formatMoney(list.actualTotal, currency)}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.progressHeader}>
                <Text
                  style={[styles.progressLabel, { color: colors.textSecondary }]}
                >
                  {list.purchasedCount} of {list.actionableItemsCount} collected
                </Text>
                <Text style={[styles.progressLabel, { color: colors.primary }]}>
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
                      width: `${Math.min(100, list.progressPercent)}%`,
                      backgroundColor: colors.accent,
                    },
                  ]}
                />
              </View>

              {list.lastActivityText ? (
                <View style={styles.liveRow}>
                  <View
                    style={[
                      styles.liveDot,
                      { backgroundColor: colors.success },
                    ]}
                  />
                  <Text
                    style={[styles.liveText, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    Live: {list.lastActivityText}{' '}
                    {list.lastActivityAt
                      ? formatRelativeTime(list.lastActivityAt)
                      : ''}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Primary Actions (Screen 17) */}
            {!isViewer ? (
              <View style={styles.ctaWrap}>
                <View style={styles.ctaRow}>
                  <TouchableOpacity
                    style={[
                      styles.ctaBtn,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/shopping/item-form',
                        params: { listId: list.id },
                      })
                    }
                  >
                    <Ionicons
                      name="add-outline"
                      size={18}
                      color={colors.onPrimary}
                    />
                    <Text style={[styles.ctaText, { color: colors.onPrimary }]}>
                      Add item
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.ctaBtn,
                      { backgroundColor: colors.accent },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/shopping/shop-mode',
                        params: { listId: list.id },
                      })
                    }
                  >
                    <Ionicons name="cart-outline" size={17} color="#FFFFFF" />
                    <Text style={[styles.ctaText, { color: '#FFFFFF' }]}>
                      Start shopping
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[
                    styles.reuseBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => void openFrequentModal()}
                >
                  <Ionicons
                    name="repeat-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text style={[styles.reuseText, { color: colors.primary }]}>
                    Quick-add frequently purchased items
                  </Text>
                </TouchableOpacity>

                {list.pendingCheckoutCount > 0 ? (
                  <TouchableOpacity
                    style={[
                      styles.checkoutBannerBtn,
                      { backgroundColor: colors.primaryDark },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/shopping/checkout',
                        params: { listId: list.id },
                      })
                    }
                  >
                    <Ionicons
                      name="receipt-outline"
                      size={17}
                      color="#FFFFFF"
                    />
                    <Text style={styles.checkoutBannerText}>
                      Checkout {list.pendingCheckoutCount} collected item
                      {list.pendingCheckoutCount === 1 ? '' : 's'} →
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {/* Search & Category Filter */}
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name="search-outline"
                size={16}
                color={colors.textMuted}
              />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Search items in this list..."
                placeholderTextColor={colors.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Status Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              {ITEM_FILTERS.map((tab) => {
                const selected = filter === tab.value;
                return (
                  <TouchableOpacity
                    key={tab.value}
                    onPress={() => setFilter(tab.value)}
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
                      {tab.label} ({filterCounts[tab.value]})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {categories.length > 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catChipsRow}
              >
                {categories.map((cat) => {
                  const selected = categoryFilter === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setCategoryFilter(cat)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: selected
                            ? colors.accent
                            : colors.surface,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          {
                            color: selected ? '#FFFFFF' : colors.textSecondary,
                          },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Items List */}
            <View
              style={[
                styles.itemsCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {filteredItems.length === 0 ? (
                <Text
                  style={[styles.emptyItemsText, { color: colors.textSecondary }]}
                >
                  No items match this filter.
                </Text>
              ) : (
                filteredItems.map((item, idx) => {
                  const photoUri = resolveMediaUrl(item.photoUrl);
                  const isBought =
                    item.status === 'Purchased' ||
                    item.status === 'PartiallyPurchased';
                  const displayPrice =
                    isBought && item.actualPrice != null
                      ? item.actualPrice
                      : item.estimatedPrice;
                  const isCheckedOut = Boolean(item.checkoutId);

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.itemRow,
                        idx < filteredItems.length - 1 && {
                          borderBottomColor: colors.border,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        disabled={
                          isViewer || isCheckedOut || updatingItemId === item.id
                        }
                        onPress={() =>
                          void handleStatusChange(
                            item,
                            isBought ? 'Needed' : 'Purchased'
                          )
                        }
                        onLongPress={() => showStatusOptions(item)}
                        style={[
                          styles.statusBox,
                          {
                            borderColor:
                              item.status === 'Purchased'
                                ? colors.primary
                                : item.status === 'PartiallyPurchased'
                                  ? colors.accent
                                  : item.status === 'Unavailable'
                                    ? colors.error
                                    : colors.border,
                            backgroundColor:
                              item.status === 'Purchased'
                                ? colors.primary
                                : item.status === 'PartiallyPurchased'
                                  ? colors.accent
                                  : 'transparent',
                          },
                        ]}
                        accessibilityLabel={`Toggle ${item.name}`}
                      >
                        {updatingItemId === item.id ? (
                          <ActivityIndicator
                            size="small"
                            color={isBought ? '#FFFFFF' : colors.primary}
                          />
                        ) : item.status === 'Purchased' ? (
                          <Ionicons
                            name="checkmark"
                            size={14}
                            color={colors.onPrimary}
                          />
                        ) : item.status === 'PartiallyPurchased' ? (
                          <Ionicons name="remove" size={14} color="#FFFFFF" />
                        ) : item.status === 'Unavailable' ? (
                          <Ionicons
                            name="close"
                            size={14}
                            color={colors.error}
                          />
                        ) : null}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.itemBodyTouch}
                        onPress={() =>
                          router.push({
                            pathname: '/shopping/item-form',
                            params: { listId: list.id, itemId: item.id },
                          })
                        }
                        onLongPress={() => showStatusOptions(item)}
                        activeOpacity={0.75}
                      >
                        {photoUri ? (
                          <Image
                            source={{ uri: photoUri }}
                            style={styles.itemThumb}
                          />
                        ) : (
                          <View
                            style={[
                              styles.itemInitial,
                              { backgroundColor: colors.surfaceSecondary },
                            ]}
                          >
                            <Text
                              style={[
                                styles.itemInitialText,
                                { color: colors.primary },
                              ]}
                            >
                              {item.name.trim().charAt(0).toUpperCase() || '?'}
                            </Text>
                          </View>
                        )}

                        <View style={styles.itemTextCol}>
                          <View style={styles.itemTitleRow}>
                            <Text
                              style={[
                                styles.itemTitle,
                                { color: colors.text },
                                item.status === 'Purchased' && styles.strike,
                              ]}
                              numberOfLines={1}
                            >
                              {item.name}
                            </Text>
                            {item.status === 'PartiallyPurchased' ? (
                              <View
                                style={[
                                  styles.tagPill,
                                  { backgroundColor: colors.surfaceSecondary },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.tagText,
                                    { color: colors.accent },
                                  ]}
                                >
                                  Partial
                                </Text>
                              </View>
                            ) : null}
                            {item.priority === 'High' ? (
                              <View
                                style={[
                                  styles.tagPill,
                                  { backgroundColor: colors.surfaceSecondary },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.tagText,
                                    { color: colors.error },
                                  ]}
                                >
                                  High
                                </Text>
                              </View>
                            ) : null}
                            {isCheckedOut ? (
                              <View
                                style={[
                                  styles.tagPill,
                                  { backgroundColor: colors.surfaceSecondary },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.tagText,
                                    { color: colors.success },
                                  ]}
                                >
                                  Billed
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          <Text
                            style={[
                              styles.itemMeta,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {isBought && item.actualQuantity != null
                              ? `${item.actualQuantity}/${item.quantity}`
                              : item.quantity}{' '}
                            {item.unit} • {item.category} • by{' '}
                            {item.addedByName}
                            {item.purchasedByName
                              ? ` • Bought by ${item.purchasedByName}`
                              : item.assignedShopperName
                                ? ` • ${item.assignedShopperName} buying`
                                : ''}
                          </Text>

                          {item.notes ? (
                            <Text
                              style={[
                                styles.itemNotes,
                                { color: colors.textMuted },
                              ]}
                              numberOfLines={1}
                            >
                              Note: {item.notes}
                            </Text>
                          ) : null}
                        </View>

                        <View style={styles.priceCol}>
                          {displayPrice != null ? (
                            <Text
                              style={[
                                styles.itemPrice,
                                { color: colors.primary },
                              ]}
                            >
                              {formatMoney(displayPrice, currency)}
                            </Text>
                          ) : (
                            <Text
                              style={[
                                styles.itemPriceMuted,
                                { color: colors.textMuted },
                              ]}
                            >
                              —
                            </Text>
                          )}
                          {!isViewer && !isCheckedOut ? (
                            <TouchableOpacity
                              onPress={() => showStatusOptions(item)}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                              <Text
                                style={[
                                  styles.statusHint,
                                  { color: colors.accent },
                                ]}
                              >
                                Status ▾
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </View>

            {/* Checkout History (tap to open full Receipt & Split Breakdown) */}
            {checkouts.length > 0 ? (
              <View style={styles.historySection}>
                <Text
                  style={[
                    styles.sectionLabel,
                    { color: colors.textSecondary },
                  ]}
                >
                  CHECKOUTS & RECEIPTS ({checkouts.length})
                </Text>
                <View
                  style={[
                    styles.itemsCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {checkouts.map((c, idx) => {
                    const receiptUri = resolveMediaUrl(c.receiptPhotoUrl);
                    return (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() =>
                          router.push({
                            pathname: '/shopping/checkout-details',
                            params: { checkoutId: c.id },
                          })
                        }
                        style={[
                          styles.checkoutRow,
                          idx < checkouts.length - 1 && {
                            borderBottomColor: colors.border,
                            borderBottomWidth: StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        {receiptUri ? (
                          <Image
                            source={{ uri: receiptUri }}
                            style={styles.receiptThumb}
                          />
                        ) : (
                          <View
                            style={[
                              styles.itemInitial,
                              { backgroundColor: colors.surfaceSecondary },
                            ]}
                          >
                            <Ionicons
                              name="receipt-outline"
                              size={18}
                              color={colors.accent}
                            />
                          </View>
                        )}
                        <View style={styles.itemTextCol}>
                          <Text
                            style={[styles.itemTitle, { color: colors.text }]}
                          >
                            Paid by {c.paidByName} • {c.splitMethod}
                          </Text>
                          <Text
                            style={[
                              styles.itemMeta,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {formatShortDate(c.checkedOutAt)} • Tap to view
                            receipt & split
                          </Text>
                        </View>
                        <Text
                          style={[styles.itemPrice, { color: colors.primary }]}
                        >
                          {formatMoney(c.finalTotal, currency)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      {/* Frequent Items Quick-Reuse Modal */}
      <Modal
        visible={frequentOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFrequentOpen(false)}
      >
        <View style={styles.modalBackdrop}>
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
                Frequent Items
              </Text>
              <TouchableOpacity onPress={() => setFrequentOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              {loadingFrequent ? (
                <ActivityIndicator color={colors.primary} />
              ) : frequentItems.length === 0 ? (
                <Text
                  style={[styles.emptyItemsText, { color: colors.textSecondary }]}
                >
                  Items you add and buy in this group will appear here for
                  one-tap reuse.
                </Text>
              ) : (
                frequentItems.map((fi) => (
                  <View
                    key={fi.name}
                    style={[
                      styles.freqRow,
                      { borderBottomColor: colors.border },
                    ]}
                  >
                    <View style={styles.itemTextCol}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>
                        {fi.name}
                      </Text>
                      <Text
                        style={[
                          styles.itemMeta,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {fi.defaultQuantity} {fi.unit} • {fi.category}
                        {fi.estimatedPrice != null
                          ? ` • ${formatMoney(fi.estimatedPrice, currency)}`
                          : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.freqAddBtn,
                        { backgroundColor: colors.primary },
                      ]}
                      onPress={() => void quickAddFrequent(fi)}
                      disabled={addingFrequentName === fi.name}
                    >
                      {addingFrequentName === fi.name ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <Text
                          style={[
                            styles.freqAddText,
                            { color: colors.onPrimary },
                          ]}
                        >
                          + Add
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
  },
  errorCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  errorText: {
    fontSize: 13,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryInfo: {
    flex: 1,
    minWidth: 0,
  },
  summaryMeta: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  summaryDesc: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  summaryTotalBox: {
    alignItems: 'flex-end',
  },
  summaryTotalLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  summaryTotalValue: {
    fontSize: 16,
    fontWeight: '900',
    marginTop: 2,
  },
  actualMeta: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '700',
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
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 11,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  liveText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  ctaWrap: {
    gap: 10,
    marginBottom: 14,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ctaBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
  },
  ctaText: {
    fontSize: 14,
    fontWeight: '800',
  },
  reuseBtn: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  reuseText: {
    fontSize: 13,
    fontWeight: '700',
  },
  checkoutBannerBtn: {
    minHeight: 46,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  checkoutBannerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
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
  filterChipsRow: {
    gap: 8,
    paddingBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  catChipsRow: {
    gap: 7,
    paddingBottom: 12,
  },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemsCard: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  emptyItemsText: {
    textAlign: 'center',
    paddingVertical: 26,
    fontSize: 13,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  statusBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBodyTouch: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemThumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  itemInitial: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInitialText: {
    fontSize: 15,
    fontWeight: '900',
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  strike: {
    textDecorationLine: 'line-through',
    opacity: 0.72,
  },
  tagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  itemMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  itemNotes: {
    fontSize: 11,
    marginTop: 2,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '800',
  },
  itemPriceMuted: {
    fontSize: 13,
  },
  statusHint: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  historySection: {
    marginTop: 20,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  checkoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
  },
  receiptThumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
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
    maxHeight: '75%',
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
  modalScroll: {
    maxHeight: 380,
  },
  freqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  freqAddBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
  },
  freqAddText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
