import React, { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAppTheme } from '../constants/theme';

interface KeyboardScreenProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardVerticalOffset?: number;
  centerWhenIdle?: boolean;
  includeBottomWall?: boolean;
}

/**
 * Full-screen scrollable container with top/bottom safe-area walls that keeps
 * any focused input visible above the soft keyboard across iOS, Android, and Web.
 */
export function KeyboardScreen({
  children,
  header,
  contentContainerStyle,
  keyboardVerticalOffset = Platform.OS === 'ios' ? 8 : 0,
  centerWhenIdle = true,
  includeBottomWall = true,
}: KeyboardScreenProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollYRef = useRef(0);
  const idleHeightRef = useRef(0);
  const keyboardTopRef = useRef(Dimensions.get('window').height);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  const scrollFocusedInputIntoView = useCallback((explicitKeyboardTop?: number) => {
    const currentlyFocused = TextInput.State?.currentlyFocusedInput?.();
    if (!currentlyFocused || typeof currentlyFocused.measureInWindow !== 'function') {
      return;
    }

    const kbTop = explicitKeyboardTop ?? keyboardTopRef.current;
    currentlyFocused.measureInWindow((_x, y, _width, height) => {
      const inputBottom = y + height;
      const desiredMargin = 24;
      if (inputBottom + desiredMargin > kbTop) {
        const delta = inputBottom + desiredMargin - kbTop;
        scrollRef.current?.scrollTo({
          y: Math.max(0, scrollYRef.current + delta),
          animated: true,
        });
      }
    });
  }, []);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (event) => {
      const nextHeight = event.endCoordinates?.height ?? 0;
      const windowHeight = Dimensions.get('window').height;
      const kbTop =
        event.endCoordinates?.screenY && event.endCoordinates.screenY > 0
          ? event.endCoordinates.screenY
          : windowHeight - nextHeight;

      keyboardTopRef.current = kbTop;
      setKeyboardHeight(nextHeight);

      setTimeout(() => {
        scrollFocusedInputIntoView(kbTop);
      }, 60);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardTopRef.current = Dimensions.get('window').height;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollFocusedInputIntoView]);

  function handleLayout(event: LayoutChangeEvent) {
    const nextHeight = event.nativeEvent.layout.height;
    setContainerHeight(nextHeight);
    if (keyboardHeight === 0 && nextHeight > 0) {
      idleHeightRef.current = nextHeight;
    }
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scrollYRef.current = event.nativeEvent.contentOffset.y;
  }

  const heightShrink =
    idleHeightRef.current > 0 && containerHeight > 0
      ? idleHeightRef.current - containerHeight
      : 0;
  const osAlreadyResized =
    Platform.OS === 'android' &&
    keyboardHeight > 0 &&
    heightShrink >= keyboardHeight * 0.4;

  const isKeyboardOpen = keyboardHeight > 0;
  const androidBottomPadding =
    Platform.OS === 'android' && isKeyboardOpen && !osAlreadyResized
      ? keyboardHeight + 32
      : 28;

  const edges: ('top' | 'bottom')[] = includeBottomWall
    ? ['top', 'bottom']
    : ['top'];

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
      edges={edges}
      onLayout={handleLayout}
    >
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />

      {header ? (
        <View
          style={[
            styles.headerWrap,
            { backgroundColor: theme.colors.background },
          ]}
        >
          {header}
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          onTouchEnd={() => {
            if (isKeyboardOpen) {
              setTimeout(() => scrollFocusedInputIntoView(), 90);
            }
          }}
          contentContainerStyle={[
            styles.scrollContent,
            {
              justifyContent:
                centerWhenIdle && !isKeyboardOpen ? 'center' : 'flex-start',
              paddingBottom:
                Platform.OS === 'android'
                  ? androidBottomPadding
                  : isKeyboardOpen
                    ? 32
                    : Math.max(24, insets.bottom + 8),
            },
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom wall when keyboard is closed so content never slides behind system nav */}
      {includeBottomWall && !isKeyboardOpen ? (
        <View
          style={{
            height: Platform.OS === 'android' ? Math.max(insets.bottom, 6) : 0,
            backgroundColor: theme.colors.background,
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerWrap: {
    zIndex: 10,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 14,
  },
});
