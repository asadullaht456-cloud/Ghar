import { Platform } from 'react-native';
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
  groupType?: string;
  currency?: string;
  timeZone?: string;
  backgroundPhotoUrl?: string | null;
  createdAt: string;
  role: string;
  joinedAt: string;
}

export interface GroupMember {
  id: string;
  fullName: string;
  email: string;
  profilePhotoUrl?: string | null;
  role: string;
  joinedAt: string;
}

export interface GroupInvitationRecord {
  id: string;
  email?: string | null;
  status: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string | null;
  invitedByName: string;
}

export interface CreateInvitationResponse {
  message: string;
  id: string;
  groupName: string;
  inviteCode: string;
  inviteLink: string;
  email?: string | null;
  expiresAt: string;
}

export interface InvitePreview {
  id: string;
  name: string;
  description?: string | null;
  groupType: string;
  currency: string;
  memberCount: number;
  invitedByName: string;
  expiresAt: string;
  requiresMatchingEmail: boolean;
}

export interface CreateGroupPayload {
  name: string;
  description?: string;
  groupType?: string;
  currency?: string;
  timeZone?: string;
  backgroundPhotoUrl?: string | null;
}

export interface UpdateGroupPayload {
  name: string;
  description?: string;
  groupType?: string;
  currency?: string;
  timeZone?: string;
  backgroundPhotoUrl?: string | null;
  clearBackgroundPhoto?: boolean;
}

interface CreateGroupResponse {
  message: string;
  id: string;
  name: string;
  description?: string | null;
  groupType?: string;
  currency?: string;
  timeZone?: string;
  backgroundPhotoUrl?: string | null;
  role: string;
}

interface JoinGroupResponse {
  message: string;
  id: string;
  name: string;
  groupType?: string;
  currency?: string;
  role: string;
}

async function parseErrorMessage(response: Response): Promise<string> {
  let message = `Request failed (${response.status}).`;

  try {
    const text = await response.text();
    if (!text) return message;
    try {
      const data = JSON.parse(text);
      message =
        data.message ||
        data.title ||
        data.detail ||
        (typeof data === 'string' ? data : message);
    } catch {
      message = text;
    }
  } catch {
    // Keep default error message.
  }

  return message;
}

async function authorizedRequest<T>(
  user: User,
  endpoint: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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
    throw new Error(await parseErrorMessage(response));
  }

  return response.json() as Promise<T>;
}

function uploadFormDataWithXhr(
  url: string,
  token: string,
  uri: string,
  mimeType: string,
  fileName: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { url?: string };
          if (parsed.url) {
            resolve(parsed.url);
            return;
          }
        } catch {
          // Ignore parse error and fall through.
        }
        reject(new Error('Invalid upload response from server.'));
        return;
      }

      reject(
        new Error(xhr.responseText || `Upload failed (${xhr.status}).`)
      );
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading image.'));
    };

    const formData = new FormData();
    formData.append('file', {
      uri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);

    xhr.send(formData);
  });
}

export async function uploadImageToBackend(
  user: User,
  uri: string,
  category: 'profiles' | 'groups' | 'shopping' | 'receipts',
  mimeType = 'image/jpeg',
  fileName = `upload_${Date.now()}.jpg`,
  base64?: string | null
): Promise<string> {
  const token = await user.getIdToken();

  // Prefer base64 JSON upload on native to avoid React Native FormDataPart issues.
  if (base64) {
    const result = await authorizedRequest<{ url: string }>(
      user,
      `/api/uploads/base64?category=${encodeURIComponent(category)}`,
      'POST',
      {
        base64Data: base64,
        mimeType,
        fileName,
      }
    );
    return result.url;
  }

  const endpointUrl = `${API_BASE_URL}/api/uploads?category=${encodeURIComponent(category)}`;

  if (Platform.OS !== 'web') {
    return uploadFormDataWithXhr(endpointUrl, token, uri, mimeType, fileName);
  }

  const formData = new FormData();
  const blob = await fetch(uri).then((r) => r.blob());
  formData.append('file', blob, fileName);

  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  const data = (await response.json()) as { url: string };
  return data.url;
}

export async function syncUserWithBackend(user: User): Promise<UserProfile> {
  return authorizedRequest<UserProfile>(user, '/api/auth/me', 'GET');
}

export async function updateUserProfile(
  user: User,
  payload: {
    fullName: string;
    profilePhotoUrl?: string | null;
    clearProfilePhoto?: boolean;
  }
): Promise<UserProfile> {
  return authorizedRequest<UserProfile>(
    user,
    '/api/auth/profile',
    'PUT',
    payload
  );
}

export async function getMyGroups(user: User): Promise<Group[]> {
  return authorizedRequest<Group[]>(user, '/api/groups', 'GET');
}

export async function createGroup(
  user: User,
  payload: CreateGroupPayload
): Promise<CreateGroupResponse> {
  return authorizedRequest<CreateGroupResponse>(user, '/api/groups', 'POST', {
    name: payload.name,
    description: payload.description || null,
    groupType: payload.groupType || 'Family',
    currency: payload.currency || 'PKR',
    timeZone: payload.timeZone || 'UTC',
    backgroundPhotoUrl: payload.backgroundPhotoUrl || null,
  });
}

export async function updateGroup(
  user: User,
  groupId: string,
  payload: UpdateGroupPayload
): Promise<CreateGroupResponse> {
  return authorizedRequest<CreateGroupResponse>(
    user,
    `/api/groups/${groupId}`,
    'PUT',
    {
      name: payload.name,
      description: payload.description || null,
      groupType: payload.groupType,
      currency: payload.currency,
      timeZone: payload.timeZone,
      backgroundPhotoUrl: payload.backgroundPhotoUrl ?? null,
      clearBackgroundPhoto: Boolean(payload.clearBackgroundPhoto),
    }
  );
}

export async function getGroupMembers(
  user: User,
  groupId: string
): Promise<GroupMember[]> {
  return authorizedRequest<GroupMember[]>(
    user,
    `/api/groups/${groupId}/members`,
    'GET'
  );
}

export async function previewInvitation(code: string): Promise<InvitePreview> {
  const response = await fetch(
    `${API_BASE_URL}/api/groups/invite-preview?code=${encodeURIComponent(code.trim())}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return response.json() as Promise<InvitePreview>;
}

export async function joinGroup(
  user: User,
  inviteCode: string
): Promise<JoinGroupResponse> {
  return authorizedRequest<JoinGroupResponse>(
    user,
    '/api/groups/join',
    'POST',
    { inviteCode }
  );
}

export async function getGroupInvitations(
  user: User,
  groupId: string
): Promise<GroupInvitationRecord[]> {
  return authorizedRequest<GroupInvitationRecord[]>(
    user,
    `/api/groups/${groupId}/invitations`,
    'GET'
  );
}

export async function createGroupInvitation(
  user: User,
  groupId: string,
  payload: { email?: string; expiresInDays?: number }
): Promise<CreateInvitationResponse> {
  return authorizedRequest<CreateInvitationResponse>(
    user,
    `/api/groups/${groupId}/invitations`,
    'POST',
    {
      email: payload.email?.trim() || null,
      expiresInDays: payload.expiresInDays ?? 7,
    }
  );
}

export async function revokeGroupInvitation(
  user: User,
  groupId: string,
  invitationId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/groups/${groupId}/invitations/${invitationId}/revoke`,
    'POST'
  );
}

// ---------------- SHOPPING & CHECKOUT ----------------

export type ShoppingListStatus = 'Active' | 'Completed' | 'Archived';
export type ShoppingItemStatus =
  | 'Needed'
  | 'Purchased'
  | 'PartiallyPurchased'
  | 'Unavailable'
  | 'NotNeeded';
export type ShoppingItemPriority = 'Low' | 'Normal' | 'High';

export interface ShoppingListSummary {
  id: string;
  groupId: string;
  name: string;
  description?: string | null;
  status: ShoppingListStatus;
  createdByUserId: string;
  createdByName: string;
  assignedShopperUserId?: string | null;
  assignedShopperName?: string | null;
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  lastActivityText?: string | null;
  lastActivityAt?: string | null;
  totalItemsCount: number;
  actionableItemsCount: number;
  neededCount: number;
  purchasedCount: number;
  partialCount?: number;
  unavailableCount: number;
  notNeededCount: number;
  pendingCheckoutCount: number;
  estimatedTotal: number;
  actualTotal: number;
  progressPercent: number;
}

export interface ShoppingItemRecord {
  id: string;
  shoppingListId: string;
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  quantity: number;
  unit: string;
  estimatedPrice?: number | null;
  actualQuantity?: number | null;
  actualPrice?: number | null;
  category: string;
  priority: ShoppingItemPriority;
  status: ShoppingItemStatus;
  isUnplanned: boolean;
  addedByUserId: string;
  addedByName: string;
  assignedShopperUserId?: string | null;
  assignedShopperName?: string | null;
  purchasedByUserId?: string | null;
  purchasedByName?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  checkoutId?: string | null;
  createdAt: string;
  updatedAt: string;
  purchasedAt?: string | null;
}

export interface ShoppingCheckoutRecord {
  id: string;
  expenseId: string;
  paidByUserId: string;
  paidByName: string;
  checkedOutByUserId: string;
  checkedOutByName: string;
  itemsSubtotal: number;
  deliveryCharge: number;
  taxAmount: number;
  extraCharges: number;
  discountAmount: number;
  finalTotal: number;
  splitMethod: string;
  receiptPhotoUrl?: string | null;
  notes?: string | null;
  checkedOutAt: string;
}

export interface ShoppingListDetailsResponse {
  list: ShoppingListSummary;
  items: ShoppingItemRecord[];
  checkouts: ShoppingCheckoutRecord[];
}

export interface ConfirmCheckoutPayload {
  paidByUserId: string;
  deliveryCharge: number;
  taxAmount: number;
  extraCharges: number;
  discountAmount: number;
  splitMethod: string;
  receiptPhotoUrl?: string | null;
  notes?: string | null;
  expenseTitle?: string | null;
  markListCompleted: boolean;
  items: {
    shoppingItemId?: string;
    name: string;
    quantity: number;
    unit: string;
    price: number;
    beneficiaryUserIds?: string[];
  }[];
  allocations?: {
    userId: string;
    amount?: number;
    percentage?: number;
    quantityWeight?: number;
  }[];
}

export interface ConfirmCheckoutResponse {
  message: string;
  checkoutId: string;
  expenseId: string;
  currency: string;
  itemsSubtotal: number;
  deliveryCharge: number;
  taxAmount: number;
  extraCharges: number;
  discountAmount: number;
  finalTotal: number;
  splitMethod: string;
  listStatus: ShoppingListStatus;
}

export interface FrequentShoppingItem {
  name: string;
  description?: string | null;
  defaultQuantity: number;
  unit: string;
  estimatedPrice?: number | null;
  category: string;
  priority: ShoppingItemPriority;
  usageCount: number;
  lastUsedAt: string;
}

export interface ShoppingCheckoutDetails {
  id: string;
  shoppingListId: string;
  listName: string;
  expenseId: string;
  currency: string;
  paidByUserId: string;
  paidByName: string;
  checkedOutByUserId: string;
  checkedOutByName: string;
  itemsSubtotal: number;
  deliveryCharge: number;
  taxAmount: number;
  extraCharges: number;
  discountAmount: number;
  finalTotal: number;
  splitMethod: string;
  receiptPhotoUrl?: string | null;
  notes?: string | null;
  checkedOutAt: string;
  items: {
    id: string;
    shoppingItemId?: string | null;
    name: string;
    quantity: number;
    unit: string;
    price: number;
  }[];
  splits: {
    userId: string;
    fullName: string;
    amount: number;
    percentage?: number | null;
    quantityWeight?: number | null;
  }[];
}

export async function getShoppingLists(
  user: User,
  groupId: string,
  status: ShoppingListStatus | 'All' = 'All'
): Promise<ShoppingListSummary[]> {
  return authorizedRequest<ShoppingListSummary[]>(
    user,
    `/api/groups/${groupId}/shopping/lists?status=${encodeURIComponent(status)}`,
    'GET'
  );
}

export async function createShoppingList(
  user: User,
  groupId: string,
  payload: {
    name: string;
    description?: string | null;
    assignedShopperUserId?: string | null;
    dueDate?: string | null;
  }
): Promise<{ message: string; id: string; name: string }> {
  return authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists`,
    'POST',
    payload
  );
}

export async function getShoppingListDetails(
  user: User,
  groupId: string,
  listId: string
): Promise<ShoppingListDetailsResponse> {
  return authorizedRequest<ShoppingListDetailsResponse>(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}`,
    'GET'
  );
}

export async function updateShoppingList(
  user: User,
  groupId: string,
  listId: string,
  payload: {
    name: string;
    description?: string | null;
    assignedShopperUserId?: string | null;
    dueDate?: string | null;
    status?: ShoppingListStatus;
  }
): Promise<{ message: string; id: string }> {
  return authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}`,
    'PUT',
    payload
  );
}

export async function duplicateShoppingList(
  user: User,
  groupId: string,
  listId: string,
  name?: string
): Promise<{ message: string; id: string; name: string }> {
  return authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/duplicate`,
    'POST',
    name ? { name } : {}
  );
}

export async function archiveShoppingList(
  user: User,
  groupId: string,
  listId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/archive`,
    'POST'
  );
}

export async function restoreShoppingList(
  user: User,
  groupId: string,
  listId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/restore`,
    'POST'
  );
}

export async function deleteShoppingList(
  user: User,
  groupId: string,
  listId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}`,
    'DELETE'
  );
}

export async function addShoppingItem(
  user: User,
  groupId: string,
  listId: string,
  payload: {
    name: string;
    description?: string | null;
    photoUrl?: string | null;
    quantity: number;
    unit: string;
    estimatedPrice?: number | null;
    actualQuantity?: number | null;
    actualPrice?: number | null;
    category?: string;
    priority?: ShoppingItemPriority;
    status?: ShoppingItemStatus;
    isUnplanned?: boolean;
    assignedShopperUserId?: string | null;
    dueDate?: string | null;
    notes?: string | null;
  }
): Promise<{ message: string; id: string; name: string; status: ShoppingItemStatus }> {
  return authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/items`,
    'POST',
    payload
  );
}

export async function updateShoppingItem(
  user: User,
  groupId: string,
  listId: string,
  itemId: string,
  payload: {
    name?: string;
    description?: string | null;
    photoUrl?: string | null;
    clearPhoto?: boolean;
    quantity?: number;
    unit?: string;
    estimatedPrice?: number | null;
    clearEstimatedPrice?: boolean;
    actualQuantity?: number | null;
    actualPrice?: number | null;
    category?: string;
    priority?: ShoppingItemPriority;
    status?: ShoppingItemStatus;
    assignedShopperUserId?: string | null;
    clearAssignedShopper?: boolean;
    dueDate?: string | null;
    clearDueDate?: boolean;
    notes?: string | null;
  }
): Promise<{ message: string; id: string; status: ShoppingItemStatus }> {
  return authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/items/${itemId}`,
    'PUT',
    payload
  );
}

export async function deleteShoppingItem(
  user: User,
  groupId: string,
  listId: string,
  itemId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/items/${itemId}`,
    'DELETE'
  );
}

export async function confirmShoppingCheckout(
  user: User,
  groupId: string,
  listId: string,
  payload: ConfirmCheckoutPayload
): Promise<ConfirmCheckoutResponse> {
  return authorizedRequest<ConfirmCheckoutResponse>(
    user,
    `/api/groups/${groupId}/shopping/lists/${listId}/checkout`,
    'POST',
    payload
  );
}

export async function getFrequentShoppingItems(
  user: User,
  groupId: string
): Promise<FrequentShoppingItem[]> {
  return authorizedRequest<FrequentShoppingItem[]>(
    user,
    `/api/groups/${groupId}/shopping/frequent-items`,
    'GET'
  );
}

export async function getShoppingCheckoutDetails(
  user: User,
  groupId: string,
  checkoutId: string
): Promise<ShoppingCheckoutDetails> {
  return authorizedRequest<ShoppingCheckoutDetails>(
    user,
    `/api/groups/${groupId}/shopping/checkouts/${checkoutId}`,
    'GET'
  );
}

// ---------------- NOTIFICATIONS & PREFERENCES ----------------

export interface AppNotification {
  id: string;
  groupId?: string | null;
  groupName?: string | null;
  actorUserId?: string | null;
  type: string;
  title: string;
  body: string;
  referenceType?: string | null;
  referenceId?: string | null;
  deepLinkRoute?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  items: AppNotification[];
}

export interface NotificationPreferenceSettings {
  inAppEnabled: boolean;
  pushEnabled: boolean;
  emailEnabled: boolean;
  groupInvitesEnabled: boolean;
  shoppingUpdatesEnabled: boolean;
  shoppingAssignmentsEnabled: boolean;
  checkoutExpenseEnabled: boolean;
  settlementsEnabled: boolean;
  budgetsEnabled: boolean;
  tasksEnabled: boolean;
  inventoryEnabled: boolean;
  announcementsEnabled: boolean;
  updatedAt?: string;
}

export async function getNotifications(
  user: User,
  options?: { unreadOnly?: boolean; groupId?: string; limit?: number }
): Promise<NotificationsResponse> {
  const params = new URLSearchParams();
  if (options?.unreadOnly) params.set('unreadOnly', 'true');
  if (options?.groupId) params.set('groupId', options.groupId);
  if (options?.limit) params.set('limit', String(options.limit));
  const qs = params.toString();
  return authorizedRequest<NotificationsResponse>(
    user,
    `/api/notifications${qs ? `?${qs}` : ''}`,
    'GET'
  );
}

export async function markNotificationRead(
  user: User,
  notificationId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/notifications/${notificationId}/read`,
    'POST'
  );
}

export async function markNotificationUnread(
  user: User,
  notificationId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/notifications/${notificationId}/unread`,
    'POST'
  );
}

export async function markAllNotificationsRead(user: User): Promise<void> {
  await authorizedRequest(user, '/api/notifications/read-all', 'POST');
}

export async function deleteNotification(
  user: User,
  notificationId: string
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/notifications/${notificationId}`,
    'DELETE'
  );
}

export async function clearNotifications(user: User): Promise<void> {
  await authorizedRequest(user, '/api/notifications/clear', 'DELETE');
}

export async function getNotificationPreferences(
  user: User
): Promise<NotificationPreferenceSettings> {
  return authorizedRequest<NotificationPreferenceSettings>(
    user,
    '/api/notifications/preferences',
    'GET'
  );
}

export async function updateNotificationPreferences(
  user: User,
  payload: NotificationPreferenceSettings
): Promise<NotificationPreferenceSettings> {
  return authorizedRequest<NotificationPreferenceSettings>(
    user,
    '/api/notifications/preferences',
    'PUT',
    payload
  );
}

export async function registerDevicePushToken(
  user: User,
  payload: {
    token: string;
    tokenType: 'Expo' | 'Fcm';
    platform: string;
    deviceName?: string | null;
  }
): Promise<void> {
  await authorizedRequest(user, '/api/notifications/devices', 'POST', payload);
}

export async function sendGroupAnnouncement(
  user: User,
  groupId: string,
  payload: { title?: string; message: string }
): Promise<void> {
  await authorizedRequest(
    user,
    `/api/notifications/groups/${groupId}/announce`,
    'POST',
    payload
  );
}

export async function sendTestNotification(user: User): Promise<void> {
  await authorizedRequest(user, '/api/notifications/test', 'POST');
}
