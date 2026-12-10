import { MockSignInSheet } from "@/components/account/MockSignInSheet";
import { useDirectPurchase } from "@/hooks/useDirectPurchase";
import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { KeyboardViewport, keyboardDismissMode } from "@/components/layout/KeyboardViewport";
import { useActiveFocusEffect, useScreenActive } from "@/hooks/useActiveScreen";
import Ionicons from "@expo/vector-icons/Ionicons";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Modal, Pressable, ScrollView, Text, TextInput, type TextInputInstance, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryIcon } from "@/components/sections/CategoryIcon";
import { ProductCard } from "@/components/sections/ProductCard";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { getBrands, getCategories, getCategoryCatalog } from "@/lib/api";
import { categoryQueryString, categoryResultsHeading } from "@/lib/categoryQuery";
import type { Brand, Category, Product } from "@/lib/data";
import { useTheme } from "@/theme/ThemeProvider";
import { LoadingMoreFooter } from "@/components/layout/LoadingMoreFooter";
import { getGridCardWidth, getResponsiveLayout, MAX_CONTENT_WIDTH } from "@/lib/responsive";



type PriceFilter = "all" | "under-5k" | "under-15k" | "over-15k";
type SortOrder = "featured" | "price-low" | "price-high";
const sortChoices: [SortOrder, string][] = [
  ["featured", "Featured"],
  ["price-low", "Price: low to high"],
  ["price-high", "Price: high to low"],
];

export default function ShopScreen() {
  const router = useRouter();
  const isScreenActive = useScreenActive();
  const { buyNow, buyingProductId, signInProps } = useDirectPurchase();
  const openProduct = useCallback((product: Product) => router.push({ pathname: "/product/[id]", params: { id: product.id } }), [router]);
  const { width, fontScale } = useWindowDimensions();
  const responsiveLayout = getResponsiveLayout(width, fontScale);
  const layout = { ...responsiveLayout, productColumns: width < 350 ? 1 : responsiveLayout.productColumns };
  const { colors, reducedMotion } = useTheme();
  const { categoryId, brandId, query, focusSearch, browseAll } = useLocalSearchParams<{ categoryId?: string; brandId?: string; query?: string; focusSearch?: string; browseAll?: string }>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const listRef = useRef<FlashListRef<Product>>(null);
  const searchRef = useRef<TextInputInstance>(null);
  const handledBrowseAll = useRef<string | undefined>(undefined);
  const handledSearchFocus = useRef<string | undefined>(undefined);
  const [productQuery, setProductQuery] = useState(query ?? "");
  const [debouncedQuery, setDebouncedQuery] = useState(query ?? "");
  useEffect(() => { const timer = setTimeout(() => setDebouncedQuery(productQuery), 300); return () => clearTimeout(timer); }, [productQuery]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(categoryId ? [categoryId] : []);
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(brandId ?? null);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("featured");
  const [draftCategoryIds, setDraftCategoryIds] = useState<string[]>([]);
  const [draftBrandId, setDraftBrandId] = useState<string | null>(brandId ?? null);
  const [draftPriceFilter, setDraftPriceFilter] = useState<PriceFilter>("all");
  const [showShoppingTools, setShowShoppingTools] = useState(false);
  const [sheet, setSheet] = useState<"filter" | "sort" | null>(null);
  const [metadataError, setMetadataError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const filters = { categoryIds: selectedCategoryIds, brand: selectedBrandId, query: productQuery, price: priceFilter };
  const queryKey = categoryQueryString({ ...filters, query: debouncedQuery, sort: sortOrder });
  const catalog = useMemo(() => getCategoryCatalog(queryKey), [queryKey]);
  const restoreOffset = useMemo(() => catalog.scrollOffset, [catalog, layout.productColumns]);
  const [observed, setObserved] = useState({ catalog, snapshot: catalog.pager.snapshot() });
  const snapshot = observed.catalog === catalog ? observed.snapshot : catalog.pager.snapshot();
  const products = snapshot.rows;
  const isCatalogLoading = snapshot.loading;
  const hasLoadError = Boolean(snapshot.error);
  const isLoading = !products.length && !snapshot.complete && !snapshot.error;
  const resultsHeading = categoryResultsHeading(filters, productQuery.trim() === debouncedQuery.trim() ? snapshot.total : null);

  useEffect(() => {
    setSelectedCategoryIds(categoryId ? [categoryId] : []);
    setSelectedBrandId(brandId ?? null);
    if (typeof query === "string") setProductQuery(query);
  }, [brandId, categoryId, query, focusSearch]);

  useEffect(() => {
    if (!browseAll || handledBrowseAll.current === browseAll) return;
    handledBrowseAll.current = browseAll;
    setSelectedCategoryIds([]);
    setSelectedBrandId(null);
    setPriceFilter("all");
    setSortOrder("featured");
    setProductQuery("");
    setDebouncedQuery("");
  }, [browseAll]);

  useLayoutEffect(() => {
    listRef.current?.scrollToOffset({ offset: restoreOffset, animated: false });
  }, [catalog, restoreOffset]);

  useActiveFocusEffect(useCallback(() => {
    if (!focusSearch || handledSearchFocus.current === focusSearch) return;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    const frame = requestAnimationFrame(() => {
      if (!searchRef.current) return;
      handledSearchFocus.current = focusSearch;
      setPriceFilter("all");
      setSortOrder("featured");
      searchRef.current.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusSearch]));

  useActiveFocusEffect(useCallback(() => {
    const unsubscribe = catalog.pager.subscribe((value) => setObserved({ catalog, snapshot: value }));
    void catalog.pager.resume().catch(() => undefined);
    return unsubscribe;
  }, [catalog]));

  useActiveFocusEffect(useCallback(() => {
    let active = true;
    setMetadataError(false);
    Promise.all([getCategories(), getBrands()]).then(([loadedCategories, loadedBrands]) => {
      if (active) { setCategories(loadedCategories); setBrands(loadedBrands); }
    }).catch(() => { if (active) setMetadataError(true); });
    return () => { active = false; };
  }, [retryCount]));

  function refreshProducts() {
    if (!isScreenActive() || isRefreshing) return;
    setIsRefreshing(true);
    catalog.pager.invalidate();
    void catalog.pager.first().catch(() => undefined).finally(() => setIsRefreshing(false));
  }

  const selectedCategories = useMemo(() => categories.filter((category) => selectedCategoryIds.includes(category.id)), [categories, selectedCategoryIds]);

  const cardWidth = getGridCardWidth(width, layout.productColumns);
  const renderProduct = useCallback(({ item }: { item: Product }) => (
    <View style={{ flex: 1, paddingHorizontal: 6, paddingBottom: 12 }}>
      <ProductCard product={item} width={cardWidth} stretch onPress={openProduct} onBuyNow={buyNow} buyingProductId={buyingProductId} />
    </View>
  ), [buyNow, buyingProductId, cardWidth, openProduct]);
  const activeFilterCount = selectedCategoryIds.length + Number(Boolean(selectedBrandId)) + Number(priceFilter !== "all");
  const hasActiveFilters = activeFilterCount > 0;

  function openFilterSheet() {
    setDraftCategoryIds(selectedCategoryIds);
    setDraftBrandId(selectedBrandId);
    setDraftPriceFilter(priceFilter);
    setSheet("filter");
  }

  function applyFilterDraft() {
    setSelectedCategoryIds(draftCategoryIds);
    setSelectedBrandId(draftBrandId);
    setPriceFilter(draftPriceFilter);
    setSheet(null);
  }

  function resetFilterDraft() {
    setDraftCategoryIds([]);
    setDraftBrandId(null);
    setDraftPriceFilter("all");
  }

  function resetFilters() {
    setSelectedCategoryIds([]);
    setSelectedBrandId(null);
    setPriceFilter("all");
  }

  function loadMoreProducts() {
    if (!isScreenActive() || productQuery.trim() !== debouncedQuery.trim()) return;
    const current = catalog.pager.snapshot();
    if (!current.complete && !current.loading && !current.error) void catalog.pager.next().catch(() => undefined);
  }

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
      <ScreenHeader
        title="Shop"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showShoppingTools }}
            onPress={() => { Keyboard.dismiss(); setShowShoppingTools((visible) => !visible); }}
            className="min-h-12 max-w-full flex-row items-center gap-2 rounded-lg border border-control-border bg-secondary px-3"
          >
            <Ionicons accessible={false} name={showShoppingTools ? "chevron-up" : "ellipsis-horizontal"} size={20} color={colors.foreground} />
            <Text className="shrink text-sm font-semibold text-foreground">Shopping tools</Text>
          </Pressable>
        }
      />
      {showShoppingTools && (
        <View className="w-full self-center border-b border-border bg-card px-4 py-1" style={{ maxWidth: MAX_CONTENT_WIDTH }}>
          {([
            { route: "/compare", icon: "git-compare-outline", label: "Compare products" },
            { route: "/recommendations", icon: "sparkles-outline", label: "Product suggestions" },
          ] as const).map(({ route, icon, label }) => (
            <Pressable
              key={route}
              accessibilityRole="button"
              onPress={() => { setShowShoppingTools(false); router.push(route); }}
              className="min-h-12 flex-row items-center gap-3"
            >
              <Ionicons accessible={false} name={icon} size={20} color={colors.foreground} />
              <Text className="flex-1 text-sm font-semibold text-foreground">{label}</Text>
              <Ionicons accessible={false} name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      )}
      <KeyboardViewport>
        <FlashList
          ref={listRef}
          onLoad={() => { if (restoreOffset > 0) listRef.current?.scrollToOffset({ offset: restoreOffset, animated: false }); }}
          onScroll={(event) => { catalog.scrollOffset = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={100}
          data={isLoading ? [] : products}
          refreshing={isRefreshing}
          onRefresh={refreshProducts}
          keyExtractor={(item) => item.id}
          onEndReached={loadMoreProducts}
          onEndReachedThreshold={0.4}
          ListFooterComponent={isCatalogLoading && products.length > 0 ? <LoadingMoreFooter /> : hasLoadError && products.length > 0 ? <Pressable accessibilityRole="button" onPress={() => { void catalog.pager.next().catch(() => undefined); }} className="p-4"><Text className="text-primary-text text-center">Retry loading products</Text></Pressable> : null}
          key={layout.productColumns}
          numColumns={layout.productColumns}
          contentContainerStyle={{ paddingBottom: 72, paddingTop: 16, paddingHorizontal: 10, width: "100%", maxWidth: MAX_CONTENT_WIDTH, alignSelf: "center" }}
          ListHeaderComponentStyle={{ marginHorizontal: -10 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={keyboardDismissMode}
          ListHeaderComponent={
            <View className="pb-2">
              {metadataError && <Pressable accessibilityRole="button" onPress={() => setRetryCount((count) => count + 1)} className="mx-4 p-3"><Text className="text-primary-text">Could not load filter options. Tap to retry.</Text></Pressable>}
              <View className="self-center w-full px-4" style={{ maxWidth: MAX_CONTENT_WIDTH }}>
                <View className="min-h-12 flex-row items-center gap-2 rounded-lg border border-control-border bg-secondary px-3">
                  <Ionicons name="search-outline" size={16} color={colors.icon} />
                  <TextInput
                    ref={searchRef}
                    value={productQuery}
                    onChangeText={setProductQuery}
                    placeholder="Search products or brands"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    returnKeyType="search"
                    accessibilityLabel="Search products in selected categories"
                    className="flex-1 text-foreground text-sm"
                  />
                  {productQuery.length > 0 && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Clear product search" onPress={() => setProductQuery("")} className="h-12 w-12 items-center justify-center">
                      <Ionicons name="close-circle-outline" size={18} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
              </View>
              {categories.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: "center", paddingHorizontal: layout.horizontalPadding, paddingTop: 14 }}>
                  {categories.map((category) => (
                    <CategoryChip
                      key={category.id}
                      label={category.name}
                      selected={selectedCategoryIds.includes(category.id)}
                      onPress={() => setSelectedCategoryIds((current) => toggleCategory(current, category.id))}
                    />
                  ))}
                </ScrollView>
              )}
              <View className="self-center w-full px-4 pt-4" style={{ maxWidth: MAX_CONTENT_WIDTH }}>
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text accessibilityRole="header" className="text-foreground text-base font-bold">
                    {resultsHeading}
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    <FilterButton icon="options-outline" label={hasActiveFilters ? `Filter (${activeFilterCount})` : "Filter"} active={hasActiveFilters} onPress={openFilterSheet} />
                    <FilterButton icon="swap-vertical-outline" label="Sort" active={sortOrder !== "featured"} onPress={() => setSheet("sort")} />
                  </View>
                </View>
                {(hasActiveFilters || sortOrder !== "featured") && (
                  <View className="flex-row flex-wrap items-center gap-2 mt-3">
                    {selectedCategories.map((category) => (
                      <FilterChip key={category.id} label={category.name} onRemove={() => setSelectedCategoryIds((current) => current.filter((id) => id !== category.id))} />
                    ))}
                    {selectedBrandId && (
                      <FilterChip label={brands.find((brand) => brand.id === selectedBrandId)?.name ?? selectedBrandId} onRemove={() => setSelectedBrandId(null)} />
                    )}
                    {priceFilter !== "all" && <FilterChip label={getPriceFilterLabel(priceFilter)} onRemove={() => setPriceFilter("all")} />}
                    {sortOrder !== "featured" && <FilterChip label={sortOrder === "price-low" ? "Price: low to high" : "Price: high to low"} onRemove={() => setSortOrder("featured")} />}
                    {hasActiveFilters && <Pressable accessibilityRole="button" onPress={resetFilters} className="min-h-12 justify-center px-1">
                      <Text className="text-primary-text text-xs font-semibold">Clear filters</Text>
                    </Pressable>}
                  </View>
                )}
              </View>
            </View>
          }
          ListEmptyComponent={
            isLoading || isCatalogLoading ? (
              <View accessible accessibilityLabel="Loading products" accessibilityState={{ busy: true }} className="pt-2">
                {Array.from({ length: 2 }, (_, row) => (
                  <View key={row} className="flex-row">
                    {Array.from({ length: layout.productColumns }, (_, column) => (
                      <View key={column} style={{ flex: 1, paddingHorizontal: 6, paddingBottom: 12 }}>
                        <View className="rounded-lg overflow-hidden border border-border bg-card" style={{ width: cardWidth }}>
                          <View className="bg-secondary" style={{ height: cardWidth * 0.96 }} />
                          <View className="px-2.5 pt-2.5 pb-3">
                            <View className="h-3 rounded bg-secondary" />
                            <View className="h-3 w-2/3 mt-2 rounded bg-secondary" />
                            <View className="h-5 w-1/2 mt-3 rounded bg-secondary" />
                            <View className="h-9 mt-3 rounded-lg bg-secondary" />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            ) : hasLoadError ? (
              <ScreenNotice icon="cloud-offline-outline" title="Could not load products" message="Check your connection and try again." actionLabel="Try again" onAction={() => { void catalog.pager.next().catch(() => undefined); }} />
            ) : !hasActiveFilters && !productQuery.trim() ? (
              <ScreenNotice icon="search-outline" title="No products available" message="There are no products available in the catalog." />
            ) : productQuery.trim() ? (
              <ScreenNotice icon="search-outline" title="No matching products" message="Try another product name or clear the search." actionLabel="Clear search" onAction={() => setProductQuery("")} />
            ) : selectedCategoryIds.length > 0 && !selectedBrandId && priceFilter === "all" ? (
              <ScreenNotice icon="search-outline" title="No products in this category" message="Choose another category or browse all products." actionLabel="Browse all products" onAction={() => setSelectedCategoryIds([])} />
            ) : (
              <ScreenNotice icon="search-outline" title="No products match these filters" message="Remove a filter or reset the selection." actionLabel="Clear all" onAction={resetFilters} />
            )
          }
          renderItem={renderProduct}
        />

      </KeyboardViewport>
      <Modal
        visible={sheet !== null}
        animationType={reducedMotion ? "none" : "slide"}
        transparent
        onRequestClose={() => setSheet(null)}
      >
        <View className="flex-1 justify-end bg-black/50">
          <View className="max-h-[88%] w-full self-center rounded-t-3xl border-t border-border bg-background px-4 pt-4 pb-8" style={{ maxWidth: 680 }}>
            <View className="flex-row items-center justify-between">
              <Text accessibilityRole="header" className="text-foreground text-lg font-bold">{sheet === "sort" ? "Sort products" : "Filter products"}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={sheet === "sort" ? "Close sort options" : "Cancel filters"} onPress={() => setSheet(null)} className="w-12 h-12 items-center justify-center">
                <Ionicons name="close" size={22} color={colors.foreground} />
              </Pressable>
            </View>
            {sheet === "sort" ? (
              <View className="gap-2 pt-2">
                {sortChoices.map(([value, label]) => (
                  <FilterButton key={value} label={label} active={sortOrder === value} onPress={() => { setSortOrder(value); setSheet(null); }} />
                ))}
              </View>
            ) : <>
            <ScrollView className="mt-2" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <FilterSection title="Category">
                {categories.map((category) => (
                  <FilterButton key={category.id} label={category.name} category={category.name} active={draftCategoryIds.includes(category.id)} onPress={() => setDraftCategoryIds((current) => toggleCategory(current, category.id))} />
                ))}
              </FilterSection>
              <FilterSection title="Price">
                <FilterButton label="Any price" active={draftPriceFilter === "all"} onPress={() => setDraftPriceFilter("all")} />
                <FilterButton label="Under ₱5k" active={draftPriceFilter === "under-5k"} onPress={() => setDraftPriceFilter("under-5k")} />
                <FilterButton label="Under ₱15k" active={draftPriceFilter === "under-15k"} onPress={() => setDraftPriceFilter("under-15k")} />
                <FilterButton label="₱15k+" active={draftPriceFilter === "over-15k"} onPress={() => setDraftPriceFilter("over-15k")} />
              </FilterSection>
              <FilterSection title="Brand">
                {brands.map((brand) => (
                  <FilterButton
                    key={brand.id}
                    label={brand.name}
                    active={draftBrandId === brand.id}
                    onPress={() => setDraftBrandId((current) => current === brand.id ? null : brand.id)}
                  />
                ))}
              </FilterSection>
            </ScrollView>
            <View className="flex-row gap-3 pt-3">
              <Pressable
                accessibilityRole="button"
                onPress={resetFilterDraft}
                className="h-12 flex-1 items-center justify-center rounded-lg border border-border bg-secondary"
              >
                <Text className="text-foreground text-sm font-semibold">Reset</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={applyFilterDraft}
                className="h-12 flex-[2] items-center justify-center rounded-lg bg-primary"
              >
                <Text className="text-primary-foreground text-sm font-bold">Apply filters</Text>
              </Pressable>
            </View>
            </>}
          </View>
        </View>
      </Modal>
      <MockSignInSheet {...signInProps} />
    </SafeAreaView>
  );
}

function toggleCategory(categories: string[], category: string): string[] {
  return categories.includes(category) ? categories.filter((id) => id !== category) : [...categories, category];
}

function FilterButton({ label, active, onPress, icon, category }: {
  label: string;
  active: boolean;
  onPress: () => void;
  icon?: "options-outline" | "swap-vertical-outline";
  category?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-lg border px-3 ${active ? "border-primary bg-primary/10" : "border-control-border bg-secondary"}`}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {category && <CategoryIcon category={category} size={20} color={active ? colors.primaryText : colors.foreground} />}
      {icon && <Ionicons accessible={false} name={icon} size={20} color={active ? colors.primaryText : colors.foreground} />}
      <Text className={`shrink text-sm font-semibold ${active ? "text-primary-text" : "text-foreground"}`}>{label}</Text>
    </Pressable>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label} filter`}
      onPress={onRemove}
      className="min-h-12 flex-row items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5"
    >
      <Text numberOfLines={1} className="max-w-[180px] text-primary-text text-xs font-semibold">{label}</Text>
      <Ionicons accessible={false} name="close" size={16} color={colors.primaryText} />
    </Pressable>
  );
}

function CategoryChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-12 flex-row items-center justify-center gap-2 rounded-lg border px-3 ${selected ? "border-primary bg-primary/10" : "border-border bg-secondary"}`}
    >
      <CategoryIcon category={label} size={21} color={selected ? colors.primaryText : colors.foreground} />
      <Text className={`text-xs font-semibold leading-4 ${selected ? "text-primary-text" : "text-muted-foreground"}`}>{label}</Text>
    </Pressable>
  );
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-4">
      <Text className="text-muted-foreground text-xs font-semibold uppercase tracking-[0.12em] mb-2">{title}</Text>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

function getPriceFilterLabel(filter: PriceFilter): string {
  if (filter === "under-5k") return "Under ₱5k";
  if (filter === "under-15k") return "Under ₱15k";
  if (filter === "over-15k") return "₱15k+";
  return "Any price";
}
