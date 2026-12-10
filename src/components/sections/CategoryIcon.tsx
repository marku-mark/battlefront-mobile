import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { getCategoryIcon } from "@/lib/categoryIcon";

export function CategoryIcon({ category, color, size }: { category: string; color: string; size: number }) {
  const icon = getCategoryIcon(category);
  return icon ? <MaterialCommunityIcons accessible={false} name={icon} size={size} color={color} /> : null;
}
