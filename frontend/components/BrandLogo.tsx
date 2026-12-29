import { Image, ImageStyle, StyleProp, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../constants/theme';

type LogoVariant = 'hero' | 'header' | 'symbol';

interface BrandLogoProps {
  variant?: LogoVariant;
  size?: number;
  style?: StyleProp<ImageStyle>;
}

const ASSETS = {
  hero: {
    light: require('../assets/images/hero_login_logo_on_light_transparent_1000.png'),
    dark: require('../assets/images/hero_login_logo_on_dark_transparent_1000.png'),
  },
  header: {
    light: require('../assets/images/header_logo_on_light_transparent_800.png'),
    dark: require('../assets/images/header_logo_on_dark_transparent_800.png'),
  },
  symbol: {
    light: require('../assets/images/symbol_on_light_transparent_512.png'),
    dark: require('../assets/images/symbol_on_dark_transparent_512.png'),
  },
} as const;

const ASPECT_RATIO: Record<LogoVariant, number> = {
  hero: 1.18,
  header: 2.5,
  symbol: 1,
};

/**
 * Renders the GHAR brand logo using the light or dark asset matching the active theme.
 */
export function BrandLogo({
  variant = 'hero',
  size,
  style,
}: BrandLogoProps) {
  const { mode } = useAppTheme();
  const source = ASSETS[variant][mode];

  const defaultSize =
    variant === 'hero' ? 140 : variant === 'header' ? 36 : 44;
  const height = size ?? defaultSize;
  const width = Math.round(height * ASPECT_RATIO[variant]);

  return (
    <View style={styles.wrapper}>
      <Image
        source={source}
        style={[{ width, height }, style]}
        resizeMode="contain"
        accessibilityLabel="GHAR logo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
