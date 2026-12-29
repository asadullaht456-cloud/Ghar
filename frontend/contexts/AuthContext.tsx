import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  User,
  onAuthStateChanged,
  signOut,
  updateProfile,
} from 'firebase/auth';

import { auth } from '../lib/firebase';
import {
  syncUserWithBackend,
  updateUserProfile,
  uploadImageToBackend,
  UserProfile,
} from '../lib/api';

const AVATAR_KEY_PREFIX = '@ghar_avatar_';

interface SaveProfileInput {
  fullName: string;
  localImage?: {
    uri: string;
    mimeType: string;
    fileName: string;
    base64?: string | null;
  } | null;
  presetOrUrl?: string | null;
  clearPhoto?: boolean;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  avatarUrl: string | null;
  loading: boolean;
  backendError: string | null;
  retryBackendSync: () => Promise<void>;
  updateProfilePhoto: (url: string | null) => Promise<void>;
  saveUserProfile: (input: SaveProfileInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [localAvatar, setLocalAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const sync = useCallback(async (currentUser: User) => {
    setBackendError(null);

    try {
      const result = await syncUserWithBackend(currentUser);

      if (auth.currentUser?.uid === currentUser.uid) {
        setProfile(result);
      }
    } catch (error) {
      if (auth.currentUser?.uid === currentUser.uid) {
        setProfile(null);
        setBackendError(
          error instanceof Error
            ? error.message
            : 'Could not connect to GHAR API.'
        );
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setProfile(null);
      setLocalAvatar(null);
      setBackendError(null);
      setLoading(false);

      if (firebaseUser) {
        void AsyncStorage.getItem(`${AVATAR_KEY_PREFIX}${firebaseUser.uid}`)
          .then((stored) => {
            if (auth.currentUser?.uid === firebaseUser.uid && stored) {
              setLocalAvatar(stored);
            }
          })
          .catch(() => { });

        void sync(firebaseUser);
      }
    });

    return unsubscribe;
  }, [sync]);

  const retryBackendSync = useCallback(async () => {
    if (user) {
      await sync(user);
    }
  }, [user, sync]);

  const updateProfilePhoto = useCallback(
    async (url: string | null) => {
      if (!user) return;
      const trimmed = url?.trim() || null;
      const storageKey = `${AVATAR_KEY_PREFIX}${user.uid}`;

      if (trimmed) {
        await AsyncStorage.setItem(storageKey, trimmed);
      } else {
        await AsyncStorage.removeItem(storageKey);
      }
      setLocalAvatar(trimmed);
    },
    [user]
  );

  const saveUserProfile = useCallback(
    async (input: SaveProfileInput): Promise<UserProfile> => {
      if (!user) {
        throw new Error('You must be signed in to update your profile.');
      }

      const trimmedName = input.fullName.trim();
      if (!trimmedName) {
        throw new Error('Full name is required.');
      }

      let nextPhotoUrl = input.presetOrUrl?.trim() || undefined;
      if (input.localImage) {
        nextPhotoUrl = await uploadImageToBackend(
          user,
          input.localImage.uri,
          'profiles',
          input.localImage.mimeType,
          input.localImage.fileName,
          input.localImage.base64
        );
      }

      const updated = await updateUserProfile(user, {
        fullName: trimmedName,
        profilePhotoUrl: input.clearPhoto ? null : nextPhotoUrl,
        clearProfilePhoto: Boolean(input.clearPhoto),
      });

      await updateProfile(user, {
        displayName: trimmedName,
        ...(updated.profilePhotoUrl &&
          /^https?:\/\//i.test(updated.profilePhotoUrl)
          ? { photoURL: updated.profilePhotoUrl }
          : {}),
      }).catch(() => { });

      const storageKey = `${AVATAR_KEY_PREFIX}${user.uid}`;
      if (input.clearPhoto) {
        await AsyncStorage.removeItem(storageKey);
        setLocalAvatar(null);
      } else if (updated.profilePhotoUrl) {
        await AsyncStorage.setItem(storageKey, updated.profilePhotoUrl);
        setLocalAvatar(updated.profilePhotoUrl);
      }

      setProfile(updated);
      return updated;
    },
    [user]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setLocalAvatar(null);
    setBackendError(null);
  }, []);

  const avatarUrl =
    localAvatar || profile?.profilePhotoUrl || user?.photoURL || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        avatarUrl,
        loading,
        backendError,
        retryBackendSync,
        updateProfilePhoto,
        saveUserProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }

  return context;
}
