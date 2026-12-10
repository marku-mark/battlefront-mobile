import { PurchaseFooter } from "@/components/layout/PurchaseFooter";
import { FormScrollView, KeyboardViewport } from "@/components/layout/KeyboardViewport";
import { ProductImage } from "@/components/products/ProductImage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useRef, useState, type ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getProductImageSource, getProductVariants, type Product } from "@/lib/data";
import { getProductFacts, getProductStock } from "@/lib/productCatalog";
import { useTheme } from "@/theme/ThemeProvider";
import { useWishlist } from "@/hooks/useWishlist";
import { useChat } from "@/hooks/useChat";
import { getResponsiveLayout, MAX_CONTENT_WIDTH } from "@/lib/responsive";
import * as Clipboard from "expo-clipboard";
import { useToast } from "@/hooks/useToast";

type ProductDetailsProps = {
  refreshError?: boolean;
  onRetry?: () => void;
  product: Product;
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  onAddToCart: (product: Product, quantity: number, variant?: string | null) => void | Promise<void>;
  onBuyNow: (product: Product, quantity: number) => void | Promise<void>;
  isBuyingNow: boolean;
  onCompare?: (productId: string) => void;
  onClose?: () => void;
};


function formatPrice(value: number): string {
  return `₱${value.toLocaleString("en-PH")}`;
}

export function ProductDetails({ refreshError = false, onRetry, product, quantity, onQuantityChange, onAddToCart, onBuyNow, isBuyingNow, onCompare, onClose }: ProductDetailsProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  async function copyProductName() {
    try {
      await Clipboard.setStringAsync(product.name);
      showToast("Product name copied");
    } catch {
      showToast("Could not copy product name", "error");
    }
  }
  const purchasePending = useRef(false);
  async function purchase(action: "cart" | "buy-now") {
    if (purchasePending.current || purchaseDisabled) return;
    purchasePending.current = true;
    try {
      if (action === "buy-now") await onBuyNow(product, selectedQuantity);
      else {
        setIsAdding(true);
        await onAddToCart(product, selectedQuantity, selectedVariant);
      }
    } finally {
      purchasePending.current = false;
      setIsAdding(false);
    }
  }
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const layout = getResponsiveLayout(width);
  const useTwoColumnLayout = width >= 760;
  const imageWidth = useTwoColumnLayout
    ? Math.min(560, (layout.contentWidth - 72) * 0.44)
    : Math.min(layout.contentWidth, layout.isTablet ? 560 : width);
  const { isWishlisted, toggleWishlist } = useWishlist();
  const variants = getProductVariants(product);
  const [selectedVariant, setSelectedVariant] = useState(variants[0] ?? null);
  const [specificationsOpen, setSpecificationsOpen] = useState(false);
  const [compatibilityOpen, setCompatibilityOpen] = useState(false);
  const { open: openChat } = useChat();
  const wishlisted = isWishlisted(product.id);
  const hasDiscount = product.originalPrice !== undefined && product.originalPrice > product.price;
  const discount = hasDiscount ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100) : 0;
  const stock = getProductStock(product);
  const selectedQuantity = stock.maxQuantity > 0 ? Math.max(1, Math.min(quantity, stock.maxQuantity)) : 0;
  const purchaseDisabled = isAdding || isBuyingNow || selectedQuantity === 0 || (variants.length > 0 && !selectedVariant);
  const facts = getProductFacts(product);
  const subtotal = product.price * selectedQuantity;

  return (
    <View className="flex-1 bg-background">
      {refreshError && <Pressable accessibilityRole="button" onPress={onRetry} className="px-4 py-3"><Text className="text-danger text-sm">Could not update this product. Showing saved details. Tap to retry.</Text></Pressable>}
      <View className="flex-row items-center justify-between px-4 pb-3 border-b border-border" style={{ paddingTop: Math.max(insets.top, 12) }}>
        <Pressable accessibilityLabel="Close product details" accessibilityRole="button" onPress={onClose} className="w-12 h-12 items-center justify-center">
          <Ionicons name="arrow-back" size={22} color={colors.foreground} />
        </Pressable>
        <Text accessibilityRole="header" className="flex-1 text-center text-foreground text-base font-semibold">Product details</Text>
        <Pressable accessibilityLabel={`${wishlisted ? "Remove" : "Add"} ${product.name} ${wishlisted ? "from" : "to"} wishlist`} accessibilityRole="button" accessibilityState={{ selected: wishlisted }} onPress={() => toggleWishlist(product.id)} className="w-12 h-12 items-center justify-center rounded-lg border border-border bg-secondary">
          <Ionicons name={wishlisted ? "heart" : "heart-outline"} size={21} color={wishlisted ? colors.primary : colors.foreground} />
        </Pressable>
      </View>

      <KeyboardViewport>
        <FormScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28, width: "100%", maxWidth: MAX_CONTENT_WIDTH, alignSelf: "center" }}>
          <View
            className={useTwoColumnLayout ? "self-center w-full flex-row items-start gap-6 px-6" : "w-full"}
            style={{ maxWidth: MAX_CONTENT_WIDTH }}
          >
            <View style={{ width: useTwoColumnLayout ? imageWidth : "100%", maxWidth: useTwoColumnLayout ? 560 : undefined, alignSelf: useTwoColumnLayout ? undefined : "center" }}>
              <ProductImage source={getProductImageSource(product.image)} accessibilityLabel={`${product.name} product image`} accessible style={{ width: imageWidth, height: imageWidth }} className="self-center bg-card" resizeMode="contain" />
            </View>

          <View className={useTwoColumnLayout ? "flex-1 pt-5" : "self-center w-full px-4 pt-5"} style={{ maxWidth: 760 }}>
            <View className="flex-row items-start justify-between gap-3">
              <Text accessibilityRole="header" selectable className="flex-1 text-foreground text-xl font-bold leading-7">{product.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Copy product name" onPress={() => void copyProductName()} className="h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary"><Ionicons name="copy-outline" size={17} color={colors.foreground} /></Pressable>
              {hasDiscount && <View className="bg-ring rounded-full px-2 py-1"><Text className="text-primary-foreground text-xs font-bold">-{discount}%</Text></View>}
            </View>
            <View className="flex-row items-baseline gap-2 mt-3"><Text selectable className="text-primary-text text-2xl font-bold">{formatPrice(product.price)}</Text>{hasDiscount && <Text className="text-muted-foreground text-sm line-through">{formatPrice(product.originalPrice!)}</Text>}</View>

            <View className="mt-2 flex-row items-center gap-2">
              <View className={`h-1.5 w-1.5 rounded-full ${stock.maxQuantity > 0 ? "bg-success" : "bg-danger"}`} />
              <Text className={`text-sm ${stock.maxQuantity > 0 ? "text-foreground" : "text-danger"}`}>{stock.statusLabel}</Text>
            </View>

            {variants.length > 0 && <View className="mt-5"><View className="flex-row items-center justify-between mb-2"><Text className="text-foreground text-sm font-semibold">Choose an option</Text><Text className="text-muted-foreground text-xs">{selectedVariant ?? "Select"}</Text></View><View className="flex-row flex-wrap gap-2">{variants.map((variant) => <Pressable key={variant} accessibilityRole="radio" accessibilityLabel={`${variant} option`} accessibilityState={{ checked: selectedVariant === variant }} onPress={() => setSelectedVariant(variant)} className={`min-h-12 justify-center rounded-lg border px-3 py-2 ${selectedVariant === variant ? "border-primary bg-primary/10" : "border-border bg-secondary"}`}><Text className={`text-xs font-semibold ${selectedVariant === variant ? "text-primary-text" : "text-foreground"}`}>{variant}</Text></Pressable>)}</View></View>}

            {product.sold !== undefined && <View className="mt-4 flex-row"><InfoChip icon="trending-up-outline" label={`${product.sold} sold`} color={colors.icon} /></View>}
            <View className="flex-row flex-wrap items-center justify-between gap-2 mt-4"><Text className="text-foreground text-sm font-semibold">Quantity</Text><View className="flex-row items-center border border-border rounded-lg overflow-hidden bg-secondary"><QuantityButton icon="remove" accessibilityLabel="Decrease quantity" color={colors.foreground} disabled={selectedQuantity <= 1} onPress={() => onQuantityChange(Math.max(1, selectedQuantity - 1))} /><Text className="text-foreground text-sm font-semibold min-w-[36px] text-center">{selectedQuantity}</Text><QuantityButton icon="add" accessibilityLabel="Increase quantity" color={colors.foreground} disabled={selectedQuantity >= stock.maxQuantity} onPress={() => onQuantityChange(Math.min(stock.maxQuantity, selectedQuantity + 1))} /></View></View>
            {onCompare && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Compare ${product.name} with other products`}
                onPress={() => onCompare(product.id)}
                className="mt-4 min-h-12 flex-row items-center justify-center gap-2 rounded-lg border border-border bg-secondary"
              >
                <Ionicons name="git-compare-outline" size={16} color={colors.foreground} />
                <Text className="text-foreground text-xs font-semibold">Compare products</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={(event) => openChat(event.nativeEvent.target)} className="mt-3 min-h-12 flex-row items-center justify-center gap-2 border-b border-border">
              <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.foreground} />
              <Text className="text-foreground text-sm font-semibold">Ask Battlefront support</Text>
            </Pressable>
            <View className="mt-5 rounded-lg bg-secondary border border-border p-3 "><Text className="text-foreground text-sm font-semibold">Fulfillment and payment</Text><Text className="text-muted-foreground text-xs mt-1.5">Available pickup, delivery, and payment options are shown at checkout.</Text></View>

            <View className="mt-6 pt-5 border-t border-border"><Text accessibilityRole="header" className="text-foreground text-base font-semibold">About this product</Text><Text selectable className="text-muted-foreground text-sm leading-5 mt-2">{facts.description}</Text></View>
            <DetailDisclosure title="Specifications" open={specificationsOpen} color={colors.muted} onPress={() => setSpecificationsOpen((current) => !current)}>{facts.specifications.map(([label, value]) => <View key={label} className="flex-row justify-between gap-4 py-2 border-b border-border"><Text className="text-muted-foreground text-sm">{label}</Text><Text selectable className="text-foreground text-sm font-medium flex-1 text-right">{value}</Text></View>)}</DetailDisclosure>
            <DetailDisclosure title="Compatibility and support" open={compatibilityOpen} color={colors.muted} onPress={() => setCompatibilityOpen((current) => !current)}><Text selectable className="text-muted-foreground text-sm leading-5">{facts.compatibility}</Text></DetailDisclosure>


          </View>
          </View>
        </FormScrollView>
      </KeyboardViewport>

      <PurchaseFooter bottomInset={Math.max(insets.bottom, 12)}>
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text className="text-muted-foreground text-sm">Subtotal</Text>
          <Text className="text-foreground text-lg font-bold">{formatPrice(subtotal)}</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: purchaseDisabled, busy: isAdding }}
            disabled={purchaseDisabled}
            onPress={() => void purchase("cart")}
            className="min-h-12 min-w-[112px] flex-1 items-center justify-center rounded-lg border border-control-border bg-card px-3 py-2"
            style={({ pressed }) => ({ opacity: purchaseDisabled ? 0.55 : pressed ? 0.8 : 1 })}
          >
            <Text className="text-center text-sm font-semibold text-foreground">{isAdding ? "Adding…" : "Add to cart"}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: purchaseDisabled, busy: isBuyingNow }}
            disabled={purchaseDisabled}
            onPress={() => void purchase("buy-now")}
            className="min-h-12 min-w-[112px] flex-1 items-center justify-center rounded-lg bg-primary px-3 py-2"
            style={({ pressed }) => ({ opacity: purchaseDisabled ? 0.55 : pressed ? 0.8 : 1 })}
          >
            <Text className="text-center text-sm font-bold text-primary-foreground">{isBuyingNow ? "Opening checkout…" : "Buy now"}</Text>
          </Pressable>
        </View>
      </PurchaseFooter>

    </View>
  );
}

function DetailDisclosure({ title, open, color, onPress, children }: { title: string; open: boolean; color: string; onPress: () => void; children: ReactNode }) {
  return <View className="mt-3 border-t border-border"><Pressable accessibilityLabel={`${open ? "Collapse" : "Expand"} ${title}`} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress} className="flex-row items-center justify-between py-4"><Text className="text-foreground text-sm font-semibold">{title}</Text><Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={color} /></Pressable>{open && <View className="pb-3">{children}</View>}</View>;
}

function InfoChip({ icon, label, color }: { icon: "shield-checkmark-outline" | "cube-outline" | "trending-up-outline"; label: string; color: string }) {
  return <View className="flex-row items-center gap-1.5 bg-secondary border border-border rounded-lg px-2.5 py-2"><Ionicons name={icon} size={14} color={color} /><Text className="text-muted-foreground text-xs">{label}</Text></View>;
}

function QuantityButton({ icon, accessibilityLabel, color, disabled = false, onPress }: { icon: "remove" | "add"; accessibilityLabel: string; color: string; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityLabel={accessibilityLabel} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className="w-12 h-12 items-center justify-center" style={({ pressed }) => ({ opacity: disabled ? 0.35 : pressed ? 0.7 : 1 })}><Ionicons name={icon} size={16} color={color} /></Pressable>;
}
