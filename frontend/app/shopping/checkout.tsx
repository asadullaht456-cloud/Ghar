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
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader } from '../../components/BackHeader';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import {
  CheckoutDraftItem,
  useShoppingCheckout,
} from '../../contexts/ShoppingCheckoutContext';
import { getGroupMembers, getShoppingListDetails } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import {
  computeShoppingSplit,
  ShoppingSplitMethod,
  SplitCalculationResult,
  SplitMemberDraft,
} from '../../lib/shoppingSplit';

const SPLIT_METHODS: { label: string; value: ShoppingSplitMethod }[] = [
  { label: 'Equal', value: 'Equal' },
  { label: 'Custom', value: 'Custom' },
  { label: 'Percent', value: 'Percentage' },
  { label: 'Item', value: 'ItemBased' },
  { label: 'Quantity', value: 'QuantityBased' },
  { label: 'Selected', value: 'SelectedMembers' },
];

export default function ShoppingCheckoutScreen() {
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, profile } = useAuth();
  const { activeGroup } = useGroups();
  const { draft, setDraft } = useShoppingCheckout();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deliveryText, setDeliveryText] = useState('0');
  const [taxText, setTaxText] = useState('0');
  const [extrasText, setExtrasText] = useState('0');
  const [discountText, setDiscountText] = useState('0');

  // Inline item edit modal
  const [editingItem, setEditingItem] = useState<CheckoutDraftItem | null>(
    null
  );
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');

  // Extra unlisted checkout item modal
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraName, setExtraName] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraUnit, setExtraUnit] = useState('pcs');
  const [extraPrice, setExtraPrice] = useState('');

  const isViewer = activeGroup?.role === 'Viewer';
  const currency = activeGroup?.currency || 'PKR';

  const initDraft = useCallback(async () => {
    if (!user || !activeGroup || !listId) return;

    // Reuse existing draft if returning from Receipt Review for the same list
    if (
      draft &&
      draft.listId === String(listId) &&
      draft.groupId === activeGroup.id
    ) {
      setDeliveryText(draft.deliveryCharge ? String(draft.deliveryCharge) : '');
      setTaxText(draft.taxAmount ? String(draft.taxAmount) : '');
      setExtrasText(draft.extraCharges ? String(draft.extraCharges) : '');
      setDiscountText(draft.discountAmount ? String(draft.discountAmount) : '');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const [details, members] = await Promise.all([
        getShoppingListDetails(user, activeGroup.id, String(listId)),
        getGroupMembers(user, activeGroup.id),
      ]);

      const purchased = details.items.filter(
        (i) =>
          (i.status === 'Purchased' || i.status === 'PartiallyPurchased') &&
          !i.checkoutId
      );

      const allMemberIds = members.map((m) => m.id);
      const count = Math.max(1, members.length);
      const evenPct = Math.floor((10000 / count)) / 100;
      const pctRemainder = Math.round((100 - evenPct * count) * 100) / 100;

      const memberDrafts: SplitMemberDraft[] = members.map((m, idx) => ({
        userId: m.id,
        fullName: m.fullName,
        selected: true,
        customAmount: 0,
        percentage: idx === 0 ? evenPct + pctRemainder : evenPct,
        quantityWeight: 1,
      }));

      const itemDrafts: CheckoutDraftItem[] = purchased.map((item) => ({
        key: item.id,
        shoppingItemId: item.id,
        name: item.name,
        quantity: item.actualQuantity ?? item.quantity,
        unit: item.unit,
        price: item.actualPrice ?? item.estimatedPrice ?? 0,
        included: true,
        beneficiaryUserIds: allMemberIds,
      }));

      const defaultPayer =
        members.find((m) => m.id === profile?.id)?.id ??
        members[0]?.id ??
        '';

      setDraft({
        groupId: activeGroup.id,
        listId: details.list.id,
        listName: details.list.name,
        currency: activeGroup.currency || 'PKR',
        paidByUserId: defaultPayer,
        deliveryCharge: 0,
        taxAmount: 0,
        extraCharges: 0,
        discountAmount: 0,
        notes: '',
        splitMethod: 'Equal',
        markListCompleted: true,
        items: itemDrafts,
        members: memberDrafts,
        receiptImage: null,
      });
      setDeliveryText('');
      setTaxText('');
      setExtrasText('');
      setDiscountText('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not prepare checkout.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, activeGroup, listId, draft, profile?.id, setDraft]);

  useEffect(() => {
    void initDraft();
  }, [initDraft]);

  const includedItems = useMemo(
    () => (draft?.items ?? []).filter((i) => i.included),
    [draft?.items]
  );

  const itemsSubtotal = useMemo(
    () => includedItems.reduce((sum, i) => sum + (Number(i.price) || 0), 0),
    [includedItems]
  );

  const finalTotal = useMemo(() => {
    if (!draft) return 0;
    return (
      Math.round(
        (itemsSubtotal +
          draft.deliveryCharge +
          draft.taxAmount +
          draft.extraCharges -
          draft.discountAmount) *
          100
      ) / 100
    );
  }, [draft, itemsSubtotal]);

  const splitResult = useMemo<SplitCalculationResult>(() => {
    if (!draft) return { valid: false, shares: [] };
    return computeShoppingSplit(
      draft.splitMethod,
      finalTotal,
      includedItems.map((i) => ({
        id: i.key,
        price: i.price,
        beneficiaryUserIds: i.beneficiaryUserIds,
      })),
      draft.members
    );
  }, [draft, finalTotal, includedItems]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  if (isViewer) {
    return (
      <Redirect
        href={{
          pathname: '/shopping/[listId]',
          params: { listId: String(listId) },
        }}
      />
    );
  }

  function updateDelivery(text: string) {
    setDeliveryText(text);
    const val = text.trim() ? Number(text) : 0;
    if (Number.isFinite(val) && val >= 0) {
      setDraft((prev) => (prev ? { ...prev, deliveryCharge: val } : prev));
    }
  }

  function updateTax(text: string) {
    setTaxText(text);
    const val = text.trim() ? Number(text) : 0;
    if (Number.isFinite(val) && val >= 0) {
      setDraft((prev) => (prev ? { ...prev, taxAmount: val } : prev));
    }
  }

  function updateExtras(text: string) {
    setExtrasText(text);
    const val = text.trim() ? Number(text) : 0;
    if (Number.isFinite(val) && val >= 0) {
      setDraft((prev) => (prev ? { ...prev, extraCharges: val } : prev));
    }
  }

  function openEditItem(item: CheckoutDraftItem) {
    setEditingItem(item);
    setEditQty(String(item.quantity));
    setEditPrice(String(item.price));
  }

  function saveEditedItem() {
    if (!editingItem) return;
    const qty = Number(editQty);
    const price = Number(editPrice);
    if (!Number.isFinite(qty) || qty <= 0) {
      Alert.alert('Invalid quantity', 'Enter a quantity greater than zero.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert('Invalid price', 'Price cannot be negative.');
      return;
    }
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((i) =>
          i.key === editingItem.key ? { ...i, quantity: qty, price } : i
        ),
      };
    });
    setEditingItem(null);
  }

  function updateDiscount(text: string) {
    setDiscountText(text);
    const val = text.trim() ? Number(text) : 0;
    if (Number.isFinite(val) && val >= 0) {
      setDraft((prev) => (prev ? { ...prev, discountAmount: val } : prev));
    }
  }

  function toggleItemIncluded(key: string) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.key === key ? { ...item, included: !item.included } : item
        ),
      };
    });
  }

  function toggleItemBeneficiary(itemKey: string, userId: string) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.key !== itemKey) return item;
          const exists = item.beneficiaryUserIds.includes(userId);
          const next = exists
            ? item.beneficiaryUserIds.filter((id) => id !== userId)
            : [...item.beneficiaryUserIds, userId];
          return {
            ...item,
            beneficiaryUserIds: next.length > 0 ? next : [userId],
          };
        }),
      };
    });
  }

  function updateMemberField(
    userId: string,
    patch: Partial<SplitMemberDraft>
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        members: prev.members.map((m) =>
          m.userId === userId ? { ...m, ...patch } : m
        ),
      };
    });
  }

  function handleAddExtraItem() {
    if (!draft) return;
    if (!extraName.trim()) {
      Alert.alert('Name required', 'Enter an item name.');
      return;
    }
    const qty = Number(extraQty);
    const price = Number(extraPrice);
    if (!Number.isFinite(qty) || qty <= 0) {
      Alert.alert('Invalid quantity', 'Quantity must be greater than zero.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert('Invalid price', 'Enter a valid price.');
      return;
    }

    const newItem: CheckoutDraftItem = {
      key: `extra_${Date.now()}`,
      name: extraName.trim(),
      quantity: qty,
      unit: extraUnit.trim() || 'pcs',
      price,
      included: true,
      beneficiaryUserIds: draft.members.map((m) => m.userId),
    };

    setDraft((prev) =>
      prev ? { ...prev, items: [...prev.items, newItem] } : prev
    );
    setExtraModalOpen(false);
    setExtraName('');
    setExtraQty('1');
    setExtraUnit('pcs');
    setExtraPrice('');
  }

  function handleProceedToReceipt() {
    if (!draft) return;
    if (includedItems.length === 0) {
      Alert.alert(
        'No items selected',
        'Include at least one purchased item to check out.'
      );
      return;
    }
    if (finalTotal <= 0) {
      Alert.alert(
        'Invalid total',
        'Final checkout total must be greater than zero.'
      );
      return;
    }
    if (!splitResult.valid) {
      Alert.alert(
        'Check split shares',
        splitResult.error || 'Please adjust member shares so they reconcile.'
      );
      return;
    }

    router.push('/shopping/receipt-review');
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Checkout" />}
    >
      <View style={styles.container}>
        {loading || !draft ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error ? (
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
        ) : (
          <>
            {/* Purchased Items Card (Screen 20) */}
            <View style={styles.sectionHeaderRow}>
              <Text
                style={[styles.sectionLabel, { color: colors.textSecondary }]}
              >
                PURCHASED ITEMS ({includedItems.length})
              </Text>
              <TouchableOpacity onPress={() => setExtraModalOpen(true)}>
                <Text style={[styles.addExtraLink, { color: colors.accent }]}>
                  + Add extra item
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {draft.items.length === 0 ? (
                <Text
                  style={[styles.emptyText, { color: colors.textSecondary }]}
                >
                  No un-billed purchased items found. Add an extra item above or
                  check off items in Shopping Mode.
                </Text>
              ) : (
                draft.items.map((item, idx) => (
                  <View
                    key={item.key}
                    style={[
                      styles.itemRow,
                      idx < draft.items.length - 1 && {
                        borderBottomColor: colors.border,
                        borderBottomWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => toggleItemIncluded(item.key)}
                      style={[
                        styles.checkbox,
                        {
                          borderColor: colors.primary,
                          backgroundColor: item.included
                            ? colors.primary
                            : 'transparent',
                        },
                      ]}
                    >
                      {item.included ? (
                        <Ionicons
                          name="checkmark"
                          size={13}
                          color={colors.onPrimary}
                        />
                      ) : null}
                    </TouchableOpacity>
                    <View style={styles.itemBadge}>
                      <Text
                        style={[
                          styles.itemBadgeText,
                          { color: colors.primary },
                        ]}
                      >
                        {item.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.itemInfo}
                      onPress={() => openEditItem(item)}
                    >
                      <Text
                        style={[
                          styles.itemTitle,
                          { color: colors.text },
                          !item.included && styles.mutedStrike,
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          styles.itemSub,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {item.quantity} {item.unit} • Tap to edit
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => openEditItem(item)}>
                      <Text
                        style={[styles.itemPrice, { color: colors.primary }]}
                      >
                        {formatMoney(item.price, currency)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>

            {/* Delivery, Tax, Extras, Discount & Payer */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.dualRow}>
                <View style={styles.dualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    DELIVERY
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
                    placeholder={`${currency} 0`}
                    placeholderTextColor={colors.textMuted}
                    value={deliveryText}
                    onChangeText={updateDelivery}
                  />
                </View>
                <View style={styles.dualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    TAX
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
                    placeholder={`${currency} 0`}
                    placeholderTextColor={colors.textMuted}
                    value={taxText}
                    onChangeText={updateTax}
                  />
                </View>
              </View>

              <View style={styles.dualRow}>
                <View style={styles.dualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    OTHER CHARGES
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
                    placeholder={`${currency} 0`}
                    placeholderTextColor={colors.textMuted}
                    value={extrasText}
                    onChangeText={updateExtras}
                  />
                </View>
                <View style={styles.dualCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    DISCOUNT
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
                    placeholder={`${currency} 0`}
                    placeholderTextColor={colors.textMuted}
                    value={discountText}
                    onChangeText={updateDiscount}
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                PAID BY
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {draft.members.map((m) => {
                  const selected = draft.paidByUserId === m.userId;
                  return (
                    <TouchableOpacity
                      key={m.userId}
                      onPress={() =>
                        setDraft((prev) =>
                          prev ? { ...prev, paidByUserId: m.userId } : prev
                        )
                      }
                      style={[
                        styles.chip,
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
                          styles.chipText,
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
                NOTES (OPTIONAL)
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
                placeholder="Store name or trip note..."
                placeholderTextColor={colors.textMuted}
                value={draft.notes}
                onChangeText={(text) =>
                  setDraft((prev) => (prev ? { ...prev, notes: text } : prev))
                }
                maxLength={500}
              />
            </View>

            {/* Split Method Pills (Screen 20: all 6 methods) */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              SPLIT METHOD
            </Text>
            <View style={styles.methodWrap}>
              {SPLIT_METHODS.map((method) => {
                const selected = draft.splitMethod === method.value;
                return (
                  <TouchableOpacity
                    key={method.value}
                    onPress={() =>
                      setDraft((prev) =>
                        prev ? { ...prev, splitMethod: method.value } : prev
                      )
                    }
                    style={[
                      styles.methodChip,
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
                        styles.chipText,
                        {
                          color: selected
                            ? colors.onPrimary
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {method.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Method-Specific Controls */}
            {draft.splitMethod === 'ItemBased' && includedItems.length > 0 ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.helperHead, { color: colors.textSecondary }]}
                >
                  ASSIGN BENEFICIARIES PER ITEM
                </Text>
                {includedItems.map((item) => (
                  <View key={item.key} style={styles.itemAllocBlock}>
                    <View style={styles.itemAllocHeader}>
                      <Text
                        style={[styles.itemTitle, { color: colors.text }]}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[styles.itemPrice, { color: colors.primary }]}
                      >
                        {formatMoney(item.price, currency)}
                      </Text>
                    </View>
                    <View style={styles.beneficiaryRow}>
                      {draft.members.map((m) => {
                        const active = item.beneficiaryUserIds.includes(
                          m.userId
                        );
                        return (
                          <TouchableOpacity
                            key={m.userId}
                            onPress={() =>
                              toggleItemBeneficiary(item.key, m.userId)
                            }
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: active
                                  ? colors.accent
                                  : colors.background,
                                borderColor: active
                                  ? colors.accent
                                  : colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniChipText,
                                {
                                  color: active
                                    ? '#FFFFFF'
                                    : colors.textSecondary,
                                },
                              ]}
                            >
                              {m.fullName.split(' ')[0]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Member Shares Preview & Inputs */}
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
              MEMBER SHARES ({formatMoney(finalTotal, currency)})
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {draft.members.map((member, idx) => {
                const share = splitResult.shares.find(
                  (s) => s.userId === member.userId
                );

                return (
                  <View
                    key={member.userId}
                    style={[
                      styles.memberShareRow,
                      idx < draft.members.length - 1 && {
                        borderBottomColor: colors.border,
                        borderBottomWidth: StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    {draft.splitMethod === 'SelectedMembers' ? (
                      <TouchableOpacity
                        onPress={() =>
                          updateMemberField(member.userId, {
                            selected: !member.selected,
                          })
                        }
                        style={[
                          styles.checkbox,
                          {
                            borderColor: colors.primary,
                            backgroundColor: member.selected
                              ? colors.primary
                              : 'transparent',
                          },
                        ]}
                      >
                        {member.selected ? (
                          <Ionicons
                            name="checkmark"
                            size={13}
                            color={colors.onPrimary}
                          />
                        ) : null}
                      </TouchableOpacity>
                    ) : null}

                    <View
                      style={[
                        styles.memberBadge,
                        { backgroundColor: colors.surfaceSecondary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.memberBadgeText,
                          { color: colors.primary },
                        ]}
                      >
                        {member.fullName.charAt(0).toUpperCase()}
                      </Text>
                    </View>

                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>
                        {member.fullName}
                      </Text>
                      <Text
                        style={[
                          styles.itemSub,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {draft.splitMethod === 'Equal'
                          ? 'equal share'
                          : draft.splitMethod === 'SelectedMembers'
                            ? member.selected
                              ? 'included'
                              : 'excluded'
                            : draft.splitMethod === 'Custom'
                              ? 'custom amount'
                              : draft.splitMethod === 'Percentage'
                                ? '% share'
                                : draft.splitMethod === 'QuantityBased'
                                  ? 'quantity weight'
                                  : 'item share'}
                      </Text>
                    </View>

                    {draft.splitMethod === 'Custom' ? (
                      <TextInput
                        style={[
                          styles.inlineNumInput,
                          {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                            color: colors.text,
                          },
                        ]}
                        keyboardType="decimal-pad"
                        value={
                          member.customAmount ? String(member.customAmount) : ''
                        }
                        placeholder="0.00"
                        placeholderTextColor={colors.textMuted}
                        onChangeText={(t) =>
                          updateMemberField(member.userId, {
                            customAmount: t.trim() ? Number(t) || 0 : 0,
                          })
                        }
                      />
                    ) : draft.splitMethod === 'Percentage' ? (
                      <View style={styles.inlineValWrap}>
                        <TextInput
                          style={[
                            styles.inlineNumInput,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.border,
                              color: colors.text,
                            },
                          ]}
                          keyboardType="decimal-pad"
                          value={
                            member.percentage ? String(member.percentage) : ''
                          }
                          placeholder="0%"
                          placeholderTextColor={colors.textMuted}
                          onChangeText={(t) =>
                            updateMemberField(member.userId, {
                              percentage: t.trim() ? Number(t) || 0 : 0,
                            })
                          }
                        />
                        <Text
                          style={[
                            styles.computedSub,
                            { color: colors.primary },
                          ]}
                        >
                          {formatMoney(share?.amount ?? 0, currency)}
                        </Text>
                      </View>
                    ) : draft.splitMethod === 'QuantityBased' ? (
                      <View style={styles.inlineValWrap}>
                        <TextInput
                          style={[
                            styles.inlineNumInput,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.border,
                              color: colors.text,
                            },
                          ]}
                          keyboardType="decimal-pad"
                          value={
                            member.quantityWeight
                              ? String(member.quantityWeight)
                              : ''
                          }
                          placeholder="0"
                          placeholderTextColor={colors.textMuted}
                          onChangeText={(t) =>
                            updateMemberField(member.userId, {
                              quantityWeight: t.trim() ? Number(t) || 0 : 0,
                            })
                          }
                        />
                        <Text
                          style={[
                            styles.computedSub,
                            { color: colors.primary },
                          ]}
                        >
                          {formatMoney(share?.amount ?? 0, currency)}
                        </Text>
                      </View>
                    ) : (
                      <Text
                        style={[styles.itemPrice, { color: colors.primary }]}
                      >
                        {formatMoney(share?.amount ?? 0, currency)}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>

            {!splitResult.valid && splitResult.error ? (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.errorText, { color: colors.error }]}>
                  {splitResult.error}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary },
              ]}
              onPress={handleProceedToReceipt}
            >
              <Ionicons
                name="document-text-outline"
                size={18}
                color={colors.onPrimary}
              />
              <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                Attach receipt & review
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Add Extra Item Modal */}
      <Modal
        visible={extraModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setExtraModalOpen(false)}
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
                Add Extra Checkout Item
              </Text>
              <TouchableOpacity onPress={() => setExtraModalOpen(false)}>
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
                placeholder="e.g. Shopping bags"
                placeholderTextColor={colors.textMuted}
                value={extraName}
                onChangeText={setExtraName}
              />

              <View style={styles.dualRow}>
                <View style={styles.dualCol}>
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
                    value={extraQty}
                    onChangeText={setExtraQty}
                  />
                </View>

                <View style={styles.dualCol}>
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
                    value={extraUnit}
                    onChangeText={setExtraUnit}
                  />
                </View>
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                PRICE ({currency}) *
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
                value={extraPrice}
                onChangeText={setExtraPrice}
              />

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddExtraItem}
              >
                <Text
                  style={[styles.primaryBtnText, { color: colors.onPrimary }]}
                >
                  Add to Checkout
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Inline Item Edit Modal */}
      <Modal
        visible={Boolean(editingItem)}
        animationType="slide"
        transparent
        onRequestClose={() => setEditingItem(null)}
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
                Edit {editingItem?.name}
              </Text>
              <TouchableOpacity onPress={() => setEditingItem(null)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.dualRow}>
              <View style={styles.dualCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  QUANTITY ({editingItem?.unit})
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
                  value={editQty}
                  onChangeText={setEditQty}
                />
              </View>
              <View style={styles.dualCol}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  PRICE ({currency})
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
                  value={editPrice}
                  onChangeText={setEditPrice}
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={saveEditedItem}
            >
              <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                Save Item Price
              </Text>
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
    maxWidth: 500,
    alignSelf: 'center',
    paddingBottom: 24,
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  addExtraLink: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 14,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBadge: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#EDE3D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBadgeText: {
    fontSize: 14,
    fontWeight: '900',
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  mutedStrike: {
    textDecorationLine: 'line-through',
    opacity: 0.55,
  },
  itemSub: {
    fontSize: 12,
    marginTop: 1,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '800',
  },
  dualRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dualCol: {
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
    marginBottom: 14,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 14,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  methodWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  methodChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  helperHead: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.0,
    marginBottom: 10,
  },
  itemAllocBlock: {
    marginBottom: 12,
  },
  itemAllocHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  beneficiaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  memberShareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  memberBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberBadgeText: {
    fontSize: 14,
    fontWeight: '900',
  },
  inlineValWrap: {
    alignItems: 'flex-end',
    gap: 3,
  },
  inlineNumInput: {
    width: 82,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 13,
    textAlign: 'right',
    fontWeight: '700',
  },
  computedSub: {
    fontSize: 11,
    fontWeight: '800',
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 15,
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
