import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Link, router } from 'expo-router';
import { BackHeader } from '../../components/BackHeader';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';

export const ONBOARDING_COMPLETED_KEY = '@ghar_onboarding_completed';

const SLIDES = [
  {
    step: '01',
    title: 'Manage Together',
    subtitle: 'Shared household and group living made calm.',
    body: 'Keep your family, roommates, travel group, or office team organized in separate, private spaces under one account.',
  },
  {
    step: '02',
    title: 'Shared Shopping',
    subtitle: 'Live lists with quantities, photos, and shoppers.',
    body: 'Build shopping lists together, assign shoppers, check off items in Shopping Mode, and turn receipts into expenses.',
  },
  {
    step: '03',
    title: 'Split Expenses',
    subtitle: 'Flexible splits, clear balances, easy settlements.',
    body: 'Split bills equally, by custom amounts, percentages, or items—and settle up with minimal transfers.',
  },
  {
    step: '04',
    title: 'Stay Organized',
    subtitle: 'Budgets, chores, inventory, and timely reminders.',
    body: 'Track monthly budgets, assign recurring household tasks, and stay in sync across every member.',
  },
] as const;

export default function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const [index, setIndex] = useState(0);

  const isSignedIn = !!user;
  const slide = SLIDES[index];
  const isFirst = index === 0;
  const isLast = index === SLIDES.length - 1;

  function returnToPreviousScreen() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }

  async function finishTour(destination: 'register' | 'welcome') {
    if (isSignedIn) {
      returnToPreviousScreen();
      return;
    }

    try {
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    } catch {
      // Proceed even if storage fails.
    }

    router.replace(
      destination === 'register' ? '/(auth)/register' : '/(auth)/welcome'
    );
  }

  return (
    <KeyboardScreen
      header={
        isSignedIn ? (
          <BackHeader
            title="Product Tour"
            onBack={returnToPreviousScreen}
            rightElement={
              <TouchableOpacity
                onPress={returnToPreviousScreen}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={[styles.skipText, { color: colors.accent }]}>
                  Close
                </Text>
              </TouchableOpacity>
            }
          />
        ) : (
          <View style={styles.topBar}>
            <BrandLogo variant="header" size={30} />
            <TouchableOpacity
              onPress={() => finishTour('welcome')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={[styles.skipText, { color: colors.accent }]}>
                Skip
              </Text>
            </TouchableOpacity>
          </View>
        )
      }
    >
      <View style={styles.container}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.stepBadge,
              { backgroundColor: colors.surfaceSecondary },
            ]}
          >
            <Text style={[styles.stepText, { color: colors.primary }]}>
              STEP {slide.step} OF 04
            </Text>
          </View>

          <View style={styles.symbolWrap}>
            <BrandLogo variant="symbol" size={76} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            {slide.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.accent }]}>
            {slide.subtitle}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {slide.body}
          </Text>

          <View style={styles.dots}>
            {SLIDES.map((item, i) => (
              <TouchableOpacity
                key={item.step}
                onPress={() => setIndex(i)}
                accessibilityLabel={`Go to step ${i + 1}`}
                style={[
                  styles.dot,
                  {
                    width: i === index ? 24 : 8,
                    backgroundColor:
                      i === index ? colors.primary : colors.border,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: isFirst ? 0.45 : 1,
              },
            ]}
            disabled={isFirst}
            onPress={() => setIndex((prev) => Math.max(0, prev - 1))}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.primary }]}>
              Previous
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={() => {
              if (isLast) {
                void finishTour('register');
              } else {
                setIndex((prev) => prev + 1);
              }
            }}
            activeOpacity={0.85}
          >
            <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
              {isLast ? (isSignedIn ? 'Done' : 'Get Started') : 'Next'}
            </Text>
          </TouchableOpacity>
        </View>

        {!isSignedIn && isLast ? (
          <View style={styles.signInRow}>
            <Text style={[styles.signInText, { color: colors.textSecondary }]}>
              Already have an account?{' '}
            </Text>
            <Link
              href="/(auth)/login"
              style={[styles.signInLink, { color: colors.accent }]}
              onPress={() => {
                void AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
              }}
            >
              Sign In
            </Link>
          </View>
        ) : null}
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '800',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    marginBottom: 22,
  },
  stepBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 22,
  },
  stepText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  symbolWrap: {
    marginBottom: 22,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  controls: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  primaryBtn: {
    flex: 1.4,
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  signInRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },
  signInText: {
    fontSize: 14,
  },
  signInLink: {
    fontSize: 14,
    fontWeight: '800',
  },
});
