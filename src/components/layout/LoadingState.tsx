import { useTheme } from "@/theme/ThemeProvider";
import { ActivityIndicator, Text, View } from "react-native";

type LoadingStateProps = {
  label: string;
};

export function LoadingState({ label }: LoadingStateProps) {
  const { colors } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" className="flex-1 items-center justify-center px-6">
      <ActivityIndicator accessible={false} color={colors.primaryText} />
      <Text className="mt-3 text-muted-foreground text-sm">{label}</Text>
    </View>
  );
}