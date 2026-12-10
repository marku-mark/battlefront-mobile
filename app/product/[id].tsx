import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { MockSignInSheet } from "@/components/account/MockSignInSheet";
import { useDirectPurchase } from "@/hooks/useDirectPurchase";
import { useActiveFocusEffect } from "@/hooks/useActiveScreen";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProductDetails } from "@/components/products/ProductDetails";
import { useCart } from "@/hooks/useCart";
import { addRecentlyViewedProduct } from "@/hooks/useRecentlyViewed";
import { getProductById, getProductSnapshot } from "@/lib/api";
import type { Product } from "@/lib/data";
import { getProductStock } from "@/lib/productCatalog";
import { recordProductDwell } from "@/lib/api";

export default function ProductRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { addItem } = useCart();
  const [product, setProduct] = useState<Product | null>(() => id ? getProductSnapshot(id) ?? null : null);
  const [isLoading, setIsLoading] = useState(() => !id || !getProductSnapshot(id));
  const [hasLoadError, setHasLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const dwellSeconds = useRef(0);
  const { buyNow, buyingProductId, signInProps } = useDirectPurchase(id);

  useEffect(() => setQuantity(1), [id]);
  useEffect(() => {
    if (!product) return;
    const maxQuantity = getProductStock(product).maxQuantity;
    setQuantity((current) => Math.min(Math.max(1, current), Math.max(1, maxQuantity)));
  }, [product?.id, product?.availability, product?.stockQuantity]);

  useActiveFocusEffect(useCallback(() => {
    let isActive = true;
    const dwellTimer = setInterval(() => {
      if (!product || !id) return;
      dwellSeconds.current += 5;
      if (dwellSeconds.current >= 5) {
        const seconds = Math.min(3600, dwellSeconds.current);
        dwellSeconds.current = 0;
        void recordProductDwell(id, seconds).catch(() => undefined);
      }
    }, 5000);
    const cached = id ? getProductSnapshot(id) : null;
    setProduct(cached ?? null);
    setIsLoading(!cached);
    setHasLoadError(false);

    if (!id) {
      setProduct(null);
      setIsLoading(false);
      return () => {
        isActive = false;
      };
    }

    getProductById(id)
      .then((loadedProduct) => {
        if (isActive) {
          setProduct(loadedProduct);
          if (loadedProduct) {
            void addRecentlyViewedProduct(loadedProduct.id);
          }
        }
      })
      .catch(() => {
        if (isActive) {
          setHasLoadError(true);
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
      clearInterval(dwellTimer);
      if (dwellSeconds.current >= 5 && id) void recordProductDwell(id, Math.min(3600, dwellSeconds.current)).catch(() => undefined);
      dwellSeconds.current = 0;
    };
  }, [id, retryCount, Boolean(product)]));

  if (isLoading) {
    return <ProductRouteState label="Loading product" showSpinner />;
  }

  if (!product) {
    return (
      <ProductRouteState label={hasLoadError ? "Could not load product" : "Product not found"}>
        <Text className="text-muted-foreground text-sm text-center mt-2">
          {hasLoadError ? "We couldn't read this product from the local catalog. Try again." : "This product may no longer be available."}
        </Text>
        {hasLoadError && (
          <Pressable
            onPress={() => setRetryCount((count) => count + 1)}
            className="bg-primary rounded-lg px-5 py-3 mt-5"
          >
            <Text className="text-primary-foreground text-sm font-semibold">Try again</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => router.back()}
          className="bg-primary rounded-lg px-5 py-3 mt-5"
        >
          <Text className="text-primary-foreground text-sm font-semibold">Go back</Text>
        </Pressable>
      </ProductRouteState>
    );
  }

  return (
    <>
      <ProductDetails
        refreshError={hasLoadError}
        onRetry={() => setRetryCount((count) => count + 1)}
        product={product}
        quantity={quantity}
        onQuantityChange={setQuantity}
        onAddToCart={async (selectedProduct, itemQuantity, variant) => {
          if (await addItem(selectedProduct, itemQuantity, variant)) router.back();
        }}
        onBuyNow={buyNow}
        isBuyingNow={buyingProductId !== null}
        onCompare={(productId) => router.push({ pathname: "/compare", params: { productId } })}
        onClose={() => router.back()}
      />
      <MockSignInSheet {...signInProps} />
    </>
  );
}

function ProductRouteState({
  label,
  showSpinner = false,
  children,
}: {
  label: string;
  showSpinner?: boolean;
  children?: React.ReactNode;
}) {
  const router = useRouter();

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
      <ScreenHeader title="Product details" onBack={() => router.back()} />
      <View className="flex-1 items-center justify-center px-6">
        {showSpinner && <ActivityIndicator color="#ef1b1b" />}
        <Text className="text-foreground text-base font-semibold mt-3">{label}</Text>
        {children}
      </View>
    </SafeAreaView>
  );
}
