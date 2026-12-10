import Ionicons from "@expo/vector-icons/Ionicons";
import { ProductImage } from "@/components/products/ProductImage";
import { useRecyclingState } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { memo, useEffect, useRef } from "react";
import { getProductImageSource, getProductVariants, type Product } from "@/lib/data";
import { getProductStock } from "@/lib/productCatalog";
import { useCartActions } from "@/hooks/useCart";
import { useIsWishlisted, useWishlistActions } from "@/hooks/useWishlist";
import { prefetchProductById } from "@/lib/api";
import { useTheme } from "@/theme/ThemeProvider";

type ProductCardProps = {
  product: Product;
  width?: number;
  stretch?: boolean;
  onPress?: (product: Product) => void;
  onBuyNow?: (product: Product, quantity: number) => void | Promise<void>;
  buyingProductId?: string | null;
};

function formatPrice(value: number): string {
  return `₱${value.toLocaleString("en-PH")}`;
}

function ProductCardView({ product, width = 150, stretch = false, onPress, onBuyNow, buyingProductId }: ProductCardProps) {
  const { addItem } = useCartActions();
  const toggleWishlist = useWishlistActions();
  const { colors, reducedMotion } = useTheme();
  const { fontScale } = useWindowDimensions();
  const adding = useRef<string | null>(null);
  const currentId = useRef<string | null>(product.id);
  currentId.current = product.id;
  const [isAdding, setIsAdding] = useRecyclingState(false, [product.id]);
  const [addedQuantity, setAddedQuantity] = useRecyclingState<number | null>(null, [product.id]);
  const [quantity, setQuantity] = useRecyclingState(1, [product.id]);
  const [quantityExpanded, setQuantityExpanded] = useRecyclingState(false, [product.id]);
  const feedbackTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wishlisted = useIsWishlisted(product.id);

  useEffect(() => {
    currentId.current = product.id;
    return () => {
      if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
      currentId.current = null;
    };
  }, [product.id]);

  async function handleQuickAdd() {
    if (getProductVariants(product).length) { onPress?.(product); return; }
    const id = product.id;
    if (adding.current === id || purchaseDisabled) return;
    adding.current = id;
    setIsAdding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    try {
      const succeeded = await addItem(product, selectedQuantity, variants[0] ?? null);
      if (!succeeded || currentId.current !== id) return;
      setAddedQuantity(selectedQuantity);
      if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
      feedbackTimeout.current = setTimeout(() => {
        if (currentId.current === id) setAddedQuantity(null);
        feedbackTimeout.current = null;
      }, 1400);
    } finally {
      if (adding.current === id) adding.current = null;
      if (currentId.current === id) setIsAdding(false);
    }
  }
  const hasDiscount =
    product.originalPrice !== undefined && product.originalPrice > product.price;
  const rating = product.rating ?? 0;
  const reviewCount = product.reviewCount ?? 0;
  const hasRating = rating > 0 && reviewCount > 0;
  const stock = getProductStock(product);
  const stockCount = product.availability === "out_of_stock" ||
    (product.availability !== "unavailable" && Number.isInteger(product.stockQuantity))
    ? stock.maxQuantity
    : null;
  const selectedQuantity = Math.min(quantity, stock.maxQuantity);
  const justAdded = addedQuantity !== null;
  const isBuyingThisProduct = buyingProductId === product.id;
  const purchaseDisabled = selectedQuantity === 0 || isAdding || buyingProductId != null;
  const variants = getProductVariants(product);
  const canChangeQuantity = stock.maxQuantity > 1 && variants.length === 0;
  const addIcon = justAdded ? "checkmark" : variants.length && onBuyNow ? "options-outline" : "cart-outline";
  const addLabel = isAdding ? "Adding..." : justAdded
    ? (onBuyNow && addedQuantity > 1 ? `Added ${addedQuantity}` : "Added")
    : variants.length ? "Options" : "Add";
  const subtotal = selectedQuantity > 1 && variants.length === 0 ? formatPrice(product.price * selectedQuantity) : null;
  const discountPct = hasDiscount
    ? Math.round(
        ((product.originalPrice! - product.price) / product.originalPrice!) * 100
      )
    : 0;
  const isHotPick = hasDiscount || (product.sold !== undefined && product.sold > 120);

  const wishlistButton = (
    <Pressable
      accessibilityLabel={`${wishlisted ? "Remove" : "Add"} ${product.name} ${wishlisted ? "from" : "to"} wishlist`}
      accessibilityRole="button"
      accessibilityState={{ selected: wishlisted }}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        toggleWishlist(product.id);
      }}
      className={onBuyNow ? "min-h-12 min-w-12 max-w-full justify-center" : "h-12 w-12 items-center justify-center rounded-lg border border-border"}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
    >
      {onBuyNow ? (
        <View className={`min-h-7 min-w-[70px] flex-row items-center justify-center gap-1.5 rounded-md px-1 ${wishlisted ? "bg-primary/10" : ""}`}>
          <Ionicons accessible={false} name={wishlisted ? "heart" : "heart-outline"} size={15} color={wishlisted ? colors.primaryText : colors.foreground} />
          <Text className={`shrink text-xs font-semibold ${wishlisted ? "text-primary-text" : "text-foreground"}`}>
            {wishlisted ? "Saved" : "Wishlist"}
          </Text>
        </View>
      ) : (
        <Ionicons accessible={false} name={wishlisted ? "heart" : "heart-outline"} size={20} color={wishlisted ? colors.primaryText : colors.foreground} />
      )}
    </Pressable>
  );

  return (
    <View style={{ width, flex: stretch ? 1 : undefined }} className={stretch ? "self-stretch" : "self-start"}>
      <View style={{ flex: stretch ? 1 : undefined }} className="rounded-lg overflow-hidden bg-card border border-border ">
        <Pressable
          accessibilityLabel={`View details for ${product.name}${onBuyNow ? "" : `. ${stock.statusLabel}`}`}
          accessibilityRole="button"
          accessibilityHint="Opens product details"
          onPressIn={() => prefetchProductById(product.id)}
          onPress={() => onPress?.(product)}
          style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1, flex: stretch ? 1 : undefined })}
        >
          <View className="relative">
            <ProductImage
              source={getProductImageSource(product.image)}
              accessibilityLabel={`${product.name} product image`}
              accessible
              style={{ width: "100%", height: onBuyNow ? Math.min(width * 0.96, 220) : width * 0.96 }}
              resizeMode="contain"
              className="bg-secondary"
            />

            {hasDiscount && (
              <View className="absolute top-2 left-2 bg-ring rounded-full px-2 py-1">
                <Text className="text-primary-foreground text-xs font-bold uppercase tracking-[0.08em]">
                  -{discountPct}%
                </Text>
              </View>
            )}

            {!hasDiscount && isHotPick && (
              <View className="absolute top-2 left-2 bg-primary/90 rounded-full px-2 py-1">
                <Text className="text-primary-foreground text-xs font-bold uppercase tracking-[0.08em]">
                  Hot
                </Text>
              </View>
            )}
          </View>

          <View className={onBuyNow ? "px-2.5 pt-2.5 pb-1" : "px-2.5 pt-2.5 pb-3"}>
            <Text
              numberOfLines={2}
              className="text-foreground text-sm font-semibold leading-5"
              style={onBuyNow ? { minHeight: 40 * fontScale } : undefined}
            >
              {product.name}
            </Text>

            <View className="flex-row flex-wrap items-end gap-1.5 mt-2">
              <Text className="text-primary-text text-base font-bold tabular-nums">
                {formatPrice(product.price)}
              </Text>
              {hasDiscount && (
                <Text className="text-muted-foreground text-xs line-through mb-[1px]">
                  {formatPrice(product.originalPrice!)}
                </Text>
              )}
            </View>

            {(!onBuyNow || hasRating) && (
              <View className="mt-1.5 flex-row items-center gap-1">
                {hasRating ? (
                  <>
                    <Ionicons name="star" size={12} color={colors.rating} />
                    <Text className="text-foreground text-xs font-semibold">{rating.toFixed(1)}</Text>
                    <Text className="text-muted-foreground text-xs">({reviewCount})</Text>
                  </>
                ) : !onBuyNow && (
                  <Text className="text-muted-foreground text-xs">No reviews</Text>
                )}
              </View>
            )}
            {!onBuyNow && (
              <View className="mt-2 flex-row items-center gap-1">
                <View className={`h-1.5 w-1.5 rounded-full ${stock.maxQuantity > 0 ? "bg-success" : "bg-danger"}`} />
                <Text className={`flex-1 text-xs ${stock.maxQuantity > 0 ? "text-muted-foreground" : "text-danger"}`}>
                  {stock.statusLabel}
                </Text>
              </View>
            )}
          </View>
        </Pressable>
        {onBuyNow && (
          <View className="mx-2.5 flex-row flex-wrap items-center justify-between gap-x-2">
            <Text
              accessibilityLabel={stockCount === null ? "Stock quantity unknown" : `Stock quantity: ${stockCount}`}
              className="text-xs font-medium tabular-nums text-muted-foreground"
            >
              Stock <Text className="font-semibold text-foreground">{stockCount ?? "—"}</Text>
            </Text>
            {wishlistButton}
          </View>
        )}
        <View className={onBuyNow
          ? "mx-2.5 flex-row overflow-hidden rounded-lg border border-control-border bg-card"
          : "flex-row items-center gap-1.5 px-2.5 pb-2.5"
        }>
          {onBuyNow ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Quantity for ${product.name}: ${selectedQuantity}`}
              accessibilityHint={canChangeQuantity ? "Shows quantity controls and shortcuts" : undefined}
              accessibilityState={{ expanded: canChangeQuantity && quantityExpanded, disabled: !canChangeQuantity }}
              disabled={!canChangeQuantity}
              onPress={() => setQuantityExpanded(!quantityExpanded)}
              className="min-h-12 min-w-12 flex-row items-center justify-center gap-1 border-r border-border bg-secondary px-1.5"
              style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
            >
              <Text className="text-xs font-semibold tabular-nums text-foreground">Qty {selectedQuantity}</Text>
              {canChangeQuantity && <Ionicons accessible={false} name={quantityExpanded ? "chevron-up" : "chevron-down"} size={12} color={colors.foreground} />}
            </Pressable>
          ) : wishlistButton}
          <Pressable
            accessibilityLabel={variants.length ? `Choose options for ${product.name}` : `${justAdded ? "Add another" : "Add"} ${selectedQuantity} ${product.name} to cart`}
            accessibilityHint={variants.length ? "Opens product details to choose options" : `Adds ${selectedQuantity} ${selectedQuantity === 1 ? "unit" : "units"} to your cart`}
            accessibilityRole="button"
            accessibilityState={{ disabled: purchaseDisabled, busy: isAdding }}
            disabled={purchaseDisabled}
            onPress={handleQuickAdd}
            className={`min-h-12 flex-1 items-center justify-center px-1 py-2 ${onBuyNow ? "" : "rounded-lg bg-primary"}`}
            style={({ pressed }) => ({ opacity: purchaseDisabled ? 0.55 : pressed ? 0.8 : 1 })}
          >
            <Animated.View
              key={addedQuantity ?? "add"}
              entering={reducedMotion ? undefined : FadeInDown.duration(180)}
              exiting={reducedMotion ? undefined : FadeOutUp.duration(120)}
              style={{ maxWidth: "100%" }}
            >
              <View className="max-w-full flex-row items-center justify-center gap-1.5">
                {(onBuyNow || width >= 165) && !isAdding && (
                  <Ionicons
                    accessible={false}
                    name={addIcon}
                    size={onBuyNow ? 17 : 20}
                    color={onBuyNow ? colors.primaryText : colors.primaryForeground}
                  />
                )}
                <Text className={`shrink text-center text-sm font-semibold ${onBuyNow ? "text-primary-text" : "text-primary-foreground"}`}>
                  {addLabel}
                </Text>
              </View>
            </Animated.View>
          </Pressable>
        </View>
        {onBuyNow && quantityExpanded && canChangeQuantity && (
          <View className="mx-2.5 mt-1 rounded-lg border border-border bg-secondary px-1">
            <View className="flex-row items-center">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Decrease quantity for ${product.name}`}
                accessibilityState={{ disabled: selectedQuantity <= 1 }}
                disabled={selectedQuantity <= 1}
                onPress={() => setQuantity(Math.max(1, selectedQuantity - 1))}
                className="h-12 w-12 items-center justify-center"
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons accessible={false} name="remove" size={18} color={selectedQuantity <= 1 ? colors.muted : colors.foreground} />
              </Pressable>
              <Text accessibilityLiveRegion="polite" className="flex-1 text-center text-sm font-bold text-foreground">{selectedQuantity}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase quantity for ${product.name}`}
                accessibilityState={{ disabled: selectedQuantity >= stock.maxQuantity }}
                disabled={selectedQuantity >= stock.maxQuantity}
                onPress={() => setQuantity(Math.min(stock.maxQuantity, selectedQuantity + 1))}
                className="h-12 w-12 items-center justify-center"
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons accessible={false} name="add" size={18} color={selectedQuantity >= stock.maxQuantity ? colors.muted : colors.foreground} />
              </Pressable>
            </View>
            <View className="flex-row gap-1 border-t border-border">
              {[
                { label: "1", value: 1 },
                { label: "Max", value: stock.maxQuantity },
              ].map(({ label, value }) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityLabel={`Set quantity for ${product.name} to ${value}`}
                  accessibilityState={{ selected: selectedQuantity === value }}
                  onPress={() => {
                    setQuantity(value);
                    setQuantityExpanded(false);
                  }}
                  className="min-h-12 flex-1 items-center justify-center"
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
                >
                  <Text className={`text-xs font-bold ${selectedQuantity === value ? "text-primary-text" : "text-foreground"}`}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {onBuyNow && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Buy ${selectedQuantity} ${product.name} now`}
            accessibilityHint={variants.length ? "Opens product details to choose options" : subtotal ? `Product subtotal: ${subtotal}. Opens checkout` : "Opens checkout"}
            accessibilityState={{ disabled: purchaseDisabled, busy: isBuyingThisProduct }}
            disabled={purchaseDisabled}
            onPress={() => variants.length ? onPress?.(product) : void onBuyNow(product, selectedQuantity)}
            className="mx-2.5 mb-1 mt-1 min-h-12 justify-center"
            style={({ pressed }) => ({ opacity: purchaseDisabled ? 0.55 : pressed ? 0.8 : 1 })}
          >
            <View className={`min-h-10 flex-row flex-wrap items-center gap-x-2 rounded-lg bg-primary px-2.5 py-1.5 ${subtotal && !isBuyingThisProduct ? "justify-between" : "justify-center"}`}>
              <View className="max-w-full shrink flex-row items-center gap-1.5">
                <Text className="shrink text-center text-sm font-semibold text-primary-foreground">
                  {isBuyingThisProduct ? "Opening..." : "Buy now"}
                </Text>
                {!isBuyingThisProduct && <Ionicons accessible={false} name="arrow-forward" size={17} color={colors.primaryForeground} />}
              </View>
              {subtotal && !isBuyingThisProduct && (
                <Text className="shrink text-xs font-semibold tabular-nums text-primary-foreground">
                  {subtotal}
                </Text>
              )}
            </View>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export const ProductCard = memo(ProductCardView);
