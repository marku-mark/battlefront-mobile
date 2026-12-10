import type { ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";

const maxContentWidth = 760;
const contentInset = 16;
const launcherClearance = 76;

export function PurchaseFooter({ children, bottomInset = 12 }: {
  children: ReactNode;
  bottomInset?: number;
}) {
  const { width } = useWindowDimensions();
  const outerGutter = Math.max(0, (width - maxContentWidth) / 2);

  return (
    <View className="border-t border-border bg-card">
      <View
        className="w-full self-center gap-2 pt-3"
        style={{
          maxWidth: maxContentWidth,
          paddingLeft: contentInset,
          paddingRight: Math.max(contentInset, launcherClearance - outerGutter),
          paddingBottom: bottomInset,
        }}
      >
        {children}
      </View>
    </View>
  );
}
