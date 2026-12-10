import { CategoryIcon } from "./CategoryIcon";
import { FlatList, Pressable, Text, View } from "react-native";
import type { Category } from "@/lib/data";
import { useTheme } from "@/theme/ThemeProvider";

type CategoriesProps = {
  categories: Category[];
  onSelect?: (category: Category) => void;
  onBrowseAll?: () => void;
};

export function Categories({ categories, onSelect, onBrowseAll }: CategoriesProps) {
  const { colors } = useTheme();

  return (
    <View className="mt-6">
      <View className="flex-row flex-wrap items-center justify-between gap-2 px-4 mb-2">
        <Text accessibilityRole="header" className="flex-1 text-foreground font-bold text-lg">Shop by category</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Browse all categories"
          className="min-h-12 justify-center px-2"
          onPress={onBrowseAll}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          <Text className="text-primary-text text-sm font-semibold">
            Browse all
          </Text>
        </Pressable>
      </View>
      <FlatList
        data={categories}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, alignItems: "flex-start" }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Browse ${item.name} category`}
            onPress={() => onSelect?.(item)}
            className="min-h-12 w-[90px] items-center"
            style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}
          >
            <View className="h-14 w-14 items-center justify-center rounded-lg border border-border bg-secondary">
              <CategoryIcon category={item.name} size={26} color={colors.foreground} />
            </View>
            <Text
              className="text-muted-foreground text-xs mt-1.5 text-center leading-4"
            >
              {item.name}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
