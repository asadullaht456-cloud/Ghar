
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  User,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';

import { auth } from '../lib/firebase';
import { syncUserWithBackend, UserProfile } from '../lib/api';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  backendError: string | null;
  retryBackendSync: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const sync = useCallback(async (currentUser: User) => {
    setBackendError(null);

    try {
      const result = await syncUserWithBackend(currentUser);

      // Don't apply an old response after the user has logged out
      // or switched accounts.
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
      setBackendError(null);

      // Firebase loading is complete. Never wait for the backend here.
      setLoading(false);

      if (firebaseUser) {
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

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setBackendError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        backendError,
        retryBackendSync,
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
