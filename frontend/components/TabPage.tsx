import React from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardScreen } from './KeyboardScreen';
import { SharedHeader } from './SharedHeader';

interface TabPageProps {
  subtitle?: string;
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Shared layout wrapper for all 5 bottom-tab screens:
 * enforces top safe-area wall, renders SharedHeader, adds bottom clearance above
 * the floating pill navigation bar, and provides dynamic keyboard-aware scrolling.
 */
export function TabPage({
  subtitle,
  children,
  contentContainerStyle,
}: TabPageProps) {
  const insets = useSafeAreaInsets();
  const floatingTabClearance = Math.max(insets.bottom + 94, 102);

  return (
    <KeyboardScreen
      includeBottomWall={false}
      centerWhenIdle={false}
      header={<SharedHeader subtitle={subtitle} />}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: floatingTabClearance },
        contentContainerStyle,
      ]}
    >
      {children}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
});
