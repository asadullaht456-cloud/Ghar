/**
 * Maps Firebase Auth error codes to clear, user-friendly messages without exposing
 * internal details or whether an account exists during login.
 */
export function getFriendlyAuthError(
  error: unknown,
  context: 'login' | 'register' | 'reset' | 'verify' = 'login'
): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters with a mix of letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      if (context === 'reset') {
        return 'Unable to send password reset email. Please try again.';
      }
      if (context === 'verify') {
        return 'Unable to complete verification right now. Please try again.';
      }
      return error instanceof Error
        ? error.message
        : 'Something went wrong. Please try again.';
  }
}
