import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
  HubConnection,
  HubConnectionBuilder,
  HttpTransportType,
  LogLevel,
} from '@microsoft/signalr';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../constants/theme';
import { useAuth } from './AuthContext';
import {
  AppNotification,
  clearNotifications as apiClearNotifications,
  deleteNotification as apiDeleteNotification,
  getNotificationPreferences,
  getNotifications,
  markAllNotificationsRead as apiMarkAllRead,
  markNotificationRead as apiMarkRead,
  markNotificationUnread as apiMarkUnread,
  NotificationPreferenceSettings,
  registerDevicePushToken,
  updateNotificationPreferences as apiUpdatePrefs,
} from '../lib/api';
import { API_BASE_URL } from '../lib/firebase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected';

export interface ShoppingSyncEvent {
  groupId: string;
  listId: string;
  action: string;
  timestamp: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  preferences: NotificationPreferenceSettings | null;
  realtimeStatus: RealtimeStatus;
  pushStatus: string;
  pushToken: string | null;
  shoppingSyncVersion: number;
  lastShoppingEvent: ShoppingSyncEvent | null;
  refreshNotifications: () => Promise<void>;
  refreshPreferences: () => Promise<void>;
  updatePreferences: (
    next: NotificationPreferenceSettings
  ) => Promise<NotificationPreferenceSettings>;
  markRead: (id: string) => Promise<void>;
  markUnread: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  clearAll: () => Promise<void>;
  registerPushDevice: () => Promise<string | null>;
  navigateForNotification: (item: AppNotification) => Promise<void>;
}

const NotificationContext = createContext<
  NotificationContextValue | undefined
>(undefined);

export function navigateToDeepLink(route?: string | null) {
  if (!route) {
    router.push('/notifications');
    return;
  }

  if (route.startsWith('/shopping/checkout-details')) {
    const match = route.match(/[?&]checkoutId=([^&]+)/i);
    if (match?.[1]) {
      router.push({
        pathname: '/shopping/checkout-details',
        params: { checkoutId: decodeURIComponent(match[1]) },
      });
      return;
    }
  }

  if (route.startsWith('/shopping/')) {
    const id = route.slice('/shopping/'.length).split('?')[0];
    if (id && id !== 'item-form' && id !== 'shop-mode' && id !== 'checkout' && id !== 'receipt-review') {
      router.push({
        pathname: '/shopping/[listId]',
        params: { listId: id },
      });
      return;
    }
  }

  if (route === '/invitations') {
    router.push('/invitations');
    return;
  }

  if (route === '/scan-invite') {
    router.push('/scan-invite');
    return;
  }

  if (route === '/(tabs)') {
    router.push('/(tabs)');
    return;
  }

  router.push('/notifications');
}

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading: authLoading } = useAuth();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [preferences, setPreferences] =
    useState<NotificationPreferenceSettings | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>('disconnected');
  const [pushStatus, setPushStatus] = useState('Not configured yet');
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [shoppingSyncVersion, setShoppingSyncVersion] = useState(0);
  const [lastShoppingEvent, setLastShoppingEvent] =
    useState<ShoppingSyncEvent | null>(null);
  const [toastNotification, setToastNotification] =
    useState<AppNotification | null>(null);

  const hubRef = useRef<HubConnection | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((item: AppNotification) => {
    setToastNotification(item);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastNotification(null);
    }, 4500);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      setLoading(true);
      const data = await getNotifications(user, { limit: 60 });
      setNotifications(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      // Non-fatal background refresh error.
    } finally {
      setLoading(false);
    }
  }, [user]);

  const refreshPreferences = useCallback(async () => {
    if (!user) {
      setPreferences(null);
      return;
    }

    try {
      const prefs = await getNotificationPreferences(user);
      setPreferences(prefs);
    } catch {
      // Ignore non-fatal fetch errors.
    }
  }, [user]);

  const registerPushDevice = useCallback(async (): Promise<string | null> => {
    if (!user) return null;

    if (Platform.OS === 'web') {
      setPushStatus('Web uses SignalR real-time in-app alerts');
      return null;
    }

    if (!Device.isDevice) {
      setPushStatus('Physical device required for push tokens');
      return null;
    }

    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('ghar-default', {
          name: 'GHAR Updates',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#C68B59',
        });
      }

      const existing = await Notifications.getPermissionsAsync();
      let finalStatus = existing.status;
      if (finalStatus !== 'granted') {
        const requested = await Notifications.requestPermissionsAsync();
        finalStatus = requested.status;
      }

      if (finalStatus !== 'granted') {
        setPushStatus('Push permission denied on this device');
        return null;
      }

      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ??
        Constants.easConfig?.projectId;

      const tokenResponse = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined
      );
      const token = tokenResponse.data;
      setPushToken(token);

      await registerDevicePushToken(user, {
        token,
        tokenType: 'Expo',
        platform: Platform.OS,
        deviceName: Device.modelName ?? Device.deviceName ?? undefined,
      });

      setPushStatus('Connected (Expo Push registered)');
      return token;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Push setup unavailable';
      setPushStatus(`In-app SignalR active (${message})`);
      return null;
    }
  }, [user]);

  // Load notifications & preferences + register device on login
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setPreferences(null);
      setPushToken(null);
      setRealtimeStatus('disconnected');
      return;
    }

    void refreshNotifications();
    void refreshPreferences();
    void registerPushDevice();
  }, [
    user,
    authLoading,
    refreshNotifications,
    refreshPreferences,
    registerPushDevice,
  ]);

  // SignalR Real-time Hub Connection
  useEffect(() => {
    if (authLoading || !user) return;

    let cancelled = false;
    setRealtimeStatus('connecting');

    const connection = new HubConnectionBuilder()
      .withUrl(`${API_BASE_URL}/hubs/ghar`, {
        accessTokenFactory: async () => {
          return await user.getIdToken();
        },
        transport:
          HttpTransportType.WebSockets | HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 20000])
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('NotificationReceived', (incoming: AppNotification) => {
      if (cancelled) return;
      setNotifications((prev) => {
        if (prev.some((n) => n.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
      if (!incoming.isRead) {
        setUnreadCount((c) => c + 1);
      }
      showToast(incoming);
    });

    connection.on('ShoppingUpdated', (event: ShoppingSyncEvent) => {
      if (cancelled) return;
      setLastShoppingEvent(event);
      setShoppingSyncVersion((v) => v + 1);
    });

    connection.onreconnecting(() => {
      if (!cancelled) setRealtimeStatus('connecting');
    });

    connection.onreconnected(() => {
      if (!cancelled) {
        setRealtimeStatus('connected');
        void refreshNotifications();
      }
    });

    connection.onclose(() => {
      if (!cancelled) setRealtimeStatus('disconnected');
    });

    hubRef.current = connection;

    void connection
      .start()
      .then(() => {
        if (!cancelled) setRealtimeStatus('connected');
      })
      .catch(() => {
        if (!cancelled) setRealtimeStatus('disconnected');
      });

    return () => {
      cancelled = true;
      hubRef.current = null;
      void connection.stop().catch(() => {});
    };
  }, [user, authLoading, refreshNotifications, showToast]);

  // Handle tapping OS push notifications
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        const route =
          typeof data?.deepLinkRoute === 'string' ? data.deepLinkRoute : null;
        if (route) {
          navigateToDeepLink(route);
        } else {
          router.push('/notifications');
        }
      }
    );

    return () => sub.remove();
  }, []);

  const updatePreferences = useCallback(
    async (next: NotificationPreferenceSettings) => {
      if (!user) throw new Error('Sign in required.');
      const saved = await apiUpdatePrefs(user, next);
      setPreferences(saved);
      return saved;
    },
    [user]
  );

  const markRead = useCallback(
    async (id: string) => {
      if (!user) return;
      await apiMarkRead(user, id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, isRead: true, readAt: new Date().toISOString() }
            : n
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    },
    [user]
  );

  const markUnread = useCallback(
    async (id: string) => {
      if (!user) return;
      await apiMarkUnread(user, id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, isRead: false, readAt: null } : n
        )
      );
      setUnreadCount((prev) => prev + 1);
    },
    [user]
  );

  const markAllRead = useCallback(async () => {
    if (!user) return;
    await apiMarkAllRead(user);
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? now }))
    );
    setUnreadCount(0);
  }, [user]);

  const removeNotification = useCallback(
    async (id: string) => {
      if (!user) return;
      await apiDeleteNotification(user, id);
      setNotifications((prev) => {
        const target = prev.find((n) => n.id === id);
        if (target && !target.isRead) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        return prev.filter((n) => n.id !== id);
      });
    },
    [user]
  );

  const clearAll = useCallback(async () => {
    if (!user) return;
    await apiClearNotifications(user);
    setNotifications([]);
    setUnreadCount(0);
  }, [user]);

  const navigateForNotification = useCallback(
    async (item: AppNotification) => {
      if (!item.isRead) {
        await markRead(item.id).catch(() => {});
      }
      navigateToDeepLink(item.deepLinkRoute);
    },
    [markRead]
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        preferences,
        realtimeStatus,
        pushStatus,
        pushToken,
        shoppingSyncVersion,
        lastShoppingEvent,
        refreshNotifications,
        refreshPreferences,
        updatePreferences,
        markRead,
        markUnread,
        markAllRead,
        removeNotification,
        clearAll,
        registerPushDevice,
        navigateForNotification,
      }}
    >
      {children}

      {toastNotification ? (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => {
            const current = toastNotification;
            setToastNotification(null);
            void navigateForNotification(current);
          }}
          style={[
            styles.toastBanner,
            {
              top: Math.max(insets.top + 8, 16),
              backgroundColor: colors.primaryDark,
              borderColor: colors.accent,
            },
          ]}
        >
          <View
            style={[styles.toastIcon, { backgroundColor: colors.accent }]}
          >
            <Ionicons name="notifications" size={16} color="#FFFFFF" />
          </View>
          <View style={styles.toastTextCol}>
            <Text style={styles.toastTitle} numberOfLines={1}>
              {toastNotification.title}
            </Text>
            <Text style={styles.toastBody} numberOfLines={2}>
              {toastNotification.body}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setToastNotification(null)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={18} color="#E7D8C7" />
          </TouchableOpacity>
        </TouchableOpacity>
      ) : null}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      'useNotifications must be used inside NotificationProvider.'
    );
  }
  return ctx;
}

const styles = StyleSheet.create({
  toastBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: 480,
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 9999,
    elevation: 14,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  toastIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTextCol: {
    flex: 1,
    minWidth: 0,
  },
  toastTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  toastBody: {
    color: '#E7D8C7',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
});
