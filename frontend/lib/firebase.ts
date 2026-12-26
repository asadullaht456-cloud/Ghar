import { getApp, getApps, initializeApp } from 'firebase/app';
import {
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

export const auth = initializeAuth(firebaseApp, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const API_BASE_URL = 'http://10.0.2.2:5078';
