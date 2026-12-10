import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Keyboard, Platform, ScrollView, TextInput, View, useWindowDimensions, type KeyboardMetrics, type LayoutChangeEvent, type ScrollViewInstance, type ScrollViewProps, type ViewInstance, type ViewProps } from "react-native";
import { keyboardOverlap } from "@/lib/keyboardLayout";

export const keyboardDismissMode = Platform.OS === "ios" ? "interactive" : "on-drag";

export function useKeyboardViewport(active: boolean) {
  const window = useWindowDimensions();
  const ref = useRef<ViewInstance>(null);
  const [bounds, setBounds] = useState({ bottom: window.height, height: window.height, width: window.width });
  const [frame, setFrame] = useState<KeyboardMetrics | undefined>();
  const measure = useCallback(() => {
    ref.current?.measureInWindow((_x, y, width, height) => {
      const bottom = y + height;
      if (height > 0) {
        setBounds((current) => current.bottom === bottom && current.height === height && current.width === width ? current : { bottom, height, width });
      }
    });
  }, []);

  useEffect(() => {
    if (!active) { setFrame(undefined); return; }
    setFrame(Keyboard.metrics?.() ?? undefined);
    measure();
    const update = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidShow", ({ endCoordinates }) => {
      setFrame(endCoordinates.height > 0 ? endCoordinates : undefined);
      measure();
    });
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setFrame(undefined));
    return () => { update.remove(); hide.remove(); };
  }, [active, measure]);

  // Floating keyboards leave most of the window usable, so they do not resize the full viewport.
  const docked = active && frame && frame.width >= bounds.width * 0.9;
  return { ref, measure, height: bounds.height, overlap: keyboardOverlap(bounds.bottom, docked ? frame.screenY : null), keyboardOpen: Boolean(docked) };
}

export function KeyboardViewport({ children, className, style }: Pick<ViewProps, "style"> & { children: ReactNode; className?: string }) {
  const focused = useIsFocused();
  const { ref, measure, overlap } = useKeyboardViewport(focused);
  return (
    <View ref={ref} collapsable={false} style={{ flex: 1 }} onLayout={measure}>
      <View className={className} style={[{ flex: 1 }, style, overlap > 0 && { paddingBottom: overlap }]}>{children}</View>
    </View>
  );
}

export function FormScrollView({ ref, onLayout, onScroll, onFocus, ...props }: ScrollViewProps & { ref?: React.Ref<ScrollViewInstance> }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const field = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput> | null>(null);

  const revealField = useCallback(() => {
    const input = field.current;
    if (!input || !Keyboard.isVisible()) return;
    requestAnimationFrame(() => {
      const currentScroll = scroll.current;
      if (!currentScroll || input !== TextInput.State.currentlyFocusedInput()) return;
      currentScroll.getNativeScrollRef()?.measureInWindow((_x, scrollTop, _width, scrollHeight) => {
        input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
          if (!inputHeight || input !== TextInput.State.currentlyFocusedInput()) return;
          const clearance = 16;
          const amountBelow = inputTop + inputHeight + clearance - (scrollTop + scrollHeight);
          const amountAbove = scrollTop + clearance - inputTop;
          if (amountBelow > 0 || amountAbove > 0) {
            currentScroll.scrollTo({ y: Math.max(0, offset.current + (amountBelow > 0 ? amountBelow : -amountAbove)), animated: false });
          }
        });
      });
    });
  }, []);

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidShow", revealField);
    return () => subscription.remove();
  }, [revealField]);

  const attachScroll = useCallback((value: ScrollViewInstance | null) => {
    scroll.current = value;
    if (typeof ref === "function") return ref(value);
    if (ref) ref.current = value;
  }, [ref]);

  return <ScrollView {...props} ref={attachScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode={keyboardDismissMode} scrollEventThrottle={16}
    onFocus={(event) => { field.current = TextInput.State.currentlyFocusedInput(); onFocus?.(event); revealField(); }}
    onLayout={(event: LayoutChangeEvent) => { onLayout?.(event); revealField(); }}
    onScroll={(event) => { offset.current = event.nativeEvent.contentOffset.y; onScroll?.(event); }} />;
}
