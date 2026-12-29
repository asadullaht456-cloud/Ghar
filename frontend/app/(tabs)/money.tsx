import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandLogo } from '../../components/BrandLogo';
import { TabPage } from '../../components/TabPage';
import { useAppTheme } from '../../constants/theme';
import { useGroups } from '../../contexts/GroupContext';

export default function MoneyTab() {
  const { colors } = useAppTheme();
  const { activeGroup } = useGroups();

  return (
    <TabPage subtitle="MONEY" contentContainerStyle={styles.container}>
      <View
        style={[
          styles.emptyCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.surfaceSecondary },
          ]}
        >
          <Ionicons name="wallet-outline" size={28} color={colors.accent} />
        </View>
        <BrandLogo variant="symbol" size={40} style={styles.logo} />
        <Text style={[styles.title, { color: colors.text }]}>
          Expenses & Settlements
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          No expenses recorded in {activeGroup?.name ?? 'this group'} yet. Add
          expenses, split equally or by custom shares, review balances, settle
          up with Smart Settle, and track budgets here.
        </Text>
      </View>
    </TabPage>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    marginTop: 14,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
});
