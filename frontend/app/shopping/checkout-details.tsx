import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { BackHeader } from '../../components/BackHeader';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useGroups } from '../../contexts/GroupContext';
import {
  getShoppingCheckoutDetails,
  ShoppingCheckoutDetails,
} from '../../lib/api';
import { formatMoney, formatShortDate } from '../../lib/format';
import { resolveMediaUrl } from '../../lib/media';

export default function CheckoutDetailsScreen() {
  const { checkoutId } = useLocalSearchParams<{ checkoutId: string }>();
  const { colors, mode } = useAppTheme();
  const { user } = useAuth();
  const { activeGroup } = useGroups();

  const [details, setDetails] = useState<ShoppingCheckoutDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user || !activeGroup || !checkoutId) return;
    try {
      setLoading(true);
      setError('');
      const res = await getShoppingCheckoutDetails(
        user,
        activeGroup.id,
        String(checkoutId)
      );
      setDetails(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load checkout receipt.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, activeGroup, checkoutId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!activeGroup) {
    return <Redirect href="/(auth)/house-setup" />;
  }

  const receiptUri = resolveMediaUrl(details?.receiptPhotoUrl);

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Shopping Receipt" />}
    >
      <View style={styles.container}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : error || !details ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.errorText, { color: colors.error }]}>
              {error || 'Receipt not found.'}
            </Text>
          </View>
        ) : (
          <>
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor:
                    mode === 'dark' ? colors.surface : colors.primaryDark,
                  borderColor: colors.border,
                  borderWidth: mode === 'dark' ? 1 : 0,
                },
              ]}
            >
              <Text style={styles.heroEyebrow}>
                {details.listName} • {formatShortDate(details.checkedOutAt)}
              </Text>
              <Text style={styles.heroTotal}>
                {formatMoney(details.finalTotal, details.currency)}
              </Text>
              <Text style={styles.heroMeta}>
                Paid by {details.paidByName} • Checked out by{' '}
                {details.checkedOutByName} • {details.splitMethod}
              </Text>
            </View>

            {receiptUri ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  RECEIPT PHOTO
                </Text>
                <Image
                  source={{ uri: receiptUri }}
                  style={styles.receiptPhoto}
                  resizeMode="contain"
                />
              </View>
            ) : null}

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              ITEMS & CHARGES
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {details.items.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.row,
                    idx < details.items.length - 1 && {
                      borderBottomColor: colors.border,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <View style={styles.rowInfo}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      {item.name}
                    </Text>
                    <Text
                      style={[styles.rowSub, { color: colors.textSecondary }]}
                    >
                      {item.quantity} {item.unit}
                    </Text>
                  </View>
                  <Text style={[styles.rowVal, { color: colors.primary }]}>
                    {formatMoney(item.price, details.currency)}
                  </Text>
                </View>
              ))}

              {details.deliveryCharge > 0 ? (
                <View style={styles.row}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Delivery
                  </Text>
                  <Text style={[styles.rowVal, { color: colors.primary }]}>
                    {formatMoney(details.deliveryCharge, details.currency)}
                  </Text>
                </View>
              ) : null}

              {details.taxAmount > 0 ? (
                <View style={styles.row}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Tax
                  </Text>
                  <Text style={[styles.rowVal, { color: colors.primary }]}>
                    {formatMoney(details.taxAmount, details.currency)}
                  </Text>
                </View>
              ) : null}

              {details.extraCharges > 0 ? (
                <View style={styles.row}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Other extras
                  </Text>
                  <Text style={[styles.rowVal, { color: colors.primary }]}>
                    {formatMoney(details.extraCharges, details.currency)}
                  </Text>
                </View>
              ) : null}

              {details.discountAmount > 0 ? (
                <View style={styles.row}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Discount
                  </Text>
                  <Text style={[styles.rowVal, { color: colors.success }]}>
                    -{formatMoney(details.discountAmount, details.currency)}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              MEMBER SPLIT BREAKDOWN
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {details.splits.map((s, idx) => (
                <View
                  key={s.userId}
                  style={[
                    styles.row,
                    idx < details.splits.length - 1 && {
                      borderBottomColor: colors.border,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <View style={styles.rowInfo}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      {s.fullName}
                    </Text>
                    {s.percentage != null ? (
                      <Text
                        style={[styles.rowSub, { color: colors.textSecondary }]}
                      >
                        {s.percentage}%
                      </Text>
                    ) : s.quantityWeight != null ? (
                      <Text
                        style={[styles.rowSub, { color: colors.textSecondary }]}
                      >
                        Qty weight: {s.quantityWeight}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.rowVal, { color: colors.primary }]}>
                    {formatMoney(s.amount, details.currency)}
                  </Text>
                </View>
              ))}
            </View>

            {details.notes ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  NOTES
                </Text>
                <Text style={[styles.rowSub, { color: colors.text }]}>
                  {details.notes}
                </Text>
              </View>
            ) : null}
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
  heroCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  heroEyebrow: {
    color: '#E7D8C7',
    fontSize: 12,
    fontWeight: '700',
  },
  heroTotal: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 4,
  },
  heroMeta: {
    color: '#E7D8C7',
    fontSize: 12,
    lineHeight: 18,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    marginBottom: 16,
  },
  receiptPhoto: {
    width: '100%',
    height: 240,
    borderRadius: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 10,
  },
  rowInfo: {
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
  },
  rowVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 13,
  },
});
