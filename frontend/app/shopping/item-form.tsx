import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { BackHeader } from '../../components/BackHeader';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import {
  addShoppingItem,
  deleteShoppingItem,
  FrequentShoppingItem,
  getFrequentShoppingItems,
  getGroupMembers,
  getShoppingListDetails,
  GroupMember,
  ShoppingItemPriority,
  ShoppingItemStatus,
  updateShoppingItem,
  uploadImageToBackend,
} from '../../lib/api';
import {
  dateOffsetIso,
  parseDateInputToUtcIso,
  toIsoDateInput,
} from '../../lib/format';
import {
  captureImageWithCamera,
  PickedImage,
  pickImageFromGallery,
  resolveMediaUrl,
} from '../../lib/media';

const UNIT_PRESETS = ['pcs', 'kg', 'g', 'L', 'ml', 'dozen', 'pack'] as const;
const CATEGORY_PRESETS = [
  'Dairy',
  'Produce',
  'Pantry',
  'Meat',
  'Bakery',
  'Household',
  'Snacks',
  'Other',
] as const;
const PRIORITIES: ShoppingItemPriority[] = ['Normal', 'High', 'Low'];
const STATUSES: { label: string; value: ShoppingItemStatus }[] = [
  { label: 'Needed', value: 'Needed' },
  { label: 'Purchased', value: 'Purchased' },
  { label: 'Partial', value: 'PartiallyPurchased' },
  { label: 'Unavailable', value: 'Unavailable' },
  { label: 'Not needed', value: 'NotNeeded' },
];

export default function ShoppingItemFormScreen() {
  const { listId, itemId } = useLocalSearchParams<{
    listId: string;
    itemId?: string;
  }>();
  const isEdit = Boolean(itemId);

  const { colors } = useAppTheme();
  const { user } = useAuth();
  const { activeGroup } = useGroups();

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [frequentItems, setFrequentItems] = useState<FrequentShoppingItem[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isCheckedOut, setIsCheckedOut] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [category, setCategory] = useState('Dairy');
  const [priority, setPriority] = useState<ShoppingItemPriority>('Normal');
  const [status, setStatus] = useState<ShoppingItemStatus>('Needed');
  const [assignedShopperId, setAssignedShopperId] = useState<string | null>(
    null
  );
  const [dueDateInput, setDueDateInput] = useState('');
  const [notes, setNotes] = useState('');

  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [pickedPhoto, setPickedPhoto] = useState<PickedImage | null>(null);
  const [clearPhoto, setClearPhoto] = useState(false);

  const isViewer = activeGroup?.role === 'Viewer';
  const currency = activeGroup?.currency || 'PKR';

  const loadInitial = useCallback(async () => {
    if (!user || !activeGroup || !listId) return;

    try {
      setLoading(true);
      setError('');
      const [memberList, freqList] = await Promise.all([
        getGroupMembers(user, activeGroup.id),
        !itemId
          ? getFrequentShoppingItems(user, activeGroup.id).catch(() => [])
          : Promise.resolve([]),
      ]);
      setMembers(memberList);
      setFrequentItems(freqList);

      if (itemId) {
        const details = await getShoppingListDetails(
          user,
          activeGroup.id,
          String(listId)
        );
        const found = details.items.find((i) => i.id === String(itemId));
        if (!found) {
          setError('Shopping item not found.');
          return;
        }
        setName(found.name);
        setDescription(found.description ?? '');
        setQuantity(String(found.quantity));
        setUnit(found.unit || 'pcs');
        setEstimatedPrice(
          found.estimatedPrice != null ? String(found.estimatedPrice) : ''
        );
        setCategory(found.category || 'Other');
        setPriority(found.priority);
        setStatus(found.status);
        setAssignedShopperId(found.assignedShopperUserId ?? null);
        setDueDateInput(toIsoDateInput(found.dueDate));
        setNotes(found.notes ?? '');
        setExistingPhotoUrl(found.photoUrl ?? null);
        setIsCheckedOut(Boolean(found.checkoutId));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load item details.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, activeGroup, listId, itemId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  const readOnly = isViewer || isCheckedOut;
  const previewPhotoUri = clearPhoto
    ? null
    : pickedPhoto?.uri ?? resolveMediaUrl(existingPhotoUrl);

  async function handlePickPhoto(source: 'camera' | 'gallery') {
    if (readOnly) return;
    try {
      setError('');
      const image =
        source === 'camera'
          ? await captureImageWithCamera([1, 1])
          : await pickImageFromGallery([1, 1]);
      if (image) {
        setPickedPhoto(image);
        setClearPhoto(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not select item photo.'
      );
    }
  }

  async function handleSave() {
    if (!user || !activeGroup || !listId || readOnly) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Item name is required.');
      return;
    }

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }

    let parsedEst: number | null = null;
    if (estimatedPrice.trim()) {
      parsedEst = Number(estimatedPrice);
      if (!Number.isFinite(parsedEst) || parsedEst < 0) {
        setError('Estimated price must be zero or greater.');
        return;
      }
    }

    let dueDateIso: string | null = null;
    try {
      dueDateIso = parseDateInputToUtcIso(dueDateInput);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid due date.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      let photoUrl: string | null | undefined = existingPhotoUrl;
      if (pickedPhoto) {
        photoUrl = await uploadImageToBackend(
          user,
          pickedPhoto.uri,
          'shopping',
          pickedPhoto.mimeType,
          pickedPhoto.fileName,
          pickedPhoto.base64
        );
      }

      if (isEdit && itemId) {
        await updateShoppingItem(
          user,
          activeGroup.id,
          String(listId),
          String(itemId),
          {
            name: trimmedName,
            description: description.trim() || null,
            photoUrl: clearPhoto ? null : photoUrl,
            clearPhoto,
            quantity: parsedQty,
            unit: unit.trim() || 'pcs',
            estimatedPrice: parsedEst,
            clearEstimatedPrice: parsedEst === null,
            category: category.trim() || 'Other',
            priority,
            status,
            assignedShopperUserId: assignedShopperId,
            clearAssignedShopper: assignedShopperId === null,
            dueDate: dueDateIso,
            clearDueDate: dueDateIso === null,
            notes: notes.trim() || null,
          }
        );
      } else {
        await addShoppingItem(user, activeGroup.id, String(listId), {
          name: trimmedName,
          description: description.trim() || null,
          photoUrl: clearPhoto ? null : photoUrl,
          quantity: parsedQty,
          unit: unit.trim() || 'pcs',
          estimatedPrice: parsedEst,
          category: category.trim() || 'Other',
          priority,
          status: 'Needed',
          assignedShopperUserId: assignedShopperId,
          dueDate: dueDateIso,
          notes: notes.trim() || null,
        });
      }

      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({
          pathname: '/shopping/[listId]',
          params: { listId: String(listId) },
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save shopping item.'
      );
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!user || !activeGroup || !listId || !itemId || readOnly) return;
    Alert.alert('Delete Item', `Remove "${name}" from this list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setSaving(true);
            await deleteShoppingItem(
              user,
              activeGroup.id,
              String(listId),
              String(itemId)
            );
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace({
                pathname: '/shopping/[listId]',
                params: { listId: String(listId) },
              });
            }
          } catch (err) {
            setError(
              err instanceof Error ? err.message : 'Could not delete item.'
            );
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }

  const todayIso = dateOffsetIso(0);
  const tomorrowIso = dateOffsetIso(1);

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title={isEdit ? 'Edit Item' : 'Add Item'} />}
    >
      <View style={styles.container}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <>
            {isCheckedOut ? (
              <View
                style={[
                  styles.noticeCard,
                  {
                    backgroundColor: colors.surfaceSecondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.noticeText, { color: colors.text }]}>
                  This item has already been checked out into a group expense
                  and is locked to preserve financial history.
                </Text>
              </View>
            ) : null}

            {/* Frequent Items Reuse Suggestions */}
            {!isEdit && !readOnly && frequentItems.length > 0 ? (
              <View style={styles.freqWrap}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  FREQUENTLY PURCHASED (TAP TO FILL)
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {frequentItems.slice(0, 12).map((fi) => (
                    <TouchableOpacity
                      key={fi.name}
                      onPress={() => {
                        setName(fi.name);
                        setQuantity(String(fi.defaultQuantity));
                        setUnit(fi.unit || 'pcs');
                        setCategory(fi.category || 'Other');
                        setPriority(fi.priority);
                        if (fi.estimatedPrice != null) {
                          setEstimatedPrice(String(fi.estimatedPrice));
                        }
                        if (fi.description) {
                          setDescription(fi.description);
                        }
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: colors.surfaceSecondary,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: colors.primary }]}>
                        + {fi.name} ({fi.defaultQuantity} {fi.unit})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Photo Box (Screen 18 dashed uploader) */}
            <View
              style={[
                styles.photoDashedBox,
                {
                  borderColor: colors.accent,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {previewPhotoUri ? (
                <Image
                  source={{ uri: previewPhotoUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
              ) : (
                <Ionicons
                  name="camera-outline"
                  size={24}
                  color={colors.accent}
                />
              )}
              <Text style={[styles.photoTitle, { color: colors.text }]}>
                {previewPhotoUri
                  ? 'Item photo selected'
                  : '+ Take or upload photo'}
              </Text>
              {!readOnly ? (
                <View style={styles.photoBtnRow}>
                  <TouchableOpacity
                    style={[
                      styles.photoPill,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={() => void handlePickPhoto('camera')}
                  >
                    <Ionicons
                      name="camera-outline"
                      size={14}
                      color={colors.onPrimary}
                    />
                    <Text
                      style={[
                        styles.photoPillText,
                        { color: colors.onPrimary },
                      ]}
                    >
                      Camera
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.photoPill,
                      {
                        backgroundColor: colors.surfaceSecondary,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                    ]}
                    onPress={() => void handlePickPhoto('gallery')}
                  >
                    <Ionicons
                      name="images-outline"
                      size={14}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.photoPillText, { color: colors.primary }]}
                    >
                      Gallery
                    </Text>
                  </TouchableOpacity>

                  {previewPhotoUri ? (
                    <TouchableOpacity
                      style={[
                        styles.photoPill,
                        {
                          backgroundColor: colors.background,
                          borderColor: colors.border,
                          borderWidth: 1,
                        },
                      ]}
                      onPress={() => {
                        setPickedPhoto(null);
                        setClearPhoto(true);
                      }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={14}
                        color={colors.error}
                      />
                      <Text
                        style={[styles.photoPillText, { color: colors.error }]}
                      >
                        Remove
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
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
                placeholder="e.g. Milk"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  if (error) setError('');
                }}
                editable={!readOnly}
                maxLength={150}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                DESCRIPTION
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
                placeholder="Brand, size, or variety..."
                placeholderTextColor={colors.textMuted}
                value={description}
                onChangeText={setDescription}
                editable={!readOnly}
                maxLength={500}
              />

              {/* Quantity & Unit row */}
              <View style={styles.splitRow}>
                <View style={styles.halfCol}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    QUANTITY *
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
                    placeholder="2"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    value={quantity}
                    onChangeText={setQuantity}
                    editable={!readOnly}
                  />
                </View>
                <View style={styles.halfCol}>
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
                    placeholder="kg / L / pcs"
                    placeholderTextColor={colors.textMuted}
                    value={unit}
                    onChangeText={setUnit}
                    editable={!readOnly}
                    maxLength={30}
                  />
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {UNIT_PRESETS.map((u) => {
                  const selected = unit === u;
                  return (
                    <TouchableOpacity
                      key={u}
                      disabled={readOnly}
                      onPress={() => setUnit(u)}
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
                        {u}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                ESTIMATED PRICE ({currency})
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
                placeholder={`0.00 ${currency}`}
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                value={estimatedPrice}
                onChangeText={setEstimatedPrice}
                editable={!readOnly}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                CATEGORY
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {CATEGORY_PRESETS.map((cat) => {
                  const selected = category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      disabled={readOnly}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? colors.accent
                            : colors.background,
                          borderColor: selected ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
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

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                ASSIGNED SHOPPER
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <TouchableOpacity
                  disabled={readOnly}
                  onPress={() => setAssignedShopperId(null)}
                  style={[
                    styles.chip,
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
                      styles.chipText,
                      {
                        color:
                          assignedShopperId === null
                            ? colors.onPrimary
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    Unassigned
                  </Text>
                </TouchableOpacity>

                {members.map((m) => {
                  const selected = assignedShopperId === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      disabled={readOnly}
                      onPress={() => setAssignedShopperId(m.id)}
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
                PRIORITY
              </Text>
              <View style={styles.pillRow}>
                {PRIORITIES.map((p) => {
                  const selected = priority === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      disabled={readOnly}
                      onPress={() => setPriority(p)}
                      style={[
                        styles.equalPill,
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
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {isEdit ? (
                <>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    STATUS
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {STATUSES.map((s) => {
                      const selected = status === s.value;
                      return (
                        <TouchableOpacity
                          key={s.value}
                          disabled={readOnly}
                          onPress={() => setStatus(s.value)}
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
                            {s.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}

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
                ].map((preset) => {
                  const selected = dueDateInput === preset.value;
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      disabled={readOnly}
                      onPress={() => setDueDateInput(preset.value)}
                      style={[
                        styles.chip,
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
                          styles.chipText,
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
                editable={!readOnly}
                maxLength={10}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                NOTES
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.notesInput,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                placeholder="e.g. Brown eggs, low fat milk..."
                placeholderTextColor={colors.textMuted}
                value={notes}
                onChangeText={setNotes}
                editable={!readOnly}
                multiline
                maxLength={500}
              />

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

              {!readOnly ? (
                <View style={styles.footerActions}>
                  <TouchableOpacity
                    style={[
                      styles.saveBtn,
                      { backgroundColor: colors.primary },
                      saving && styles.disabled,
                    ]}
                    onPress={() => void handleSave()}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator color={colors.onPrimary} />
                    ) : (
                      <Text
                        style={[styles.saveText, { color: colors.onPrimary }]}
                      >
                        Save item
                      </Text>
                    )}
                  </TouchableOpacity>

                  {isEdit ? (
                    <TouchableOpacity
                      style={[
                        styles.deleteBtn,
                        { borderColor: colors.error },
                      ]}
                      onPress={handleDelete}
                      disabled={saving}
                    >
                      <Text style={[styles.deleteText, { color: colors.error }]}>
                        Delete item
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          </>
        )}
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
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  noticeCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
  },
  freqWrap: {
    marginBottom: 4,
  },
  photoDashedBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  previewImage: {
    width: 96,
    height: 96,
    borderRadius: 14,
    marginBottom: 10,
  },
  photoTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  photoBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    justifyContent: 'center',
  },
  photoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  photoPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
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
  notesInput: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfCol: {
    flex: 1,
    minWidth: 0,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 14,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  equalPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  footerActions: {
    gap: 10,
  },
  saveBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: 15,
    fontWeight: '800',
  },
  deleteBtn: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.65,
  },
});
