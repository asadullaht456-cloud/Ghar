
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyD0TrQMI5oQzaebCElzwlrU48_MH4gGlw8",
  authDomain: "ghar-7095.firebaseapp.com",
  projectId: "ghar-7095",
  storageBucket: "ghar-7095.firebasestorage.app",
  messagingSenderId: "484592217151",
  appId: "1:484592217151:web:e5ece2cc54edad7cf5dc8a",
};

export const firebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

function getFirebaseAuth() {
  try {
    return initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'auth/already-initialized'
    ) {
      return getAuth(firebaseApp);
    }

    throw error;
  }
}

export const auth = getFirebaseAuth();

export const API_BASE_URL = 'http://10.5.104.59:5078';
