import { StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '../components/BackHeader';
import { BrandLogo } from '../components/BrandLogo';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { useAppTheme } from '../constants/theme';

export default function ModalScreen() {
  const { colors } = useAppTheme();

  return (
    <KeyboardScreen header={<BackHeader title="GHAR" />}>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <BrandLogo variant="symbol" size={50} />
        <Text style={[styles.title, { color: colors.text }]}>GHAR Workspace</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Manage, share, and settle together across your households and groups.
        </Text>
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 8,
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
});
