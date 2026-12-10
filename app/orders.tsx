import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { useActiveFocusEffect, useScreenActive } from "@/hooks/useActiveScreen";
import { useSession } from "@/hooks/useSession";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getOrders, getOrdersSnapshot, subscribeOrders, getOrdersPageSnapshot, loadNextOrdersPage, type OrderRecord } from "@/lib/orders";

export default function OrdersScreen() {
  const router = useRouter();
  const isScreenActive = useScreenActive();
  const { session } = useSession();
  const owner = session.mode === "customer" ? session.user.id : null;
  const [loadedOwner, setLoadedOwner] = useState(owner);
  const [orders, setOrders] = useState<OrderRecord[]>(() => getOrdersSnapshot() ?? []);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !getOrdersSnapshot());
  const [refreshing, setRefreshing] = useState(false);

  useActiveFocusEffect(
    useCallback(() => {
      let isActive = true;
      setLoadedOwner(owner);
      const cached = getOrdersSnapshot();
      setOrders(cached ?? []); setLoading(!cached); setError(null);
      if (owner === null) { setLoading(false); return; }
      const unsubscribe = subscribeOrders((snapshot) => {
        if (!isActive) return;
        setOrders(snapshot.rows); setLoading(snapshot.loading);
        setError(snapshot.error?.message ?? null);
      });
      void getOrders().catch((failure) => { if (isActive) setError(failure instanceof Error ? failure.message : "Cannot load orders."); });
      return () => {
        isActive = false;
        unsubscribe();
      };
    }, [owner]),
  );
  const loadMore = useCallback(() => {
    const snapshot = getOrdersPageSnapshot();
    if (owner !== null && isScreenActive() && !snapshot.loading && !snapshot.complete && !snapshot.error) void loadNextOrdersPage().catch(() => undefined);
  }, [owner, isScreenActive]);
  async function refresh() {
    if (owner === null || refreshing || !isScreenActive()) return;
    setRefreshing(true);
    try { await getOrders(true); }
    catch { /* The subscribed pager exposes the error while keeping visible orders. */ }
    finally { setRefreshing(false); }
  }

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
      <ScreenHeader title="My orders" onBack={() => router.back()} />

      <FlatList refreshing={refreshing} onRefresh={() => void refresh()} onEndReached={loadMore} onEndReachedThreshold={0.4} data={owner !== null && loadedOwner === owner ? orders : []} keyExtractor={(order) => order.id} initialNumToRender={8} maxToRenderPerBatch={6} windowSize={5} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingBottom: 76, width: "100%", maxWidth: 760, alignSelf: "center" }} renderItem={({ item: order }) => (
          <Pressable
            key={order.id}
            accessibilityRole="button"
            className="mb-4 rounded-lg border border-border bg-card p-4"
            onPress={() => router.push({ pathname: "/orders/[id]", params: { id: order.id } })}
          >
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text className="text-foreground text-sm font-bold">{order.reference}</Text>
              <View className="rounded-full bg-primary/10 px-2 py-1">
                <Text className="text-primary-text text-sm font-semibold">{order.status}</Text>
              </View>
            </View>

            <Text className="text-muted-foreground text-xs mt-3">Placed {order.date}</Text>
            <Text className="text-foreground text-sm mt-2">{order.items}</Text>
            <Text className="text-primary-text text-sm font-bold mt-3">{order.total}</Text>

            <View className="flex-row items-center justify-between mt-4 pt-3 border-t border-border">
              <Text className="text-muted-foreground text-xs uppercase tracking-[0.12em]">View order details</Text>
              <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
            </View>
          </Pressable>
        )} ListFooterComponent={<View>
        {error && <View><Text className="py-4 text-center text-primary-text">{error}</Text><Pressable disabled={loading} onPress={() => void (orders.length ? loadNextOrdersPage() : getOrders(true)).catch(() => undefined)} className="min-h-12 justify-center"><Text className="text-primary-text text-center">Retry loading orders</Text></Pressable></View>}
        {loading && <Text className="py-4 text-center text-muted-foreground">Loading orders…</Text>}
        {!loading && !error && orders.length === 0 && (
          <ScreenNotice
            icon="receipt-outline"
            title={owner === null ? "Sign in to see your orders" : "No orders yet"}
            message={owner === null ? "Your order history appears here after sign-in." : "Your orders and their delivery progress will appear here."}
            actionLabel={owner === null ? "Go to account" : "Shop products"}
            onAction={() => router.navigate(owner === null ? "/account" : "/categories")}
          />
        )}
      </View>} />
    </SafeAreaView>
  );
}
