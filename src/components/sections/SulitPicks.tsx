import { Text, View, useWindowDimensions } from "react-native";
import type { Product } from "@/lib/data";
import { getGridCardWidth, getResponsiveLayout } from "@/lib/responsive";
import { ProductCard } from "./ProductCard";

type SulitPicksProps = {
  products: Product[];
  onSelectProduct?: (product: Product) => void;
  title?: string;
  onBuyNow?: (product: Product, quantity: number) => void | Promise<void>;
  buyingProductId?: string | null;
  onSelectRecommendedProduct?: (product: Product, position: number) => void;
};

export function SulitPicks({ products, onSelectProduct, title = "Sulit Picks", onSelectRecommendedProduct, onBuyNow, buyingProductId }: SulitPicksProps) {
  const { width, fontScale } = useWindowDimensions();
  const productColumns = onBuyNow && width < 350 ? 1 : getResponsiveLayout(width, fontScale).productColumns;
  const cardWidth = getGridCardWidth(width, productColumns);
  if (products.length === 0) return null;

  return (
    <View className="mt-6">
      <View className="px-4 mb-3">
        <Text accessibilityRole="header" className="text-foreground font-bold text-lg">{title}</Text>
      </View>
      {Array.from({ length: Math.ceil(products.length / productColumns) }, (_, row) => (
        <View key={row} className="flex-row items-stretch px-2.5 pb-3">
          {products.slice(row * productColumns, (row + 1) * productColumns).map((product, column) => (
            <View key={product.id} style={{ width: cardWidth + 12, paddingHorizontal: 6 }}>
              <ProductCard
                product={product}
                width={cardWidth}
                stretch
                onBuyNow={onBuyNow}
                buyingProductId={buyingProductId}
                onPress={onSelectRecommendedProduct
                  ? (selected) => onSelectRecommendedProduct(selected, row * productColumns + column + 1)
                  : onSelectProduct}
              />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
