import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
  getShoppingListDetails,
  ShoppingItemRecord,
  ShoppingListDetailsResponse,
  updateShoppingItem,
} from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { resolveMediaUrl } from '../../lib/media';

type ModeFilter = 'All' | 'Remaining' | 'Completed';

export default function ShoppingModeScreen() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { activeGroup } = useGroups();
  const { shoppingSyncVersion } = useNotifications();

  const [details, setDetails] = useState<ShoppingListDetailsResponse | null>(
    null
  );
  const [filter, setFilter] = useState<ModeFilter>('All');
  const [loading, setLoading] = useState(true);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [actualQtyInput, setActualQtyInput] = useState('');
  const [actualPriceInput, setActualPriceInput] = useState('');
  const [shoppingNoteInput, setShoppingNoteInput] = useState('');
  const [error, setError] = useState('');

  // Unplanned purchase modal
  const [unplannedOpen, setUnplannedOpen] = useState(false);
  const [unplannedName, setUnplannedName] = useState('');
  const [unplannedQty, setUnplannedQty] = useState('1');
  const [unplannedUnit, setUnplannedUnit] = useState('pcs');
  const [unplannedPrice, setUnplannedPrice] = useState('');
  const [addingUnplanned, setAddingUnplanned] = useState(false);

  const isViewer = activeGroup?.role === 'Viewer';
  const currency = activeGroup?.currency || 'PKR';

  const selectItemForEdit = useCallback((item: ShoppingItemRecord | null) => {
    if (!item) {
      setSelectedItemId(null);
      setActualQtyInput('');
      setActualPriceInput('');
      setShoppingNoteInput('');
      return;
    }
    setSelectedItemId(item.id);
    setActualQtyInput(String(item.actualQuantity ?? item.quantity ?? 1));
    const basePrice = item.actualPrice ?? item.estimatedPrice;
    setActualPriceInput(basePrice != null ? String(basePrice) : '');
    setShoppingNoteInput(item.notes ?? '');
  }, []);

  const loadList = useCallback(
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

        const activeItems = res.items.filter(
          (i) => i.status !== 'NotNeeded' && !i.checkoutId
        );
        if (!selectedItemId && activeItems.length > 0) {
          const firstNeeded =
            activeItems.find((i) => i.status === 'Needed') ?? activeItems[0];
          selectItemForEdit(firstNeeded);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not load shopping list.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, activeGroup, listId, selectedItemId, selectItemForEdit]
  );

  // Instant SignalR sync if another member updates the list
  useEffect(() => {
    if (shoppingSyncVersion > 0) {
      void loadList(true);
    }
  }, [shoppingSyncVersion, loadList]);

  useFocusEffect(
    useCallback(() => {
      void loadList(false);
    }, [loadList])
  );

  const shoppableItems = useMemo(
    () =>
      (details?.items ?? []).filter(
        (i) => i.status !== 'NotNeeded' && !i.checkoutId
      ),
    [details]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'Remaining') {
      return shoppableItems.filter(
        (i) => i.status === 'Needed' || i.status === 'PartiallyPurchased'
      );
    }
    if (filter === 'Completed') {
      return shoppableItems.filter(
        (i) =>
          i.status === 'Purchased' ||
          i.status === 'PartiallyPurchased' ||
          i.status === 'Unavailable'
      );
    }
    return shoppableItems;
  }, [shoppableItems, filter]);

  const selectedItem = useMemo(
    () => shoppableItems.find((i) => i.id === selectedItemId) ?? null,
    [shoppableItems, selectedItemId]
  );

  const collectedItems = useMemo(
    () =>
      shoppableItems.filter(
        (i) =>
          i.status === 'Purchased' || i.status === 'PartiallyPurchased'
      ),
    [shoppableItems]
  );

  const collectedCount = collectedItems.length;

  const runningTotal = useMemo(
    () =>
      collectedItems.reduce(
        (sum, i) => sum + (i.actualPrice ?? i.estimatedPrice ?? 0),
        0
      ),
    [collectedItems]
  );

  const estimatedTotal = useMemo(
    () => shoppableItems.reduce((sum, i) => sum + (i.estimatedPrice ?? 0), 0),
    [shoppableItems]
  );

  const progressPercent = useMemo(() => {
    if (shoppableItems.length === 0) return 0;
    return Math.round((collectedCount * 100) / shoppableItems.length);
  }, [collectedCount, shoppableItems.length]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  async function togglePurchased(item: ShoppingItemRecord) {
    if (!user || !activeGroup || !listId || isViewer) return;

    const currentlyBought =
      item.status === 'Purchased' || item.status === 'PartiallyPurchased';
    const nextStatus = currentlyBought ? 'Needed' : 'Purchased';
    const useEditedValues = selectedItem?.id === item.id;
    const qtyNum = useEditedValues ? Number(actualQtyInput) : NaN;
    const priceNum = useEditedValues ? Number(actualPriceInput) : NaN;

    const nextActualQty =
      Number.isFinite(qtyNum) && qtyNum > 0
        ? qtyNum
        : item.actualQuantity ?? item.quantity;
    const nextActualPrice =
      useEditedValues &&
      actualPriceInput.trim() &&
      Number.isFinite(priceNum) &&
      priceNum >= 0
        ? priceNum
        : item.actualPrice ?? item.estimatedPrice ?? 0;

    try {
      setSavingItemId(item.id);
      setError('');
      await updateShoppingItem(
        user,
        activeGroup.id,
        String(listId),
        item.id,
        {
          status: nextStatus,
          actualQuantity: nextActualQty,
          actualPrice: nextActualPrice,
          notes: useEditedValues ? shoppingNoteInput.trim() || null : undefined,
        }
      );
      await loadList(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update item status.'
      );
    } finally {
      setSavingItemId(null);
    }
  }

  async function saveSelectedValues(
    targetStatus?: 'Purchased' | 'PartiallyPurchased'
  ) {
    if (!user || !activeGroup || !listId || !selectedItem || isViewer) return;

    const qty = Number(actualQtyInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Actual quantity must be greater than zero.');
      return;
    }

    const price = actualPriceInput.trim() ? Number(actualPriceInput) : 0;
    if (!Number.isFinite(price) || price < 0) {
      setError('Actual price cannot be negative.');
      return;
    }

    try {
      setSavingItemId(selectedItem.id);
      setError('');
      await updateShoppingItem(
        user,
        activeGroup.id,
        String(listId),
        selectedItem.id,
        {
          actualQuantity: qty,
          actualPrice: price,
          notes: shoppingNoteInput.trim() || '',
          status: targetStatus ?? selectedItem.status,
        }
      );
      await loadList(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save actuals.');
    } finally {
      setSavingItemId(null);
    }
  }

  async function markSelectedUnavailable() {
    if (!user || !activeGroup || !listId || !selectedItem || isViewer) return;
    try {
      setSavingItemId(selectedItem.id);
      setError('');
      await updateShoppingItem(
        user,
        activeGroup.id,
        String(listId),
        selectedItem.id,
        {
          status: 'Unavailable',
          notes: shoppingNoteInput.trim() || '',
        }
      );
      await loadList(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not mark unavailable.'
      );
    } finally {
      setSavingItemId(null);
    }
  }

  async function handleAddUnplanned() {
    if (!user || !activeGroup || !listId || isViewer) return;
    if (!unplannedName.trim()) {
      Alert.alert('Item name required', 'Enter the unplanned item name.');
      return;
    }

    const qty = Number(unplannedQty);
    const price = unplannedPrice.trim() ? Number(unplannedPrice) : 0;
    if (!Number.isFinite(qty) || qty <= 0) {
      Alert.alert('Invalid quantity', 'Enter a quantity greater than zero.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert('Invalid price', 'Enter a valid price (0 or more).');
      return;
    }

    try {
      setAddingUnplanned(true);
      await addShoppingItem(user, activeGroup.id, String(listId), {
        name: unplannedName.trim(),
        quantity: qty,
        actualQuantity: qty,
        unit: unplannedUnit.trim() || 'pcs',
        estimatedPrice: price,
        actualPrice: price,
        status: 'Purchased',
        isUnplanned: true,
        category: 'Other',
        priority: 'Normal',
      });
      setUnplannedOpen(false);
      setUnplannedName('');
      setUnplannedQty('1');
      setUnplannedUnit('pcs');
      setUnplannedPrice('');
      await loadList(true);
    } catch (err) {
      Alert.alert(
        'Could not add item',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setAddingUnplanned(false);
    }
  }

  function goToCheckout() {
    if (collectedCount === 0) {
      Alert.alert(
        'No purchased items',
        'Check off at least one purchased or partial item before going to checkout.'
      );
      return;
    }
    router.push({
      pathname: '/shopping/checkout',
      params: { listId: String(listId) },
    });
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Shopping Mode" />}
    >
      <View style={styles.container}>
        {loading && !details ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <>
            {/* Progress & Running Total Card */}
            <View
              style={[
                styles.progressCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.progressHeader}>
                <Text style={[styles.progressTitle, { color: colors.text }]}>
                  {collectedCount} of {shoppableItems.length} collected
                </Text>
                <Text
                  style={[styles.progressPct, { color: colors.textSecondary }]}
                >
                  {progressPercent}%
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
                      width: `${Math.min(100, progressPercent)}%`,
                      backgroundColor: colors.accent,
                    },
                  ]}
                />
              </View>

              <View style={styles.totalsRow}>
                <Text style={[styles.totalText, { color: colors.primary }]}>
                  Running total: {formatMoney(runningTotal, currency)}
                </Text>
                <Text style={[styles.estText, { color: colors.textSecondary }]}>
                  Est: {formatMoney(estimatedTotal, currency)}
                </Text>
              </View>
            </View>

            {/* Remaining / Completed Filter */}
            <View style={styles.filterRow}>
              {(['All', 'Remaining', 'Completed'] as ModeFilter[]).map((tab) => {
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
              })}
            </View>

            {/* Checklist Card with Item Photos */}
            <View
              style={[
                styles.checklistCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {visibleItems.length === 0 ? (
                <Text
                  style={[styles.emptyText, { color: colors.textSecondary }]}
                >
                  No items in {filter.toLowerCase()}.
                </Text>
              ) : (
                visibleItems.map((item, idx) => {
                  const checked = item.status === 'Purchased';
                  const partial = item.status === 'PartiallyPurchased';
                  const unavailable = item.status === 'Unavailable';
                  const isSelected = selectedItem?.id === item.id;
                  const price = item.actualPrice ?? item.estimatedPrice;
                  const photoUri = resolveMediaUrl(item.photoUrl);

                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.checkRow,
                        isSelected && {
                          backgroundColor: colors.surfaceSecondary,
                        },
                        idx < visibleItems.length - 1 && {
                          borderBottomColor: colors.border,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        disabled={isViewer || savingItemId === item.id}
                        onPress={() => void togglePurchased(item)}
                        style={[
                          styles.checkbox,
                          {
                            borderColor: unavailable
                              ? colors.error
                              : partial
                                ? colors.accent
                                : colors.primary,
                            backgroundColor: checked
                              ? colors.primary
                              : partial
                                ? colors.accent
                                : 'transparent',
                          },
                        ]}
                      >
                        {savingItemId === item.id ? (
                          <ActivityIndicator
                            size="small"
                            color={
                              checked || partial ? '#FFFFFF' : colors.primary
                            }
                          />
                        ) : checked ? (
                          <Ionicons
                            name="checkmark"
                            size={14}
                            color={colors.onPrimary}
                          />
                        ) : partial ? (
                          <Ionicons name="remove" size={14} color="#FFFFFF" />
                        ) : unavailable ? (
                          <Ionicons
                            name="close"
                            size={14}
                            color={colors.error}
                          />
                        ) : null}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.checkRowBody}
                        onPress={() => selectItemForEdit(item)}
                      >
                        {photoUri ? (
                          <Image
                            source={{ uri: photoUri }}
                            style={styles.itemThumb}
                          />
                        ) : null}

                        <View style={styles.checkNameCol}>
                          <Text
                            style={[
                              styles.checkItemName,
                              { color: colors.text },
                              checked && styles.strike,
                            ]}
                            numberOfLines={1}
                          >
                            {item.name}{' '}
                            <Text style={{ color: colors.textSecondary }}>
                              {item.actualQuantity ?? item.quantity} {item.unit}
                            </Text>
                          </Text>
                          {partial ? (
                            <Text
                              style={[
                                styles.statusBadge,
                                { color: colors.accent },
                              ]}
                            >
                              Partially purchased ({item.actualQuantity ?? 0} of{' '}
                              {item.quantity} {item.unit})
                            </Text>
                          ) : unavailable ? (
                            <Text
                              style={[
                                styles.statusBadge,
                                { color: colors.error },
                              ]}
                            >
                              Marked unavailable
                            </Text>
                          ) : item.isUnplanned ? (
                            <Text
                              style={[
                                styles.statusBadge,
                                { color: colors.accent },
                              ]}
                            >
                              Unplanned purchase
                            </Text>
                          ) : null}
                        </View>

                        <Text
                          style={[styles.checkPrice, { color: colors.primary }]}
                        >
                          {price != null ? formatMoney(price, currency) : '—'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </View>

            {/* Selected Item Actual Quantity, Actual Price & Shopping Notes */}
            {!isViewer && selectedItem ? (
              <View
                style={[
                  styles.editorCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View style={styles.editorHeader}>
                  <Text style={[styles.editorTitle, { color: colors.text }]}>
                    {selectedItem.name}
                  </Text>
                  <TouchableOpacity
                    onPress={() => void saveSelectedValues('Purchased')}
                    disabled={savingItemId === selectedItem.id}
                  >
                    <Text style={[styles.applyLink, { color: colors.accent }]}>
                      Save & Check Off
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.actualsRow}>
                  <View style={styles.actualCol}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      ACTUAL QUANTITY ({selectedItem.unit})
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
                      keyboardType="decimal-pad"
                      value={actualQtyInput}
                      onChangeText={setActualQtyInput}
                      placeholder={String(selectedItem.quantity)}
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>

                  <View style={styles.actualCol}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>
                      ACTUAL PRICE ({currency})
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
                      keyboardType="decimal-pad"
                      value={actualPriceInput}
                      onChangeText={setActualPriceInput}
                      placeholder={`${currency} 0`}
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>

                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  SHOPPING NOTE (OPTIONAL)
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                      marginBottom: 0,
                    },
                  ]}
                  value={shoppingNoteInput}
                  onChangeText={setShoppingNoteInput}
                  placeholder="e.g. Only small pack available..."
                  placeholderTextColor={colors.textMuted}
                  maxLength={500}
                />
              </View>
            ) : null}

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

            {/* Action Buttons */}
            {!isViewer ? (
              <>
                <View style={styles.secondaryRow}>
                  <TouchableOpacity
                    style={[
                      styles.outlineBtn,
                      {
                        borderColor: colors.accent,
                        backgroundColor: 'transparent',
                      },
                    ]}
                    onPress={() => void saveSelectedValues('PartiallyPurchased')}
                    disabled={!selectedItem || savingItemId !== null}
                  >
                    <Text
                      style={[styles.outlineText, { color: colors.accent }]}
                    >
                      Partial
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.outlineBtn,
                      {
                        borderColor: colors.primary,
                        backgroundColor: 'transparent',
                      },
                    ]}
                    onPress={() => void markSelectedUnavailable()}
                    disabled={!selectedItem || savingItemId !== null}
                  >
                    <Text
                      style={[styles.outlineText, { color: colors.primary }]}
                    >
                      Unavailable
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.outlineBtn,
                      {
                        borderColor: colors.primary,
                        backgroundColor: 'transparent',
                      },
                    ]}
                    onPress={() => setUnplannedOpen(true)}
                  >
                    <Text
                      style={[styles.outlineText, { color: colors.primary }]}
                    >
                      + Unplanned
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[
                    styles.checkoutBtn,
                    { backgroundColor: colors.primary },
                  ]}
                  onPress={goToCheckout}
                >
                  <Ionicons
                    name="receipt-outline"
                    size={18}
                    color={colors.onPrimary}
                  />
                  <Text
                    style={[styles.checkoutText, { color: colors.onPrimary }]}
                  >
                    Go to checkout ({collectedCount} •{' '}
                    {formatMoney(runningTotal, currency)})
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}
          </>
        )}
      </View>

      {/* Add Unplanned Purchase Modal */}
      <Modal
        visible={unplannedOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setUnplannedOpen(false)}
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
                Add Unplanned Purchase
              </Text>
              <TouchableOpacity onPress={() => setUnplannedOpen(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                ITEM NAME *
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
                placeholder="e.g. Fresh Bread"
                placeholderTextColor={colors.textMuted}
                value={unplannedName}
                onChangeText={setUnplannedName}
              />

              <View style={styles.actualsRow}>
                <View style={styles.actualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    QUANTITY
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
                    keyboardType="decimal-pad"
                    value={unplannedQty}
                    onChangeText={setUnplannedQty}
                  />
                </View>

                <View style={styles.actualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    UNIT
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
                    value={unplannedUnit}
                    onChangeText={setUnplannedUnit}
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                ACTUAL PRICE ({currency})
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
                keyboardType="decimal-pad"
                placeholder={`0.00 ${currency}`}
                placeholderTextColor={colors.textMuted}
                value={unplannedPrice}
                onChangeText={setUnplannedPrice}
              />

              <TouchableOpacity
                style={[
                  styles.checkoutBtn,
                  { backgroundColor: colors.primary },
                  addingUnplanned && styles.disabled,
                ]}
                onPress={() => void handleAddUnplanned()}
                disabled={addingUnplanned}
              >
                {addingUnplanned ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text
                    style={[styles.checkoutText, { color: colors.onPrimary }]}
                  >
                    Add as Purchased
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  progressCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  progressPct: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '800',
  },
  estText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterChip: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  checklistCard: {
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 14,
  },
  emptyText: {
    textAlign: 'center',
    padding: 24,
    fontSize: 13,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkRowBody: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  checkNameCol: {
    flex: 1,
    minWidth: 0,
  },
  checkItemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  strike: {
    textDecorationLine: 'line-through',
    opacity: 0.72,
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  checkPrice: {
    fontSize: 13,
    fontWeight: '800',
  },
  editorCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 14,
  },
  editorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  editorTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  applyLink: {
    fontSize: 12,
    fontWeight: '800',
  },
  actualsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actualCol: {
    flex: 1,
    minWidth: 0,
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
    marginBottom: 10,
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 13,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  outlineBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  outlineText: {
    fontSize: 13,
    fontWeight: '800',
  },
  checkoutBtn: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  checkoutText: {
    fontSize: 15,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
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
    maxHeight: '80%',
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
});
