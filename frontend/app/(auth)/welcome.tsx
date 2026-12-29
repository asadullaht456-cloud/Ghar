import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BrandLogo } from '../../components/BrandLogo';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useAppTheme } from '../../constants/theme';

const HIGHLIGHTS = [
  {
    title: 'Shared Shopping & Checkout',
    description:
      'Build live lists together and convert receipts into split expenses.',
  },
  {
    title: 'Fair Expenses & Smart Settle',
    description:
      'Track balances across houses with equal, custom, or item-based splits.',
  },
  {
    title: 'Chores, Budgets & Group Isolation',
    description:
      'Keep every household or group completely independent under one account.',
  },
];

export default function WelcomeScreen() {
  const { colors } = useAppTheme();
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  return (
    <KeyboardScreen>
      <View style={styles.container}>
        <View style={styles.hero}>
          <BrandLogo variant="hero" size={140} />
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Your home, your people, everything in one place.
          </Text>
        </View>

        <View style={styles.highlights}>
          {HIGHLIGHTS.map((item) => (
            <View
              key={item.title}
              style={[
                styles.highlightCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: colors.accent }]} />
              <View style={styles.highlightText}>
                <Text style={[styles.highlightTitle, { color: colors.text }]}>
                  {item.title}
                </Text>
                <Text
                  style={[
                    styles.highlightDesc,
                    { color: colors.textSecondary },
                  ]}
                >
                  {item.description}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary }]}
              onPress={() => router.push('/(auth)/register')}
              activeOpacity={0.85}
            >
              <Text style={[styles.primaryButtonText, { color: colors.onPrimary }]}>
                Create Account
              </Text>
            </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text
              style={[styles.secondaryButtonText, { color: colors.primary }]}
            >
              Sign In
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.qrButton,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
            onPress={() => router.push('/scan-invite')}
            activeOpacity={0.85}
          >
            <Ionicons name="qr-code-outline" size={18} color={colors.accent} />
            <Text style={[styles.qrButtonText, { color: colors.primary }]}>
              Scan House QR / Have an Invite
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.termsNote, { color: colors.textMuted }]}>
          By continuing, you agree to GHAR&apos;s{' '}
          <Text
            style={{ color: colors.accent, fontWeight: '700' }}
            onPress={() => setLegalDoc('terms')}
          >
            Terms of Service
          </Text>{' '}
          and{' '}
          <Text
            style={{ color: colors.accent, fontWeight: '700' }}
            onPress={() => setLegalDoc('privacy')}
          >
            Privacy Policy
          </Text>
          .
        </Text>

        <TouchableOpacity
          style={styles.tourButton}
          onPress={() => router.push('/(auth)/onboarding')}
        >
          <Text style={[styles.tourText, { color: colors.textSecondary }]}>
            Take the quick product tour
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={legalDoc !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setLegalDoc(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </Text>
            <ScrollView style={styles.modalScroll}>
              <Text style={[styles.modalBody, { color: colors.textSecondary }]}>
                {legalDoc === 'terms'
                  ? 'GHAR provides shared household and group management tools including shopping lists, expense tracking, settlements, budgets, tasks, and inventory. You are responsible for the accuracy of group records you submit and for respecting your household permissions.'
                  : 'GHAR stores only the account and group information needed to deliver shared household features. Each group is isolated from every other group, authentication tokens are verified by the backend, and private receipts or member data are accessible only to authorized members.'}
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={[styles.modalButton, { backgroundColor: colors.primary }]}
              onPress={() => setLegalDoc(null)}
            >
              <Text style={[styles.modalButtonText, { color: colors.onPrimary }]}>
                Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 10,
    paddingHorizontal: 12,
  },
  highlights: {
    gap: 11,
    marginBottom: 24,
  },
  highlightCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
  },
  highlightText: {
    flex: 1,
  },
  highlightTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 3,
  },
  highlightDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    gap: 12,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  secondaryButton: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  qrButton: {
    flexDirection: 'row',
    gap: 8,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  qrButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  termsNote: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 20,
  },
  tourButton: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 6,
  },
  tourText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    maxHeight: '75%',
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 12,
  },
  modalScroll: {
    marginBottom: 16,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 22,
  },
  modalButton: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
