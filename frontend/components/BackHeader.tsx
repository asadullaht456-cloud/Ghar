import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../constants/theme';

interface BackHeaderProps {
  title: string;
  onBack?: () => void;
  rightElement?: React.ReactNode;
}

/**
 * Compact top navigation bar for auth and secondary screens with themed vector icon.
 */
export function BackHeader({ title, onBack, rightElement }: BackHeaderProps) {
  const { colors } = useAppTheme();

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/welcome');
    }
  }

  return (
    <View style={[styles.bar, { borderBottomColor: colors.border }]}>
      <TouchableOpacity
        onPress={handleBack}
        style={styles.backButton}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityRole="button"
        accessibilityLabel={`Go back from ${title}`}
      >
        <Ionicons name="chevron-back" size={22} color={colors.primary} />
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      </TouchableOpacity>
      {rightElement ? <View>{rightElement}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 48,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
});
