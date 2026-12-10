import type { BottomTabNavigationProp } from "expo-router/js-tabs";
import { useActiveFocusEffect, useScreenActive } from "@/hooks/useActiveScreen";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useNavigation, useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View, RefreshControl } from "react-native";
import { getBrands, getCategories, getCatalogPreview, getCatalogSnapshot, getBehavioralRecommendations, getSessionRevision, invalidateCatalog, recordRecommendationInteraction, subscribeCatalog, homeCatalogFromProducts } from "@/lib/api";
import type { Brand, Category, Product } from "@/lib/data";
import type { BehavioralRecommendation } from "@/lib/api";
import { useTheme } from "@/theme/ThemeProvider";
import { Header } from "@/components/layout/Header";
import { Categories } from "@/components/sections/Categories";
import { SulitPicks } from "@/components/sections/SulitPicks";
import { Brands } from "@/components/sections/Brands";
import { useCart } from "@/hooks/useCart";
import { useRecentlyViewedProducts } from "@/hooks/useRecentlyViewed";
import { ProductCard } from "@/components/sections/ProductCard";
import { MockSignInSheet } from "@/components/account/MockSignInSheet";
import { useDirectPurchase } from "@/hooks/useDirectPurchase";
import { BuilderEntryCard } from "@/components/builder/BuilderEntryCard";
import { MAX_CONTENT_WIDTH } from "@/lib/responsive";


export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { buyNow, buyingProductId, signInProps } = useDirectPurchase();
  const navigation = useNavigation<BottomTabNavigationProp<{ index: undefined }>>();
  const isScreenActive = useScreenActive();
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [catalog, setCatalog] = useState(getCatalogSnapshot);
  const [recommendations, setRecommendations] = useState<BehavioralRecommendation[]>([]);
  const recommendationOwnerRevision = useRef(getSessionRevision());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [metadataError, setMetadataError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const lastHomeTabPress = useRef(0);
  const { itemCount, items: cartItems, subtotal } = useCart();
  const { products: recentlyViewedProducts, refresh: refreshRecentlyViewed } = useRecentlyViewedProducts();
  const featured = useMemo(() => homeCatalogFromProducts(catalog.rows.slice(0, 12)), [catalog.rows]);

  useEffect(() => navigation.addListener("tabPress", () => {
    const now = Date.now();
    if (now - lastHomeTabPress.current <= 400) {
      lastHomeTabPress.current = 0;
      if (isRefreshing) return;
      setIsRefreshing(true);
      invalidateCatalog(true);
      setRetryCount((count) => count + 1);
    } else {
      lastHomeTabPress.current = now;
    }
  }), [isRefreshing, navigation]);

  useActiveFocusEffect(useCallback(() => {
    let active = true;
    const unsubscribe = subscribeCatalog(setCatalog);
    void getCatalogPreview().catch(() => undefined).finally(() => { if (active) setIsRefreshing(false); });
    const ownerRevision = getSessionRevision();
    void getBehavioralRecommendations().then((rows) => {
      if (!active) return;
      recommendationOwnerRevision.current = ownerRevision;
      const visibleRows = rows.slice(0, 6);
      setRecommendations(visibleRows);
      visibleRows.slice(0, 3).forEach((row, index) => {
        void recordRecommendationInteraction({ productId: row.product.id, eventType: "impression", placement: "home", position: index + 1, reasonCode: row.reasons[0]?.code, sessionRevision: ownerRevision }).catch(() => undefined);
      });
    }).catch(() => { if (active) setRecommendations([]); });
    void refreshRecentlyViewed(() => active && isScreenActive());
    Promise.all([getCategories(), getBrands()]).then(([nextCategories, nextBrands]) => {
      if (!active) return;
      setCategories(nextCategories); setBrands(nextBrands); setMetadataError(false);
    }).catch(() => { if (active) setMetadataError(true); });
    return () => { active = false; unsubscribe(); };
  }, [retryCount, refreshRecentlyViewed, isScreenActive]));

  const openProduct = useCallback((product: Product) => {
    router.push({ pathname: "/product/[id]", params: { id: product.id } });
  }, [router]);
  const openRecommendedProduct = useCallback((product: Product, position: number) => {
    const recommendation = recommendations.find((row) => row.product.id === product.id);
    void recordRecommendationInteraction({ productId: product.id, eventType: "click", placement: "home", position, reasonCode: recommendation?.reasons[0]?.code, sessionRevision: recommendationOwnerRevision.current }).catch(() => undefined);
    openProduct(product);
  }, [openProduct, recommendations]);
  const hasDeals = featured.flashDeals.length > 0;
  const previewProducts = (hasDeals ? featured.flashDeals : catalog.rows).slice(0, 6);
  const browseProducts = () => router.navigate({ pathname: "/categories", params: { browseAll: String(Date.now()) } });

  function refreshHome() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    invalidateCatalog(true);
    setRetryCount((count) => count + 1);
  }

  return (
    <View className="flex-1 bg-background">
      <Header onNotificationPress={() => router.push("/notifications")} onSearchPress={() => router.navigate({ pathname: "/categories", params: { focusSearch: String(Date.now()) } })} />
      <ScrollView
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshHome} />}
        contentContainerStyle={{ paddingBottom: 88, width: "100%", maxWidth: MAX_CONTENT_WIDTH, alignSelf: "center" }}
      >
        {(catalog.error || metadataError) && (
          <View className="mx-4 mt-4 rounded-lg border border-border bg-card p-4">
            <Text accessibilityLiveRegion="polite" className="text-danger text-sm">{catalog.error?.message ?? "Some browsing options could not be refreshed."}</Text>
            <Pressable accessibilityRole="button" onPress={refreshHome} className="min-h-12 justify-center">
              <Text className="text-primary-text font-semibold">Try again</Text>
            </Pressable>
          </View>
        )}
        {categories.length > 0 ? (
          <Categories categories={categories} onBrowseAll={browseProducts} onSelect={(category) => router.push({ pathname: "/categories", params: { categoryId: category.id } })} />
        ) : catalog.loading && <LoadingCategories />}
        <SulitPicks products={previewProducts} title={hasDeals ? "Deals" : "Browse products"} onSelectProduct={openProduct} onBuyNow={buyNow} buyingProductId={buyingProductId} />
        {catalog.loading && previewProducts.length === 0 && <LoadingProductRail />}
        {!catalog.loading && !catalog.error && previewProducts.length === 0 && (
          <Text className="mx-4 mt-6 text-muted-foreground">No products are available right now.</Text>
        )}
        <Pressable accessibilityRole="button" onPress={browseProducts} className="mx-4 mt-3 min-h-12 flex-row items-center justify-between gap-3 rounded-lg border border-control-border bg-card px-4">
          <Text className="flex-1 text-foreground font-semibold">Browse all products</Text>
          <Ionicons accessible={false} name="chevron-forward" size={20} color={colors.primaryText} />
        </Pressable>
        {cartItems.length > 0 && <ContinueCartBanner itemCount={itemCount} subtotal={subtotal} onPress={() => router.navigate("/cart")} />}
        <SulitPicks products={recommendations.map((row) => row.product)} title="Recommended for you" onSelectRecommendedProduct={openRecommendedProduct} onBuyNow={buyNow} buyingProductId={buyingProductId} />
        {recentlyViewedProducts.length > 0 && (
          <View className="mt-6">
            <Text accessibilityRole="header" className="mb-3 px-4 text-lg font-bold text-foreground">Recently viewed</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
              {recentlyViewedProducts.map((product) => (
                <ProductCard key={product.id} product={product} width={176} onPress={openProduct} onBuyNow={buyNow} buyingProductId={buyingProductId} />
              ))}
            </ScrollView>
          </View>
        )}
        <BuilderEntryCard onPress={() => router.push("/builder")} />
        {brands.length > 0 && <Brands brands={brands} onSelect={(brand) => router.push({ pathname: "/categories", params: { brandId: brand.id } })} />}
      </ScrollView>
      <MockSignInSheet {...signInProps} />
    </View>
  );
}

function ContinueCartBanner({
  itemCount,
  subtotal,
  onPress,
}: {
  itemCount: number;
  subtotal: number;
  onPress: () => void;
}) {
  return (
    <View className="px-4 mt-6">
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        className="flex-row items-center justify-between rounded-lg border border-primary/30 bg-primary/10 px-4 py-3"
      >
        <View className="flex-1">
          <Text className="text-foreground text-sm font-bold">Continue your cart</Text>
          <Text className="text-muted-foreground text-xs mt-0.5">
            {itemCount} item{itemCount === 1 ? "" : "s"} · ₱{subtotal.toLocaleString("en-PH")}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Text className="text-primary-text text-xs font-bold uppercase tracking-[0.12em]">Review</Text>
          <Ionicons name="chevron-forward" size={16} color="#ef1b1b" />
        </View>
      </Pressable>
    </View>
  );
}

function LoadingCategories() {
  return (
    <View className="mt-6">
      <View className="flex-row items-center justify-between px-4 mb-3">
        <View>
          <View className="h-4 w-32 rounded-full bg-secondary" />
          <View className="mt-1.5 h-2.5 w-24 rounded-full bg-secondary" />
        </View>
        <View className="h-3 w-14 rounded-full bg-secondary" />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {Array.from({ length: 5 }).map((_, index) => (
          <View key={index} className="items-center w-[74px]">
            <View className="w-14 h-14 rounded-lg bg-secondary border border-border" />
            <View className="mt-1.5 h-3 w-14 rounded-full bg-secondary" />
            <View className="mt-1 h-3 w-10 rounded-full bg-secondary" />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function LoadingProductRail() {
  return (
    <View className="mt-6">
      <View className="flex-row items-center justify-between px-4 mb-3">
        <View className="flex-row items-center gap-2">
          <View>
            <View className="h-4 w-24 rounded-full bg-secondary" />
            <View className="mt-1.5 h-2.5 w-28 rounded-full bg-secondary" />
          </View>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
      >
        {Array.from({ length: 3 }).map((_, index) => (
          <View key={index} className="w-[140px] rounded-lg overflow-hidden bg-card border border-border">
            <View className="h-[134px] bg-secondary" />
            <View className="px-2.5 pt-2.5 pb-3">
              <View className="h-3.5 w-5/6 rounded-full bg-secondary" />
              <View className="mt-1.5 h-3 w-2/3 rounded-full bg-secondary" />
              <View className="mt-2 h-4 w-3/5 rounded-full bg-secondary" />
              <View className="mt-1.5 h-3 w-1/2 rounded-full bg-secondary" />
            </View>
            <View className="flex-row items-center gap-2 px-2.5 pb-2.5">
              <View className="w-9 h-9 rounded-lg bg-secondary" />
              <View className="flex-1 h-9 rounded-lg bg-secondary" />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
