import { User } from 'firebase/auth';
import { API_BASE_URL } from './firebase';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  fullName: string;
  profilePhotoUrl?: string | null;
  createdAt: string;
  isActive: boolean;
}

export async function syncUserWithBackend(
  user: User
): Promise<UserProfile> {
  const token = await user.getIdToken();

  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Backend synchronization failed (${response.status}).`
    );
  }

  return response.json();
}
