import AsyncStorage from '@react-native-async-storage/async-storage';

const PENDING_INVITE_KEY = '@ghar_pending_invite_code';

export function buildInviteDeepLink(code: string): string {
  return `ghar://join?code=${encodeURIComponent(code.trim().toUpperCase())}`;
}

/**
 * Extracts an invite code from a scanned QR payload, deep link (`ghar://join?code=...`),
 * web URL, JSON object, or plain code string.
 */
export function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Try URL query param `?code=...`
  const queryMatch = trimmed.match(/[?&]code=([^&\s]+)/i);
  if (queryMatch?.[1]) {
    return decodeURIComponent(queryMatch[1]).trim().toUpperCase();
  }

  // Try JSON payload `{"inviteCode":"..."}` or `{"code":"..."}`
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate = parsed.inviteCode ?? parsed.code;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim().toUpperCase();
      }
    } catch {
      // Fall through to plain code handling.
    }
  }

  return trimmed.toUpperCase();
}

export async function savePendingInviteCode(code: string): Promise<void> {
  const cleaned = extractInviteCode(code);
  if (!cleaned) return;
  await AsyncStorage.setItem(PENDING_INVITE_KEY, cleaned);
}

export async function getPendingInviteCode(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PENDING_INVITE_KEY);
  } catch {
    return null;
  }
}

export async function clearPendingInviteCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // Ignore cleanup errors.
  }
}
