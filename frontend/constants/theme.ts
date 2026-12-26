import { useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark';

const colors = {
  light: {
    primary: '#4B3025',
    primaryDark: '#352017',
    secondary: '#795548',
    accent: '#B77945',
    background: '#FAF7F2',
    surface: '#FFFFFF',
    surfaceSecondary: '#F0E8DE',
    text: '#302019',
    textSecondary: '#806F63',
    textMuted: '#A99A8E',
    border: '#E5D8CA',
    error: '#B7473E',
    success: '#6B7055',
    white: '#FFFFFF',
    black: '#000000',
  },
  dark: {
    primary: '#C49A75',
    primaryDark: '#A77C59',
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
  const scheme = useColorScheme();
  return scheme === 'dark' ? themes.dark : themes.light;
}

export default themes;
