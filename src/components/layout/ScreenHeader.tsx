import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { LogoMark } from "@/components/layout/LogoMark";

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
};

export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const iconColor = colors.foreground;

  return (
    <View
      className="border-b border-border bg-background px-4 pb-4"
      style={{ paddingTop: Math.max(insets.top, 12) }}
    >
      <View className="min-h-12 flex-row flex-wrap items-center gap-3">
        {onBack && (
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={onBack}
            className="h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <Ionicons name="arrow-back" size={20} color={iconColor} />
          </Pressable>
        )}

        {!onBack && <LogoMark variant="symbol" size={36} />}
        <View className="min-w-24 flex-1">
          <Text accessibilityRole="header" className="text-foreground text-2xl font-bold">
            {title}
          </Text>
          {subtitle && (
            <Text className="text-muted-foreground text-sm mt-1">
              {subtitle}
            </Text>
          )}
        </View>

        {right}
      </View>
    </View>
  );
}
