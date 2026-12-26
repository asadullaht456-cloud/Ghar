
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

export interface Group {
  id: string;
  name: string;
  description?: string | null;
  createdAt: string;
  role: string;
  joinedAt: string;
}

interface CreateGroupResponse {
  message: string;
  id: string;
  name: string;
  description?: string | null;
  role: string;
}

interface JoinGroupResponse {
  message: string;
  id: string;
  name: string;
  role: string;
}

async function authorizedRequest<T>(
  user: User,
  endpoint: string,
  method: 'GET' | 'POST',
  body?: object
): Promise<T> {
  const token = await user.getIdToken();

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;

    try {
      const data = await response.json();
      message =
        data.message ||
        data.title ||
        data.detail ||
        (typeof data === 'string' ? data : message);
    } catch {
      // Keep the default error message if the response isn't JSON.
    }

    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export async function syncUserWithBackend(
  user: User
): Promise<UserProfile> {
  return authorizedRequest<UserProfile>(
    user,
    '/api/auth/me',
    'GET'
  );
}

export async function getMyGroups(user: User): Promise<Group[]> {
  return authorizedRequest<Group[]>(
    user,
    '/api/groups',
    'GET'
  );
}

export async function createGroup(
  user: User,
  name: string,
  description?: string
): Promise<CreateGroupResponse> {
  return authorizedRequest<CreateGroupResponse>(
    user,
    '/api/groups',
    'POST',
    {
      name,
      description: description || null,
    }
  );
}

export async function joinGroup(
  user: User,
  inviteCode: string
): Promise<JoinGroupResponse> {
  return authorizedRequest<JoinGroupResponse>(
    user,
    '/api/groups/join',
    'POST',
    {
      inviteCode,
    }
  );
}
