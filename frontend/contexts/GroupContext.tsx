import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMyGroups, Group } from '../lib/api';
import { useAuth } from './AuthContext';

const LAST_GROUP_KEY_PREFIX = '@ghar_last_group_';

interface GroupContextValue {
  groups: Group[];
  activeGroup: Group | null;
  loadingGroups: boolean;
  groupsError: string | null;
  selectGroup: (groupId: string) => Promise<void>;
  refreshGroups: () => Promise<Group[]>;
}

const GroupContext = createContext<GroupContextValue | undefined>(undefined);

export function GroupProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const storageKey = user ? `${LAST_GROUP_KEY_PREFIX}${user.uid}` : null;

  const refreshGroups = useCallback(async (): Promise<Group[]> => {
    if (!user) {
      setGroups([]);
      setSelectedGroupId(null);
      return [];
    }

    setLoadingGroups(true);
    setGroupsError(null);

    try {
      const list = await getMyGroups(user);
      setGroups(list);

      let storedId: string | null = null;
      if (storageKey) {
        try {
          storedId = await AsyncStorage.getItem(storageKey);
        } catch {
          storedId = null;
        }
      }

      setSelectedGroupId((current) => {
        if (current && list.some((g) => g.id === current)) return current;
        if (storedId && list.some((g) => g.id === storedId)) return storedId;
        return list[0]?.id ?? null;
      });

      return list;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not load your houses.';
      setGroupsError(message);
      throw error;
    } finally {
      setLoadingGroups(false);
    }
  }, [user, storageKey]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setGroups([]);
      setSelectedGroupId(null);
      setGroupsError(null);
      return;
    }

    void refreshGroups().catch(() => {
      // Error state is stored in groupsError.
    });
  }, [user, authLoading, refreshGroups]);

  const selectGroup = useCallback(
    async (groupId: string) => {
      setSelectedGroupId(groupId);
      if (storageKey) {
        try {
          await AsyncStorage.setItem(storageKey, groupId);
        } catch {
          // Ignore storage errors.
        }
      }
    },
    [storageKey]
  );

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null,
    [groups, selectedGroupId]
  );

  return (
    <GroupContext.Provider
      value={{
        groups,
        activeGroup,
        loadingGroups,
        groupsError,
        selectGroup,
        refreshGroups,
      }}
    >
      {children}
    </GroupContext.Provider>
  );
}

export function useGroups() {
  const ctx = useContext(GroupContext);
  if (!ctx) {
    throw new Error('useGroups must be used inside GroupProvider.');
  }
  return ctx;
}
