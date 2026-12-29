import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { BackHeader } from '../components/BackHeader';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { useAppTheme } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useGroups } from '../contexts/GroupContext';
import {
  InvitePreview,
  joinGroup,
  previewInvitation,
  syncUserWithBackend,
} from '../lib/api';
import {
  clearPendingInviteCode,
  extractInviteCode,
  savePendingInviteCode,
} from '../lib/invites';

export default function ScanInviteScreen() {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const { refreshGroups, selectGroup } = useGroups();
  const [permission, requestPermission] = useCameraPermissions();

  const [manualCode, setManualCode] = useState('');
  const [scannedCode, setScannedCode] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const lookupInvite = useCallback(async (rawValue: string) => {
    const code = extractInviteCode(rawValue);
    if (!code) {
      setError('Enter or scan a valid invitation code.');
      return;
    }

    try {
      setLoadingPreview(true);
      setError('');
      setScannedCode(code);
      setManualCode(code);
      const info = await previewInvitation(code);
      setPreview(info);
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error ? err.message : 'Invitation code was not found.'
      );
    } finally {
      setLoadingPreview(false);
    }
  }, []);

  async function handleAcceptSignedIn() {
    if (!user || !scannedCode) return;

    try {
      setJoining(true);
      setError('');
      await syncUserWithBackend(user);
      const joined = await joinGroup(user, scannedCode);
      await clearPendingInviteCode();
      await refreshGroups();
      await selectGroup(joined.id);
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not join this house.'
      );
    } finally {
      setJoining(false);
    }
  }

  async function handleContinueWithAuth(target: 'register' | 'login') {
    if (!scannedCode) return;
    await savePendingInviteCode(scannedCode);
    router.replace({
      pathname: target === 'register' ? '/(auth)/register' : '/(auth)/login',
      params: { inviteCode: scannedCode },
    });
  }

  return (
    <KeyboardScreen
      centerWhenIdle={false}
      header={<BackHeader title="Scan House QR" />}
    >
      <View style={styles.container}>
        {!preview ? (
          <>
            <View
              style={[
                styles.scannerBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              {permission?.granted ? (
                <CameraView
                  style={styles.camera}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={({ data }) => {
                    if (!loadingPreview && data) {
                      void lookupInvite(data);
                    }
                  }}
                />
              ) : (
                <View style={styles.permissionBox}>
                  <Ionicons
                    name="qr-code-outline"
                    size={42}
                    color={colors.accent}
                  />
                  <Text style={[styles.permTitle, { color: colors.text }]}>
                    Scan House Invitation QR
                  </Text>
                  <Text
                    style={[styles.permDesc, { color: colors.textSecondary }]}
                  >
                    Allow camera access to scan a member&apos;s QR code, or
                    enter the invite code below.
                  </Text>
                  <TouchableOpacity
                    style={[styles.permBtn, { backgroundColor: colors.primary }]}
                    onPress={requestPermission}
                  >
                    <Text
                      style={[styles.permBtnText, { color: colors.onPrimary }]}
                    >
                      Enable Camera
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View
              style={[
                styles.manualCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                OR ENTER INVITATION CODE
              </Text>
              <View style={styles.manualRow}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  placeholder="GHR-XXXX-XXXX"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={manualCode}
                  onChangeText={setManualCode}
                  returnKeyType="go"
                  onSubmitEditing={() => void lookupInvite(manualCode)}
                />
                <TouchableOpacity
                  style={[styles.checkBtn, { backgroundColor: colors.primary }]}
                  onPress={() => void lookupInvite(manualCode)}
                  disabled={loadingPreview}
                >
                  {loadingPreview ? (
                    <ActivityIndicator color={colors.onPrimary} />
                  ) : (
                    <Text
                      style={[styles.checkText, { color: colors.onPrimary }]}
                    >
                      Check
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </>
        ) : (
          <View
            style={[
              styles.previewCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.previewHero,
                { backgroundColor: colors.primaryDark },
              ]}
            >
              <Text style={styles.invitedBy}>
                Invited by {preview.invitedByName}
              </Text>
              <Text style={styles.houseName}>{preview.name}</Text>
              <Text style={styles.houseMeta}>
                {preview.groupType} • {preview.memberCount} member
                {preview.memberCount === 1 ? '' : 's'} • {preview.currency}
              </Text>
            </View>

            {preview.description ? (
              <Text
                style={[styles.houseDesc, { color: colors.textSecondary }]}
              >
                {preview.description}
              </Text>
            ) : null}

            <Text style={[styles.joinNote, { color: colors.textSecondary }]}>
              You will join as a Member. Invite code: {scannedCode}
            </Text>

            {user ? (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                onPress={handleAcceptSignedIn}
                disabled={joining}
              >
                {joining ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text
                    style={[styles.primaryText, { color: colors.onPrimary }]}
                  >
                    Accept & Join House
                  </Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  onPress={() => handleContinueWithAuth('register')}
                >
                  <Text
                    style={[styles.primaryText, { color: colors.onPrimary }]}
                  >
                    Sign Up & Join House
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.secondaryBtn,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                  onPress={() => handleContinueWithAuth('login')}
                >
                  <Text
                    style={[styles.secondaryText, { color: colors.primary }]}
                  >
                    I Already Have an Account — Sign In
                  </Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.rescanLink}
              onPress={() => {
                setPreview(null);
                setError('');
              }}
            >
              <Text style={[styles.rescanText, { color: colors.accent }]}>
                Scan or enter another code
              </Text>
            </TouchableOpacity>
          </View>
        )}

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
      </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  scannerBox: {
    height: 280,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  camera: {
    flex: 1,
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  permTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 12,
  },
  permDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 16,
  },
  permBtn: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  permBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  manualCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  manualRow: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  checkBtn: {
    paddingHorizontal: 18,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkText: {
    fontSize: 13,
    fontWeight: '800',
  },
  previewCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  previewHero: {
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
  },
  invitedBy: {
    color: '#E7D8C7',
    fontSize: 12,
    fontWeight: '600',
  },
  houseName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 4,
  },
  houseMeta: {
    color: '#E7D8C7',
    fontSize: 12,
    marginTop: 6,
  },
  houseDesc: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
  },
  joinNote: {
    fontSize: 13,
    marginBottom: 16,
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: '800',
  },
  rescanLink: {
    alignItems: 'center',
    marginTop: 6,
    paddingVertical: 6,
  },
  rescanText: {
    fontSize: 13,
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
});
