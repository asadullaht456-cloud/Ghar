import * as ImagePicker from 'expo-image-picker';
import { API_BASE_URL } from './firebase';

export interface PickedImage {
  uri: string;
  mimeType: string;
  fileName: string;
  base64?: string | null;
}

/**
 * Resolves a stored media path (e.g. `/uploads/profiles/abc.jpg` or full URL)
 * to a loadable URI for React Native `<Image />`.
 */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('preset:')) return null;

  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${API_BASE_URL}${trimmed}`;
  }

  return `${API_BASE_URL}/${trimmed}`;
}

export async function pickImageFromGallery(
  aspect: [number, number] = [1, 1]
): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      'Photo library permission is required to choose a picture.'
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.75,
    base64: true,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    mimeType: asset.mimeType || 'image/jpeg',
    fileName: asset.fileName || `photo_${Date.now()}.jpg`,
    base64: asset.base64 ?? null,
  };
}

export async function captureImageWithCamera(
  aspect: [number, number] = [1, 1]
): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera permission is required to take a picture.');
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.75,
    base64: true,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    mimeType: asset.mimeType || 'image/jpeg',
    fileName: asset.fileName || `camera_${Date.now()}.jpg`,
    base64: asset.base64 ?? null,
  };
}
