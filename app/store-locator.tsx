import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { FormScrollView, KeyboardViewport } from "@/components/layout/KeyboardViewport";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useActiveFocusEffect } from "@/hooks/useActiveScreen";
import { Alert, Linking, Pressable, RefreshControl, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Store } from "@/lib/data";
import { getBranches } from "@/lib/api";
import { useTheme } from "@/theme/ThemeProvider";
import { getResponsiveLayout } from "@/lib/responsive";

export default function StoreLocatorScreen() {
  const router = useRouter();
  const { isDark, colors } = useTheme();
  const { width } = useWindowDimensions();
  const layout = getResponsiveLayout(width);
  const [query, setQuery] = useState("");
  const [stores, setStores] = useState<Store[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  useActiveFocusEffect(useCallback(() => {
    let active = true;
    getBranches().then((rows) => { if (active) setStores(rows); }).catch((error) => { if (active) Alert.alert("Cannot load branches", error.message); });
    return () => { active = false; };
  }, []));
  async function refreshBranches() {
    if (refreshing) return;
    setRefreshing(true);
    try { setStores(await getBranches(true)); }
    catch (error) { Alert.alert("Cannot load branches", error instanceof Error ? error.message : "Please try again."); }
    finally { setRefreshing(false); }
  }

  const filteredStores = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return stores;

    return stores.filter((store) =>
      [store.name, store.branch, store.city, store.address].some((value) =>
        value.toLowerCase().includes(normalizedQuery)
      )
    );
  }, [query, stores]);

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
      <ScreenHeader title="Store locations" subtitle="Visit a Battlefront branch" onBack={() => router.back()} />

      <KeyboardViewport>
        <FormScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshBranches()} />}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: layout.horizontalPadding, paddingBottom: 28, width: "100%", maxWidth: 900, alignSelf: "center" }}
        >
          <View className="flex-row items-center gap-2 bg-secondary border border-control-border rounded-lg px-3 min-h-12">
            <Ionicons name="search-outline" size={18} color={isDark ? "#cbd5e1" : "#68717e"} />
            <TextInput
              accessibilityLabel="Search by city or branch"
              value={query}
              onChangeText={setQuery}
              placeholder="Search by city or branch"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              returnKeyType="search"
              className="flex-1 text-foreground text-sm"
            />
            {query.length > 0 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear store search" onPress={() => setQuery("")} className="h-12 w-12 items-center justify-center">
                <Ionicons name="close-circle-outline" size={18} color={isDark ? "#9ca3af" : "#68717e"} />
              </Pressable>
            )}
          </View>

          <View className="flex-row items-center justify-between mt-6 mb-3">
            <Text className="text-foreground text-base font-bold">Our branches</Text>
            <Text className="text-muted-foreground text-xs">{filteredStores.length} locations</Text>
          </View>

          {filteredStores.map((store) => (
            <StoreCard key={store.id} store={store} isDark={isDark} />
          ))}

          {filteredStores.length === 0 && (
            <ScreenNotice icon="location-outline" title="No branches found" message="Try another city or branch name." />
          )}
        </FormScrollView>
      </KeyboardViewport>
    </SafeAreaView>
  );
}

function StoreCard({ store, isDark }: { store: Store; isDark: boolean }) {
  function callStore() {
    if (!store.phone) { Alert.alert("Contact unavailable", "No confirmed phone number is available for this branch."); return; }
    Linking.openURL(`tel:${store.phone.replace(/[^\d+]/g, "")}`).catch(() => {
      Alert.alert("Unable to call", "Calling is not available on this device.");
    });
  }

  function openDirections() {
    const query = store.latitude !== undefined && store.longitude !== undefined
      ? `${store.latitude},${store.longitude}`
      : encodeURIComponent(`${store.name}, ${store.branch}, ${store.address}`);

    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => {
      Alert.alert("Unable to open maps", "Directions are not available on this device.");
    });
  }

  return (
    <View className="bg-card border border-border rounded-lg p-4 mb-3">
      <View className="flex-row items-start gap-3">
        <View className="w-10 h-10 rounded-lg bg-secondary items-center justify-center">
          <Ionicons name="storefront-outline" size={20} color={isDark ? "#f8fafc" : "#30343b"} />
        </View>
        <View className="flex-1">
          <Text className="text-foreground text-base font-bold">{store.name}</Text>
          <Text className="text-primary-text text-xs font-bold mt-1">{store.branch}</Text>
          <Text className="text-muted-foreground text-xs mt-1 leading-4">{store.address}</Text>
          {store.landmark && (
            <View className="flex-row items-center gap-1.5 mt-2">
              <Ionicons name="navigate-outline" size={14} color={isDark ? "#cbd5e1" : "#68717e"} />
              <Text className="text-foreground text-xs font-medium">{store.landmark}</Text>
            </View>
          )}
        </View>
      </View>

      <View className="mt-4 pt-3 border-t border-border gap-2">
        <View className="flex-row items-start gap-2">
          <Ionicons name="time-outline" size={15} color={isDark ? "#cbd5e1" : "#68717e"} />
          <Text className="flex-1 text-muted-foreground text-xs leading-4">{store.hours}</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Ionicons name="call-outline" size={15} color={isDark ? "#cbd5e1" : "#68717e"} />
          <Text className="text-muted-foreground text-xs">{store.phone}</Text>
        </View>
      </View>

      <View className="flex-row gap-2 mt-4">
        <Pressable
          onPress={callStore}
          accessibilityLabel={`Call ${store.name}`}
          className="flex-1 border border-border rounded-lg items-center py-2.5"
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <Text className="text-foreground text-xs font-bold">Call branch</Text>
        </Pressable>
        <Pressable
          onPress={openDirections}
          accessibilityLabel={`Get directions to ${store.name}`}
          className="flex-1 bg-primary rounded-lg items-center py-2.5"
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Text className="text-primary-foreground text-xs font-bold">Get directions</Text>
        </Pressable>
      </View>
    </View>
  );
}
