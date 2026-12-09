import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";

type Props = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function ScreenNotice({ icon, title, message, actionLabel, onAction }: Props) {
  const { colors } = useTheme();
  return (
    <View className="items-center px-4 py-10">
      <Ionicons accessible={false} name={icon} size={28} color={colors.icon} />
      <Text accessibilityRole="header" className="mt-3 text-center text-base font-semibold text-foreground">{title}</Text>
      {!!message && <Text accessibilityLiveRegion="polite" className="mt-1 text-center text-sm text-muted-foreground">{message}</Text>}
      {actionLabel && onAction && <Pressable accessibilityRole="button" onPress={onAction} className="mt-4 min-h-12 justify-center rounded-lg bg-primary px-4 py-2" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <Text className="text-center text-sm font-semibold text-primary-foreground">{actionLabel}</Text>
      </Pressable>}
    </View>
  );
}
