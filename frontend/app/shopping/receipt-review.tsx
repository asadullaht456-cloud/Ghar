import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader } from '../../components/BackHeader';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import {
  CheckoutDraftItem,
  useShoppingCheckout,
} from '../../contexts/ShoppingCheckoutContext';
import { confirmShoppingCheckout, uploadImageToBackend } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { captureImageWithCamera, pickImageFromGallery } from '../../lib/media';
import { computeShoppingSplit } from '../../lib/shoppingSplit';

export default function ReceiptReviewScreen() {
  const { colors, mode } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { draft, setDraft, clearDraft } = useShoppingCheckout();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Tap-to-correct modal state (Screen 21)
  const [editingItem, setEditingItem] = useState<CheckoutDraftItem | null>(
    null
  );
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');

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

  const splitResult = useMemo(() => {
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

  if (!draft) {
    return <Redirect href="/(tabs)/shopping" />;
  }

  const currency = draft.currency || 'PKR';
  const paidByMember = draft.members.find(
    (m) => m.userId === draft.paidByUserId
  );

  async function handlePickReceipt(source: 'camera' | 'gallery') {
    try {
      setError('');
      const img =
        source === 'camera'
          ? await captureImageWithCamera([3, 4])
          : await pickImageFromGallery([3, 4]);
      if (img) {
        setDraft((prev) => (prev ? { ...prev, receiptImage: img } : prev));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not select receipt photo.'
      );
    }
  }

  function openItemCorrection(item: CheckoutDraftItem) {
    setEditingItem(item);
    setEditQty(String(item.quantity));
    setEditPrice(String(item.price));
  }

  function saveItemCorrection() {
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
        items: prev.items.map((item) =>
          item.key === editingItem.key
            ? { ...item, quantity: qty, price }
            : item
        ),
      };
    });
    setEditingItem(null);
  }

  async function handleConfirmCheckout() {
    if (!user || !draft) return;

    if (!splitResult.valid) {
      setError(
        splitResult.error ||
          'Shares do not reconcile with the final total. Go back to Checkout to adjust.'
      );
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      let receiptPhotoUrl: string | null = null;
      if (draft.receiptImage) {
        receiptPhotoUrl = await uploadImageToBackend(
          user,
          draft.receiptImage.uri,
          'receipts',
          draft.receiptImage.mimeType,
          draft.receiptImage.fileName,
          draft.receiptImage.base64
        );
      }

      const result = await confirmShoppingCheckout(
        user,
        draft.groupId,
        draft.listId,
        {
          paidByUserId: draft.paidByUserId,
          deliveryCharge: draft.deliveryCharge,
          taxAmount: draft.taxAmount,
          extraCharges: draft.extraCharges,
          discountAmount: draft.discountAmount,
          splitMethod: draft.splitMethod,
          receiptPhotoUrl,
          notes: draft.notes.trim() || null,
          expenseTitle: `Shopping: ${draft.listName}`,
          markListCompleted: draft.markListCompleted,
          items: includedItems.map((i) => ({
            shoppingItemId: i.shoppingItemId,
            name: i.name,
            quantity: i.quantity,
            unit: i.unit,
            price: i.price,
            beneficiaryUserIds: i.beneficiaryUserIds,
          })),
          allocations: draft.members.map((m) => ({
            userId: m.userId,
            amount:
              draft.splitMethod === 'Custom' ? m.customAmount : undefined,
            percentage:
              draft.splitMethod === 'Percentage' ? m.percentage : undefined,
            quantityWeight:
              draft.splitMethod === 'QuantityBased'
                ? m.quantityWeight
                : undefined,
          })),
        }
      );

      const targetListId = draft.listId;
      clearDraft();

      Alert.alert(
        'Expense Created',
        `Checkout confirmed for ${formatMoney(result.finalTotal, result.currency)} (${result.splitMethod}).`,
        [
          {
            text: 'View List',
            onPress: () =>
              router.replace({
                pathname: '/shopping/[listId]',
                params: { listId: targetListId },
              }),
          },
        ]
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not confirm checkout.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  const summaryBg = mode === 'dark' ? colors.surface : colors.primaryDark;
  const summaryText = mode === 'dark' ? colors.text : '#FFFFFF';
  const summaryMuted = mode === 'dark' ? colors.textSecondary : '#E7D8C7';

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Receipt Review" />}
    >
      <View style={styles.container}>
        {/* Receipt Photo Uploader (Screen 21) */}
        <View
          style={[
            styles.receiptBox,
            {
              borderColor: colors.accent,
              backgroundColor: colors.surface,
            },
          ]}
        >
          {draft.receiptImage ? (
            <Image
              source={{ uri: draft.receiptImage.uri }}
              style={styles.receiptPreview}
              resizeMode="cover"
            />
          ) : (
            <Ionicons
              name="receipt-outline"
              size={26}
              color={colors.accent}
            />
          )}
          <Text style={[styles.receiptLabel, { color: colors.text }]}>
            {draft.receiptImage
              ? 'Receipt attached • Retake or replace'
              : '+ Receipt photo • Retake or upload'}
          </Text>
          <View style={styles.photoRow}>
            <TouchableOpacity
              style={[styles.photoBtn, { backgroundColor: colors.primary }]}
              onPress={() => void handlePickReceipt('camera')}
            >
              <Ionicons
                name="camera-outline"
                size={14}
                color={colors.onPrimary}
              />
              <Text style={[styles.photoBtnText, { color: colors.onPrimary }]}>
                Take Photo
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.photoBtn,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                  borderWidth: 1,
                },
              ]}
              onPress={() => void handlePickReceipt('gallery')}
            >
              <Ionicons
                name="images-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={[styles.photoBtnText, { color: colors.primary }]}>
                Upload Image
              </Text>
            </TouchableOpacity>

            {draft.receiptImage ? (
              <TouchableOpacity
                style={[
                  styles.photoBtn,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 1,
                  },
                ]}
                onPress={() =>
                  setDraft((prev) =>
                    prev ? { ...prev, receiptImage: null } : prev
                  )
                }
              >
                <Ionicons name="trash-outline" size={14} color={colors.error} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Bill Breakdown (Tap items to correct) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {includedItems.map((item, idx) => (
            <TouchableOpacity
              key={item.key}
              onPress={() => openItemCorrection(item)}
              style={[
                styles.lineRow,
                (idx < includedItems.length - 1 ||
                  draft.extraCharges > 0 ||
                  draft.discountAmount > 0) && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  {item.name.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.lineInfo}>
                <Text style={[styles.lineTitle, { color: colors.text }]}>
                  {item.name} ({item.quantity} {item.unit})
                </Text>
                <Text style={[styles.lineSub, { color: colors.textSecondary }]}>
                  tap to correct
                </Text>
              </View>
              <Text style={[styles.lineAmount, { color: colors.primary }]}>
                {formatMoney(item.price, currency)}
              </Text>
            </TouchableOpacity>
          ))}

          {draft.deliveryCharge > 0 ? (
            <View style={styles.lineRow}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  D
                </Text>
              </View>
              <View style={styles.lineInfo}>
                <Text style={[styles.lineTitle, { color: colors.text }]}>
                  Delivery charge
                </Text>
                <Text style={[styles.lineSub, { color: colors.textSecondary }]}>
                  added
                </Text>
              </View>
              <Text style={[styles.lineAmount, { color: colors.primary }]}>
                {formatMoney(draft.deliveryCharge, currency)}
              </Text>
            </View>
          ) : null}

          {draft.taxAmount > 0 ? (
            <View style={styles.lineRow}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  T
                </Text>
              </View>
              <View style={styles.lineInfo}>
                <Text style={[styles.lineTitle, { color: colors.text }]}>
                  Tax
                </Text>
                <Text style={[styles.lineSub, { color: colors.textSecondary }]}>
                  added
                </Text>
              </View>
              <Text style={[styles.lineAmount, { color: colors.primary }]}>
                {formatMoney(draft.taxAmount, currency)}
              </Text>
            </View>
          ) : null}

          {draft.extraCharges > 0 ? (
            <View
              style={[
                styles.lineRow,
                draft.discountAmount > 0 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  E
                </Text>
              </View>
              <View style={styles.lineInfo}>
                <Text style={[styles.lineTitle, { color: colors.text }]}>
                  Other extra charges
                </Text>
                <Text style={[styles.lineSub, { color: colors.textSecondary }]}>
                  added
                </Text>
              </View>
              <Text style={[styles.lineAmount, { color: colors.primary }]}>
                {formatMoney(draft.extraCharges, currency)}
              </Text>
            </View>
          ) : null}

          {draft.discountAmount > 0 ? (
            <View style={styles.lineRow}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.badgeText, { color: colors.primary }]}>
                  %
                </Text>
              </View>
              <View style={styles.lineInfo}>
                <Text style={[styles.lineTitle, { color: colors.text }]}>
                  Discount
                </Text>
                <Text style={[styles.lineSub, { color: colors.textSecondary }]}>
                  applied
                </Text>
              </View>
              <Text style={[styles.lineAmount, { color: colors.success }]}>
                -{formatMoney(draft.discountAmount, currency)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Complete List Toggle */}
        <TouchableOpacity
          onPress={() =>
            setDraft((prev) =>
              prev
                ? { ...prev, markListCompleted: !prev.markListCompleted }
                : prev
            )
          }
          style={[
            styles.toggleRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons
            name={
              draft.markListCompleted ? 'checkbox' : 'square-outline'
            }
            size={20}
            color={colors.primary}
          />
          <Text style={[styles.toggleText, { color: colors.text }]}>
            Mark list completed when all needed items are done
          </Text>
        </TouchableOpacity>

        {/* Final Total Dark Summary Card (Screen 21) */}
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: summaryBg,
              borderColor: colors.border,
              borderWidth: mode === 'dark' ? 1 : 0,
            },
          ]}
        >
          <Text style={[styles.summaryEyebrow, { color: summaryMuted }]}>
            Final total • Paid by {paidByMember?.fullName || 'Member'}
          </Text>
          <Text style={[styles.summaryTotal, { color: summaryText }]}>
            {formatMoney(finalTotal, currency)}
          </Text>
          <Text style={[styles.summaryMeta, { color: summaryMuted }]}>
            {splitResult.valid
              ? `Shares reconcile exactly (${draft.splitMethod} • ${splitResult.shares.length} member${splitResult.shares.length === 1 ? '' : 's'})`
              : splitResult.error || 'Shares need adjustment'}
          </Text>
        </View>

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

        <TouchableOpacity
          style={[
            styles.confirmBtn,
            { backgroundColor: colors.primary },
            (submitting || !splitResult.valid) && styles.disabled,
          ]}
          onPress={() => void handleConfirmCheckout()}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={[styles.confirmText, { color: colors.onPrimary }]}>
              Confirm and create expense
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Tap-to-Correct Modal */}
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
                Correct {editingItem?.name}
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
                  value={editPrice}
                  onChangeText={setEditPrice}
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
              onPress={saveItemCorrection}
            >
              <Text style={[styles.confirmText, { color: colors.onPrimary }]}>
                Update Item Price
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
  receiptBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  receiptPreview: {
    width: 110,
    height: 110,
    borderRadius: 12,
    marginBottom: 8,
  },
  receiptLabel: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    justifyContent: 'center',
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 14,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '900',
  },
  lineInfo: {
    flex: 1,
    minWidth: 0,
  },
  lineTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  lineSub: {
    fontSize: 11,
    marginTop: 1,
  },
  lineAmount: {
    fontSize: 13,
    fontWeight: '800',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  toggleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  summaryCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  summaryEyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryTotal: {
    fontSize: 30,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 4,
  },
  summaryMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
  },
  confirmBtn: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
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
    marginBottom: 16,
  },
});
