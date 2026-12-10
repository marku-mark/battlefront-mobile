import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useTheme } from "@/theme/ThemeProvider";

export const replyingLabel = "Support is replying…";
const extendedWaitLabel = "Still waiting for a reply…";
const extendedWaitMs = 8_000;
const dotPulse = {
  from: { opacity: 0.45 },
  "25%": { opacity: 1 },
  "50%": { opacity: 0.45 },
  to: { opacity: 0.45 },
};

export function ReplyStatus({ startedAt, compact }: { startedAt: number; compact: boolean }) {
  const { colors, reducedMotion } = useTheme();
  const deadline = startedAt + extendedWaitMs;
  const [extended, setExtended] = useState(() => Date.now() >= deadline);

  useEffect(() => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      setExtended(true);
      return;
    }

    const timer = setTimeout(() => setExtended(true), remaining);
    return () => clearTimeout(timer);
  }, [deadline]);

  return (
    <View className={`flex-row items-center gap-2 px-4 ${compact ? "py-1" : "py-2"}`}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-row items-center gap-1 rounded-full bg-secondary px-2.5 py-2"
      >
        {[0, 140, 280].map((delay) => (
          <Animated.View
            key={delay}
            style={{
              width: 5,
              height: 5,
              borderRadius: 3,
              backgroundColor: colors.primaryText,
              ...(reducedMotion ? {} : {
                animationName: dotPulse,
                animationDuration: 1120,
                animationDelay: delay,
                animationIterationCount: "infinite",
                animationTimingFunction: "ease-in-out",
              }),
            }}
          />
        ))}
      </View>
      <Text className="flex-1 text-sm font-medium text-foreground">{extended ? extendedWaitLabel : replyingLabel}</Text>
    </View>
  );
}
