import { LoadingState } from "@/components/layout/LoadingState";
import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { useCallback, useRef, useState } from "react";
import { useActiveFocusEffect, useScreenActive } from "@/hooks/useActiveScreen";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getBehavioralRecommendations, getSessionRevision, recordRecommendationInteraction, type BehavioralRecommendation } from "@/lib/api";
import { ProductImage } from "@/components/products/ProductImage";
import { getProductImageSource } from "@/lib/data";

export default function RecommendationsScreen() {
  const router = useRouter();
  const isScreenActive = useScreenActive();
  const [recommendations, setRecommendations] = useState<BehavioralRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const recommendationOwnerRevision = useRef(getSessionRevision());

  const loadRecommendations = useCallback(async (active: () => boolean) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const rows = (await getBehavioralRecommendations()).slice(0, 12);
      if (!active() || currentRequest !== requestId.current) return;
      recommendationOwnerRevision.current = getSessionRevision();
      setRecommendations(rows);
      rows.slice(0, 3).forEach((row, index) => {
        void recordRecommendationInteraction({
          productId: row.product.id,
          eventType: "impression",
          placement: "recommendations",
          position: index + 1,
          reasonCode: row.reasons[0]?.code,
          sessionRevision: recommendationOwnerRevision.current,
        }).catch(() => undefined);
      });
    } catch (reason) {
      if (!active() || currentRequest !== requestId.current) return;
      setError(reason instanceof Error ? reason.message : "Could not load recommendations.");
    } finally {
      if (active() && currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useActiveFocusEffect(useCallback(() => {
    let active = true;
    void loadRecommendations(() => active);
    return () => {
      active = false;
    };
  }, [loadRecommendations]));

  function openRecommendation(recommendation: BehavioralRecommendation, position: number) {
    void recordRecommendationInteraction({
      productId: recommendation.product.id,
      eventType: "click",
      placement: "recommendations",
      position,
      reasonCode: recommendation.reasons[0]?.code,
      sessionRevision: recommendationOwnerRevision.current,
    }).catch(() => undefined);
    router.push({ pathname: "/product/[id]", params: { id: recommendation.product.id } });
  }

  return <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background">
    <ScreenHeader title="Product recommendations" onBack={() => router.back()} />
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 76, width: "100%", maxWidth: 760, alignSelf: "center" }}>
      {loading && recommendations.length === 0 && <View className="py-10"><LoadingState label="Loading recommendations..." /></View>}
      {error ? <ScreenNotice icon="cloud-offline-outline" title="Could not load recommendations" message={error} actionLabel="Try again" onAction={() => void loadRecommendations(isScreenActive)} /> : null}
      {!loading && !error && recommendations.length === 0 && <ScreenNotice icon="sparkles-outline" title="No recommendations yet" />}
      {recommendations.map((recommendation, index) => <Pressable
        key={recommendation.product.id}
        accessibilityRole="button"
        onPress={() => openRecommendation(recommendation, index + 1)}
        className="mt-4 flex-row rounded-lg border border-border bg-card p-3"
      >
        <ProductImage source={getProductImageSource(recommendation.product.image)} className="h-24 w-24 rounded-lg bg-secondary" resizeMode="cover" />
        <View className="ml-3 flex-1 justify-center">
          <Text className="text-foreground font-bold" numberOfLines={2}>{recommendation.product.name}</Text>
          <Text className="text-primary-text mt-2">₱{Number(recommendation.effective_price).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</Text>
          {recommendation.reasons.map((reason) => <Text key={reason.code} className="text-muted-foreground mt-1 text-xs">{reason.value}</Text>)}
        </View>
      </Pressable>)}
      {loading && recommendations.length > 0 ? <ActivityIndicator className="mt-4" /> : null}
    </ScrollView>
  </SafeAreaView>;
}
