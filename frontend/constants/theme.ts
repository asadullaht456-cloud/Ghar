import { useThemePreference } from '../contexts/ThemePreferenceContext';

export type ThemeMode = 'light' | 'dark';

const colors = {
  light: {
    primary: '#3B241A',
    primaryDark: '#2B1B14',
    onPrimary: '#FFFFFF',
    secondary: '#6F4E37',
    accent: '#C68B59',
    background: '#F5EFE6',
    surface: '#FFFFFF',
    surfaceSecondary: '#EDE3D6',
    text: '#2B1B14',
    textSecondary: '#736054',
    textMuted: '#9E8E82',
    border: '#E2D4C3',
    error: '#B7473E',
    success: '#6B7055',
    white: '#FFFFFF',
    black: '#000000',
  },
  dark: {
    primary: '#C68B59',
    primaryDark: '#A77C59',
    onPrimary: '#1C1512',
    secondary: '#B99A80',
    accent: '#D6A36B',
    background: '#1C1512',
    surface: '#29201B',
    surfaceSecondary: '#382B23',
    text: '#F5EDE5',
    textSecondary: '#C1AC99',
    textMuted: '#958273',
    border: '#49382D',
    error: '#E17D72',
    success: '#A6A17D',
    white: '#FFFFFF',
    black: '#000000',
  },
};

export type AppTheme = {
  mode: ThemeMode;
  colors: typeof colors.light;
};

export const themes: Record<ThemeMode, AppTheme> = {
  light: { mode: 'light', colors: colors.light },
  dark: { mode: 'dark', colors: colors.dark },
};

export function useAppTheme(): AppTheme {
  const { resolvedMode } = useThemePreference();
  return themes[resolvedMode];
}

export default themes;
