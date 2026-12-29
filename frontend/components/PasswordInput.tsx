import { ComponentRef, forwardRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../constants/theme';

interface PasswordInputProps extends Omit<TextInputProps, 'secureTextEntry'> {
  label?: string;
  showStrength?: boolean;
  matchState?: 'match' | 'mismatch' | null;
}

function getPasswordStrength(value: string) {
  if (!value) return { score: 0, percent: 0, label: '' };

  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 1;

  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, percent: score * 25, label: labels[score] };
}

export type PasswordInputRef = ComponentRef<typeof TextInput>;

/**
 * Password input with themed eye Show/Hide toggle, focus border, optional strength meter,
 * and optional confirmation match feedback.
 */
export const PasswordInput = forwardRef<PasswordInputRef, PasswordInputProps>(
  function PasswordInput(
    {
      label,
      showStrength = false,
      matchState = null,
      value = '',
      style,
      onFocus,
      onBlur,
      ...rest
    },
    ref
  ) {
    const theme = useAppTheme();
    const { colors } = theme;
    const [visible, setVisible] = useState(false);
    const [focused, setFocused] = useState(false);

    const strength = showStrength ? getPasswordStrength(value) : null;
    const strengthColor =
      strength && strength.score <= 1
        ? colors.error
        : strength && strength.score <= 2
          ? colors.accent
          : colors.success;

    const borderColor =
      matchState === 'mismatch'
        ? colors.error
        : focused
          ? colors.accent
          : colors.border;

    return (
      <View style={styles.container}>
        {label ? (
          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {label}
            </Text>
            {matchState === 'match' ? (
              <Text style={[styles.matchHint, { color: colors.success }]}>
                Passwords match
              </Text>
            ) : matchState === 'mismatch' ? (
              <Text style={[styles.matchHint, { color: colors.error }]}>
                Passwords don&apos;t match
              </Text>
            ) : null}
          </View>
        ) : null}

        <View
          style={[
            styles.inputRow,
            {
              backgroundColor: colors.surface,
              borderColor,
            },
          ]}
        >
          <TextInput
            ref={ref}
            {...rest}
            value={value}
            style={[styles.input, { color: colors.text }, style]}
            placeholderTextColor={colors.textMuted}
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoCorrect={false}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
          />

          <TouchableOpacity
            onPress={() => setVisible((prev) => !prev)}
            style={[
              styles.toggleButton,
              { backgroundColor: colors.surfaceSecondary },
            ]}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={visible ? 'eye-off-outline' : 'eye-outline'}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        </View>

        {strength && value.length > 0 ? (
          <View style={styles.strengthRow}>
            <View style={styles.bars}>
              {[1, 2, 3, 4].map((step) => (
                <View
                  key={step}
                  style={[
                    styles.bar,
                    {
                      backgroundColor:
                        step <= strength.score
                          ? strengthColor
                          : colors.surfaceSecondary,
                    },
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.strengthLabel, { color: strengthColor }]}>
              {strength.label} ({strength.percent}%)
            </Text>
          </View>
        ) : null}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    marginTop: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  matchHint: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.25,
    borderRadius: 14,
    paddingLeft: 16,
    paddingRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
  },
  toggleButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 10,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 11,
    fontWeight: '700',
    minWidth: 78,
    textAlign: 'right',
  },
});
