import { FormScrollView, KeyboardViewport, keyboardDismissMode } from "@/components/layout/KeyboardViewport";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ThemedModal, useTheme } from "@/theme/ThemeProvider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useActiveFocusEffect } from "@/hooks/useActiveScreen";
import { useSession } from "@/hooks/useSession";
import { useCartActions } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import { useChat } from "@/hooks/useChat";
import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { MockSignInSheet } from "@/components/account/MockSignInSheet";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { ProductImage } from "@/components/products/ProductImage";
import { getSessionRevision, getLocalUserId } from "@/lib/api";
import { pcBuilder } from "@/lib/pcBuilder";
import { buildSubtotal, COMPONENT_LABELS, SIMPLE_TYPES, migrateLocalBuild, readLegacyBuilds, type BuildComponent, type BuildInput, type BuilderCatalog, type BuilderOption, type BuilderOptions, type LocalBuild, type SavedBuild } from "@/lib/pcBuilderApi";

const money = (value: number) => `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const OPTION_LABELS: Record<BuilderOption["selection_status"], string> = {
  compatible: "Compatible with selected parts",
  unknown: "Compatibility unverified",
  warning: "Check required",
  incompatible: "Not compatible",
  unavailable: "Unavailable",
};
const CATEGORY_ICONS: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  processor: "hardware-chip-outline", motherboard: "git-network-outline", memory: "albums-outline", storage: "server-outline",
  power_supply: "flash-outline", case: "cube-outline", graphics_card: "videocam-outline", cooler: "snow-outline",
  fan: "sync-outline", network_adapter: "wifi-outline", monitor: "desktop-outline", keyboard: "keypad-outline",
  mouse: "move-outline", headset: "headset-outline", speakers: "volume-high-outline", webcam: "camera-outline", ups_avr: "battery-charging-outline",
};
function Action({ title, onPress, disabled = false, primary = false, label, selected }: { label?: string; selected?: boolean; title: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress} className={`min-h-12 min-w-12 justify-center rounded-lg px-4 py-3 ${primary ? "bg-primary" : "border border-border bg-secondary"}`} style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}><Text className={primary ? "text-center font-semibold text-primary-foreground" : "text-center font-semibold text-foreground"}>{title}</Text></Pressable>;
}

export default function BuilderScreen() {
  const { colors, reducedMotion } = useTheme();
  const router = useRouter();
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const { session } = useSession();
  const owner = session.mode === "customer" ? session.user.id : "guest";
  const { refreshCart } = useCartActions();
  const { showToast } = useToast();
  const { open: openChat } = useChat();
  const [section, setSection] = useState<"Build" | "Templates" | "Saved">("Build");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [buildMenu, setBuildMenu] = useState<SavedBuild | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [readAttempt, setReadAttempt] = useState(0);
  const [catalog, setCatalog] = useState<BuilderCatalog | null>(null);
  const [saved, setSaved] = useState<SavedBuild[]>([]);
  const [legacy, setLegacy] = useState<LocalBuild[]>([]);
  const [components, setComponents] = useState<BuildComponent[]>([]);
  const [name, setName] = useState("My PC build");
  const [mode, setMode] = useState<"simple" | "advanced">("simple");
  const [budget, setBudget] = useState("");
  const [editing, setEditing] = useState<SavedBuild | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [optionPage, setOptionPage] = useState(1);
  const [candidateMount, setCandidateMount] = useState("");
  const [optionReload, setOptionReload] = useState(0);
  const [optionResult, setOptionResult] = useState<{ key: string; data?: BuilderOptions; error?: string }>();
  const optionVersion = useRef(0);
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState<"name" | "price_asc" | "price_desc">("name");
  const selectionKey = JSON.stringify(components);
  const pickerKey = JSON.stringify([owner, selectionKey, activeType, query, brand, sort, optionPage, optionReload, candidateMount]);
  const activePickerKey = useRef(pickerKey);
  activePickerKey.current = pickerKey;
  const activeOptions = optionResult?.key === pickerKey ? optionResult : undefined;
  useEffect(() => {
    if (!activeType) return;
    const revision = getSessionRevision();
    const selectionVersion = ++optionVersion.current;
    const isCurrent = () => selectionVersion === optionVersion.current && revision === getSessionRevision() && activePickerKey.current === pickerKey;
    const timer = setTimeout(() => {
      void pcBuilder.options({
        components, component_type: activeType, selection_version: selectionVersion,
        search: query, brand, sort: sort === "price_asc" ? "price" : sort, page: optionPage,
        ...(activeType === "fan" && candidateMount ? { candidate_configuration: { mounting_position: candidateMount } } : {}),
      }).then((data) => {
        if (isCurrent() && data.selection_version === selectionVersion) setOptionResult({ key: pickerKey, data });
      }).catch(() => {
        if (isCurrent()) setOptionResult({ key: pickerKey, error: "Could not check this selection. Try again." });
      });
    }, 250);
    return () => { clearTimeout(timer); optionVersion.current++; };
  }, [activeType, pickerKey, components, query, brand, sort, optionPage, candidateMount]);
  const [shareInput, setShareInput] = useState("");
  const [hydratedOwner, setHydratedOwner] = useState<string | number | null>(null);
  const pending = useRef(false);
  const signInAfterReview = useRef(false);
  const processedShare = useRef("");
  const guestContinuation = useRef<BuildInput | null>(null);
  const products = useMemo(() => Object.values(catalog?.components ?? {}).flat(), [catalog]);
  const byId = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const subtotal = buildSubtotal(components, products);
  const storageKey = `battlefront-builder-draft:${owner}`;

  function loadDraft(input: BuildInput, build: SavedBuild | null = null) {
    setComponents(input.components.map((item) => ({ ...item, configuration: { ...item.configuration } })));
    setSection("Build");
    setDetailsOpen(false);
    setReviewOpen(false);
    setName(input.name); setMode(input.mode); setBudget(input.budget ?? ""); setEditing(build); setError("");
  }
  async function reloadSaved() {
    const revision = getSessionRevision(); const rows = await pcBuilder.list();
    if (revision === getSessionRevision()) setSaved(rows);
  }
  useEffect(() => {
    let active = true;
    setHydratedOwner(null); setCatalog(null); setSaved([]); setEditing(null); setError(""); setActiveType(null);
    setSection("Build"); setDetailsOpen(false); setReviewOpen(false); setBuildMenu(null);
    signInAfterReview.current = false;
    setCatalogError(""); setSavedError(""); setSavedLoading(owner !== "guest");
    setComponents([]); setName("My PC build"); setMode("simple"); setBudget(""); processedShare.current = "";
    void (async () => {
      const [raw, old] = await Promise.all([AsyncStorage.getItem(storageKey), AsyncStorage.getItem("battlefront-api-saved-builds")]);
      if (!active) return;
      setLegacy(readLegacyBuilds(old));
      try {
        const draft = owner !== "guest" && guestContinuation.current ? guestContinuation.current : JSON.parse(raw ?? "null");
        if (owner !== "guest") guestContinuation.current = null;
        if (draft && Array.isArray(draft.components) && draft.components.length <= 32 && draft.components.every((item: BuildComponent) => item && typeof item.key === "string" && Number.isInteger(item.product_id) && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99 && item.configuration && typeof item.configuration === "object")) {
          loadDraft({ name: typeof draft.name === "string" ? draft.name : "My PC build", mode: draft.mode === "advanced" ? "advanced" : "simple", budget: typeof draft.budget === "string" ? draft.budget : null, components: draft.components });
        }
      } catch { /* Invalid local data must not block the live builder. */ }
    })().catch(() => { if (active) setError("Could not restore the local draft."); }).finally(() => { if (active) setHydratedOwner(owner); });
    return () => { active = false; };
  }, [owner, storageKey]);
  useEffect(() => {
    if (hydratedOwner !== owner) return;
    const timer = setTimeout(() => { void AsyncStorage.setItem(storageKey, JSON.stringify({ name, mode, budget, components })).catch(() => undefined); }, 400);
    return () => clearTimeout(timer);
  }, [storageKey, hydratedOwner, owner, name, mode, budget, components]);
  useActiveFocusEffect(useCallback(() => {
    let active = true; const revision = getSessionRevision();
    const isCurrent = () => active && revision === getSessionRevision();
    setCatalogError("");
    void pcBuilder.catalog().then((data) => {
      if (isCurrent()) setCatalog(data);
    }).catch(() => {
      if (isCurrent()) setCatalogError("Could not load the component catalog.");
    });
    if (owner !== "guest") {
      setSavedLoading(true);
      setSavedError("");
      void pcBuilder.list().then((rows) => {
        if (isCurrent()) setSaved(rows);
      }).catch(() => {
        if (isCurrent()) setSavedError("Could not load your saved builds.");
      }).finally(() => {
        if (isCurrent()) setSavedLoading(false);
      });
    }
    return () => { active = false; };
  }, [owner, readAttempt]));
  useEffect(() => {
    if (!shared || !catalog || hydratedOwner !== owner || processedShare.current === shared) return;
    const revision = getSessionRevision(); processedShare.current = shared;
    void pcBuilder.shared(shared).then((build) => { if (revision === getSessionRevision()) loadDraft({ name: `${build.name} (copy)`.slice(0, 120), mode: build.mode, budget: build.budget, components: build.items }); })
      .catch((reason) => { if (revision === getSessionRevision()) setError(reason.message); });
  }, [shared, catalog, hydratedOwner, owner]);
  async function run(task: (current: () => void) => Promise<void>) {
    if (pending.current) return;
    const revision = getSessionRevision();
    const current = () => { if (revision !== getSessionRevision()) throw new Error("Your account changed. Reopen the builder."); };
    pending.current = true; setBusy(true); setError("");
    try { await task(current); }
    catch (reason) { if (revision === getSessionRevision()) setError(reason instanceof Error ? reason.message : "Could not complete this action. Check your saved builds and cart before retrying."); }
    finally { pending.current = false; setBusy(false); }
  }
  function input(): BuildInput {
    if (!name.trim() || name.trim().length > 120) throw new Error("Enter a build name of up to 120 characters.");
    if (budget && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) throw new Error("Enter a valid budget.");
    return { name: name.trim(), mode, budget: budget || null, components, ...(editing ? { edit_version: editing.edit_version } : {}) };
  }
  function saveBuild(addToCart = false) {
    if (addToCart && components.length === 0) {
      setError("Add at least one part before adding it to your cart.");
      return;
    }
    if (owner === "guest") {
      guestContinuation.current = { name, mode, budget: budget || null, components };
      signInAfterReview.current = Platform.OS === "ios";
      setReviewOpen(false);
      if (!signInAfterReview.current) setSignIn(true);
      return;
    }
    void run(async (current) => {
      const build = await pcBuilder.save(input(), editing?.uuid); current(); setEditing(build);
      await reloadSaved(); current();
      if (addToCart) {
        await pcBuilder.addToCart(build.uuid); current(); await refreshCart(true); current();
        setReviewOpen(false);
        showToast("Selected parts added to your cart."); router.push("/(tabs)/cart");
      } else showToast("Build saved to your account.");
    });
  }
  function commitSelection(parts: BuildComponent[], apply: () => void, checkedPickerKey?: string) {
    void run(async (current) => {
      const result = await pcBuilder.validate(parts);
      current();
      if (checkedPickerKey && checkedPickerKey !== activePickerKey.current) return;
      if (!result.can_purchase) {
        setOptionReload((value) => value + 1);
        throw new Error(result.purchase_blockers?.join(" ") || "These parts cannot be used together.");
      }
      apply();
    });
  }
  function updatePart(parts: BuildComponent[]) {
    commitSelection(parts, () => setComponents(parts));
  }
  function choose(product: BuilderOption) {
    if (busy || !activeOptions?.data || !product.selectable) return;
    commitSelection(product.proposed_components, () => {
      setComponents(product.proposed_components.map((part) => ({ ...part, component_type: byId.get(part.product_id)?.component_type })));
      setActiveType(null);
    }, pickerKey);
  }
  const fanPositions = byId.get(components.find((item) => byId.get(item.product_id)?.component_type === "case")?.product_id ?? 0)?.specifications.fan_mounting_positions;
  const partCount = components.reduce((total, part) => total + part.quantity, 0);
  const ready = catalog !== null && hydratedOwner === owner;
  const actionError = error ? <Text accessibilityRole="alert" className="rounded-lg border border-border bg-card p-3 text-danger">{error}</Text> : null;
  const retry = () => setReadAttempt((attempt) => attempt + 1);

  function clearFilters() {
    setQuery("");
    setBrand("");
    setSort("name");
    setCandidateMount("");
    setOptionPage(1);
  }

  function startNewBuild() {
    Alert.alert("Start a new build?", "Your current draft will be replaced. Account builds remain saved.", [
      { text: "Keep draft", style: "cancel" },
      { text: "New build", onPress: () => loadDraft({ name: "My PC build", mode: "simple", budget: null, components: [] }) },
    ]);
  }

  return <SafeAreaView edges={["left", "right"]} className="flex-1 bg-background">
    <ScreenHeader title="PC Builder" right={
      <Pressable accessibilityRole="button" accessibilityLabel="Battlefront support" onPress={(event) => openChat(event.nativeEvent.target)} className="h-12 w-12 items-center justify-center rounded-lg border border-border bg-card" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        <Ionicons accessible={false} name="chatbubble-ellipses-outline" size={21} color={colors.icon} />
      </Pressable>
    } />
    <View accessibilityRole="tablist" className="w-full max-w-[760px] flex-row self-center border-b border-border px-4">
      {(["Build", "Templates", "Saved"] as const).map((item) => (
        <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: section === item }} onPress={() => { setSection(item); setError(""); }} className={section === item ? "min-h-12 flex-1 items-center justify-center border-b-2 border-primary px-1 py-2" : "min-h-12 flex-1 items-center justify-center border-b-2 border-transparent px-1 py-2"}>
          <Text className={section === item ? "text-center font-bold text-primary-text" : "text-center font-semibold text-muted-foreground"}>{item}</Text>
        </Pressable>
      ))}
    </View>
    <KeyboardViewport>
      <FormScrollView key={section} className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 16, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        {actionError}
        {catalogError && <ScreenNotice icon="cloud-offline-outline" title="Catalog unavailable" message={catalogError} actionLabel="Retry" onAction={retry} />}
        {!ready && !catalogError && <ActivityIndicator accessibilityLabel="Loading PC builder" className="my-6" />}
        {ready && catalog && section === "Build" && <>
          <View className="gap-2">
            <Text accessibilityRole="header" className="text-lg font-bold text-foreground">Choose your components</Text>
            <View className="flex-row gap-2">
              {(["simple", "advanced"] as const).map((item) => <View key={item} className="flex-1">
                <Action title={item === "simple" ? "Simple" : "Advanced"} selected={mode === item} primary={mode === item} disabled={busy} onPress={() => setMode(item)} />
              </View>)}
            </View>
          </View>
          <View className="rounded-lg border border-border bg-card">
            {(mode === "simple" ? SIMPLE_TYPES : Object.keys(COMPONENT_LABELS)).map((type) => {
              const selected = components.filter((item) => (byId.get(item.product_id)?.component_type ?? item.component_type) === type);
              const first = selected.length ? byId.get(selected[0].product_id) : null;
              return <Pressable key={type} accessibilityRole="button" accessibilityLabel={`${selected.length ? "Change" : "Choose"} ${COMPONENT_LABELS[type]}`} accessibilityHint={selected.length ? first?.name ?? "Unavailable selection" : undefined} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { setFiltersOpen(false); setQuery(""); setSort("name"); setBrand(""); setOptionPage(1); setCandidateMount(""); setOptionReload((value) => value + 1); setError(""); setActiveType(type); }} className="min-h-12 flex-row items-center gap-3 border-b border-border px-3 py-3 last:border-b-0" style={({ pressed }) => ({ opacity: busy ? 0.45 : pressed ? 0.75 : 1 })}>
                <View className="h-12 w-12 items-center justify-center rounded-lg bg-secondary">
                  {first?.image_url ? <ProductImage source={{ uri: first.image_url }} style={{ width: 40, height: 40 }} resizeMode="contain" /> : <Ionicons name={CATEGORY_ICONS[type] ?? "hardware-chip-outline"} size={22} color={colors.icon} accessible={false} />}
                </View>
                <View className="flex-1">
                  <Text className="text-foreground font-semibold">{COMPONENT_LABELS[type]}</Text>
                  <Text numberOfLines={2} className="mt-1 text-sm text-muted-foreground">{selected.length ? first?.name ?? "This part is unavailable. Choose a replacement." : "No part selected"}</Text>
                  {selected.length > 1 && <Text className="mt-1 text-xs text-muted-foreground">+{selected.length - 1} more selections</Text>}
                </View>
                <Text className="text-primary-text font-semibold">{selected.length ? "Edit" : "+ Add"}</Text>
              </Pressable>;
            })}
          </View>
          <View className="rounded-lg border border-border bg-card px-4">
            <Pressable accessibilityRole="button" accessibilityLabel="Build details" accessibilityState={{ expanded: detailsOpen }} onPress={() => setDetailsOpen((open) => !open)} className="min-h-12 flex-row items-center gap-3 py-3">
              <View className="flex-1">
                <Text className="font-semibold text-foreground">Build details</Text>
                <Text className="mt-0.5 text-sm text-muted-foreground" numberOfLines={2}>{name || "Untitled build"}</Text>
              </View>
              <Ionicons accessible={false} name={detailsOpen ? "chevron-up" : "chevron-down"} size={17} color={colors.icon} />
            </Pressable>
            {detailsOpen && <View className="gap-2 border-t border-border py-4">
              <Text className="font-semibold text-foreground">Build name</Text>
              <TextInput accessibilityLabel="Build name" value={name} onChangeText={setName} editable={!busy} maxLength={120} returnKeyType="done" className="min-h-12 rounded-lg border border-control-border bg-background px-3 text-foreground" />
              <Text className="mt-2 font-semibold text-foreground">Budget (PHP, optional)</Text>
              <TextInput accessibilityLabel="Build budget" value={budget} onChangeText={setBudget} editable={!busy} keyboardType="decimal-pad" returnKeyType="done" className="min-h-12 rounded-lg border border-control-border bg-background px-3 text-foreground" />
              <Action title="New build" disabled={busy} onPress={startNewBuild} />
            </View>}
          </View>
        </>}
        {ready && catalog && section === "Templates" && <>
          <Text accessibilityRole="header" className="text-foreground text-lg font-bold">Build templates</Text>{catalog.templates.length === 0 ? <Text className="mt-2 text-muted-foreground">No verified templates are currently available.</Text> : catalog.templates.map((template) => <View key={template.uuid} className="gap-2 rounded-lg border border-border bg-card p-4"><Text className="text-foreground font-semibold">{template.name}</Text><Text className="text-muted-foreground">{template.description}</Text><Action title="Use template" label={"Use " + template.name + " template"} disabled={busy} onPress={() => commitSelection(template.components, () => loadDraft({ name: template.name, mode: "simple", budget: template.budget, components: template.components }))} /></View>)}
        </>}
        {ready && catalog && section === "Saved" && <>
          <View className="gap-2">
            <Text accessibilityRole="header" className="text-lg font-bold text-foreground">Saved builds</Text>
            {owner === "guest" ? <ScreenNotice icon="bookmark-outline" title="Sign in to see your builds" actionLabel="Sign in" onAction={() => setSignIn(true)} />
              : savedLoading ? <ActivityIndicator accessibilityLabel="Loading saved builds" className="my-4" />
              : savedError ? <ScreenNotice icon="cloud-offline-outline" title={savedError} actionLabel="Retry" onAction={retry} />
              : saved.length === 0 ? <ScreenNotice icon="bookmark-outline" title="No saved builds yet" message="Save a build from the review screen to find it here." />
              : saved.map((build) => (
                <View key={build.uuid} className="flex-row items-center gap-2 rounded-lg border border-border bg-card px-3">
                  <Pressable accessibilityRole="button" accessibilityLabel={"Open " + build.name} disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => loadDraft({ name: build.name, mode: build.mode, budget: build.budget, components: build.items }, build)} className="min-h-12 flex-1 justify-center py-3" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                    <Text className="font-semibold text-foreground">{build.name}</Text>
                    {editing?.uuid === build.uuid && <Text className="text-sm text-muted-foreground">Current draft</Text>}
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={"More actions for " + build.name} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => setBuildMenu(build)} className="h-12 w-12 items-center justify-center" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                    <Ionicons accessible={false} name="ellipsis-horizontal" size={22} color={colors.icon} />
                  </Pressable>
                </View>
              ))}
          </View>
          {legacy.length > 0 && <View className="gap-3 rounded-lg border border-border bg-card p-4"><Text accessibilityRole="header" className="text-foreground text-lg font-bold">Previous local builds</Text><Text className="text-muted-foreground">Import a copy to this account. Original local builds stay on this device.</Text>{legacy.map((build) => <Action key={build.id} title={`Import ${build.name}`} disabled={busy} onPress={() => {
            if (owner === "guest") { setSignIn(true); return; }
            const result = migrateLocalBuild(build, catalog);
            Alert.alert("Import local build?", result.missing.length ? `Some parts are unavailable and need replacements: ${result.missing.join(", ")}. Your original build will stay unchanged.` : "Create an account copy of this local build?", [{ text: "Cancel", style: "cancel" }, { text: "Import copy", onPress: () => void run(async (current) => { const created = await pcBuilder.save(result.input); current(); loadDraft({ ...result.input, components: created.items }, created); await reloadSaved(); showToast("Local build copied to your account."); }) }]);
          }} />)}</View>}
          <Text accessibilityRole="header" className="text-foreground text-lg font-bold">Open a shared build</Text><TextInput accessibilityLabel="Shared build link" value={shareInput} onChangeText={setShareInput} editable={!busy} autoCapitalize="none" autoCorrect={false} returnKeyType="done" placeholder="Paste a Battlefront build link" className="mt-2 min-h-12 rounded-lg border border-control-border px-3 text-foreground" />
          <View className="mt-2"><Action title="Open as a new draft" disabled={busy} onPress={() => {
            const token = shareInput.trim().split(/[/?#]/).filter(Boolean).find((part) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(part));
            if (!token) { setError("Paste a valid shared build link or token."); return; }
            void run(async (current) => { const build = await pcBuilder.shared(token); current(); loadDraft({ name: `${build.name} (copy)`.slice(0, 120), mode: build.mode, budget: build.budget, components: build.items }); });
          }} /></View>
        </>}
        {busy && <ActivityIndicator accessibilityLabel="Updating build" />}
      </FormScrollView>
      {ready && section === "Build" && partCount > 0 && <View className="border-t border-border bg-card">
        <View className="w-full max-w-[760px] flex-row flex-wrap items-center gap-3 self-center px-4 py-2">
          <View className="min-w-28 flex-1">
            <Text className="text-sm text-muted-foreground">Estimated subtotal</Text>
            <Text className="text-lg font-bold text-foreground">{money(subtotal)}</Text>
          </View>
          <Action title="Review build" label={"Review build, " + partCount + (partCount === 1 ? " part" : " parts")} onPress={() => { setError(""); setReviewOpen(true); }} />
        </View>
      </View>}
    </KeyboardViewport>
    <ThemedModal
      visible={reviewOpen && ready}
      animationType={reducedMotion ? "none" : "slide"}
      presentationStyle="fullScreen"
      onRequestClose={() => setReviewOpen(false)}
      onDismiss={() => {
        if (!signInAfterReview.current) return;
        signInAfterReview.current = false;
        if (getLocalUserId() === "guest") setSignIn(true);
      }}
    >
      <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background" accessibilityViewIsModal>
        <ScreenHeader title="Review build" onBack={() => setReviewOpen(false)} />
        <FormScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16, maxWidth: 760, width: "100%", alignSelf: "center" }}>
          <View className="gap-2 rounded-lg border border-border bg-card p-4">
            <Text accessibilityRole="header" className="text-lg font-bold text-foreground">{name || "Untitled build"}</Text>
            <Text className="text-sm text-muted-foreground">Estimated subtotal</Text>
            <Text className="text-2xl font-bold text-foreground">{money(subtotal)}</Text>
            {budget && Number(budget) > 0 && <Text className={subtotal > Number(budget) ? "text-danger" : "text-muted-foreground"}>{subtotal > Number(budget) ? "Over budget by " + money(subtotal - Number(budget)) : money(Number(budget) - subtotal) + " remaining in budget"}</Text>}
            <Text className="text-sm text-muted-foreground">Current price and stock are confirmed at checkout.</Text>
          </View>
          <Text accessibilityRole="header" className="text-lg font-bold text-foreground">Selected parts</Text>
          {partCount === 0 && <ScreenNotice icon="cube-outline" title="No parts selected" actionLabel="Back to build" onAction={() => setReviewOpen(false)} />}
          <View className="gap-3">{components.map((item) => { const product = byId.get(item.product_id); const type = product?.component_type ?? item.component_type; return <View key={item.key} className="rounded-lg border border-border bg-card p-4">
            <Text className="text-foreground font-semibold">{product?.name ?? `Unavailable component #${item.product_id}`}</Text><Text className="mt-1 text-muted-foreground">{product ? money(Number(product.price) * item.quantity) : "Replace this selection"} · Qty {item.quantity}</Text>
            {product && !product.specifications_reviewed && <Text className="mt-1 text-muted-foreground">Product specifications are pending review.</Text>}
            <View className="mt-2 flex-row flex-wrap gap-2"><Action title="−" label={"Decrease quantity for " + (product?.name ?? "part")} disabled={busy || item.quantity <= 1} onPress={() => updatePart(components.map((row) => row.key === item.key ? { ...row, quantity: row.quantity - 1 } : row))} /><Action title="+" label={"Increase quantity for " + (product?.name ?? "part")} disabled={busy || item.quantity >= Math.min(99, product?.stock_quantity ?? 0)} onPress={() => updatePart(components.map((row) => row.key === item.key ? { ...row, quantity: row.quantity + 1 } : row))} /><Action title="Remove" label={"Remove " + (product?.name ?? "part")} disabled={busy} onPress={() => setComponents((rows) => rows.filter((row) => row.key !== item.key))} /></View>
            {type === "fan" && Array.isArray(fanPositions) && <View className="mt-2 gap-2"><Text className="text-foreground">Case mounting position</Text>{fanPositions.map((position: unknown) => typeof position === "string" ? <Action key={position} title={position} selected={item.configuration.mounting_position === position} primary={item.configuration.mounting_position === position} disabled={busy} onPress={() => updatePart(components.map((row) => row.key === item.key ? { ...row, configuration: { ...row.configuration, mounting_position: position } } : row))} /> : null)}</View>}
          </View>; })}</View>
          {actionError}
          <View className="gap-2">
            <Action title="Add selected parts to cart" primary disabled={busy || partCount === 0} onPress={() => saveBuild(true)} />
            <Action title={editing ? "Save changes" : owner === "guest" ? "Sign in to save build" : "Save build"} disabled={busy || partCount === 0} onPress={() => saveBuild()} />
          </View>
          {busy && <ActivityIndicator accessibilityLabel="Updating build" />}
        </FormScrollView>
      </SafeAreaView>
    </ThemedModal>
    <ThemedModal transparent visible={buildMenu !== null} animationType={reducedMotion ? "none" : "fade"} onRequestClose={() => setBuildMenu(null)}>
      <SafeAreaView className="flex-1 justify-end bg-black/50 px-4 pb-4" accessibilityViewIsModal>
        {buildMenu && <FormScrollView style={{ maxHeight: "85%", flexGrow: 0 }} contentContainerStyle={{ padding: 16, gap: 8, width: "100%", maxWidth: 480, alignSelf: "center" }} className="rounded-lg border border-border bg-card">
          <Text accessibilityRole="header" className="text-lg font-bold text-foreground">{buildMenu.name}</Text>
          <Action title="Duplicate" onPress={() => {
            setBuildMenu(null);
            void run(async (current) => { await pcBuilder.duplicate(buildMenu.uuid); current(); await reloadSaved(); });
          }} />
          <Action title="Share" onPress={() => {
            setBuildMenu(null);
            void run(async (current) => {
              const result = await pcBuilder.share(buildMenu.uuid);
              current();
              await reloadSaved();
              current();
              await Share.share({ message: buildMenu.name + "\n" + result.url });
            });
          }} />
          {buildMenu.share_enabled && <Action title="Stop sharing" onPress={() => {
            setBuildMenu(null);
            void run(async (current) => { await pcBuilder.stopSharing(buildMenu.uuid); current(); await reloadSaved(); });
          }} />}
          <Action title="Delete build" onPress={() => {
            setBuildMenu(null);
            Alert.alert("Delete saved build?", buildMenu.name, [
              { text: "Keep", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => void run(async (current) => {
                await pcBuilder.remove(buildMenu.uuid);
                current();
                if (editing?.uuid === buildMenu.uuid) setEditing(null);
                await reloadSaved();
              }) },
            ]);
          }} />
          <Action title="Cancel" onPress={() => setBuildMenu(null)} />
        </FormScrollView>}
      </SafeAreaView>
    </ThemedModal>
    <ThemedModal visible={activeType !== null} animationType={reducedMotion ? "none" : "slide"} presentationStyle="fullScreen" onRequestClose={() => setActiveType(null)}>
      <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background" accessibilityViewIsModal>
        <KeyboardViewport>
          <ScreenHeader title={COMPONENT_LABELS[activeType ?? ""] ?? "Choose a component"} onBack={() => setActiveType(null)} />
          <View className="w-full max-w-[760px] gap-2 self-center px-4 py-3">
            <TextInput accessibilityLabel="Search components" value={query} onChangeText={(value) => { setOptionPage(1); setQuery(value); }} placeholder="Search components" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} returnKeyType="search" className="min-h-12 rounded-lg border border-control-border bg-card px-3 text-foreground" />
            <Pressable accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen((open) => !open)} className="min-h-12 flex-row items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <Ionicons accessible={false} name="options-outline" size={20} color={colors.icon} />
              <Text className="flex-1 font-semibold text-foreground">{brand || sort !== "name" || candidateMount ? "Filters applied" : "Filters"}</Text>
              <Ionicons accessible={false} name={filtersOpen ? "chevron-up" : "chevron-down"} size={17} color={colors.icon} />
            </Pressable>
          </View>
          {error ? <Text accessibilityLiveRegion="polite" className="px-4 py-2 text-danger">{error}</Text> : null}
          {activeOptions?.error ? <View className="px-4 py-2"><Text accessibilityLiveRegion="polite" className="text-danger">{activeOptions.error}</Text><Action title="Try again" onPress={() => setOptionReload((value) => value + 1)} /></View> : null}
          {!activeOptions && <ActivityIndicator accessibilityLabel="Checking compatible parts" />}
          <FlatList
            data={activeOptions?.data?.products ?? []}
            keyExtractor={(product) => String(product.id)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={keyboardDismissMode}
            style={{ flex: 1 }}
            ListHeaderComponent={filtersOpen ? <View className="mb-3 gap-2 rounded-lg border border-border bg-card p-3">
              <Text accessibilityRole="header" className="font-semibold text-foreground">Filter and sort</Text>
            {activeType === "fan" && Array.isArray(fanPositions) && fanPositions.length > 0 && (
              <View className="mt-3 gap-2"><Text className="text-foreground">Case mounting position</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {fanPositions.filter((position): position is string => typeof position === "string").map((position) => <Action key={position} title={position} selected={candidateMount === position} primary={candidateMount === position} onPress={() => { setOptionPage(1); setCandidateMount(position); }} />)}
                </ScrollView>
              </View>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 10 }}>
              <Action title="All brands" selected={!brand} primary={!brand} onPress={() => { setOptionPage(1); setBrand(""); }} />
              {[...new Set((catalog?.components[activeType ?? ""] ?? []).map((product) => product.brand).filter((value): value is string => Boolean(value)))].sort().map((value) => <Action key={value} title={value} selected={brand === value} primary={brand === value} onPress={() => { setOptionPage(1); setBrand(value); }} />)}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(["name", "price_asc", "price_desc"] as const).map((value) => <Action key={value} title={value === "name" ? "Name" : value === "price_asc" ? "Price: low to high" : "Price: high to low"} selected={sort === value} primary={sort === value} onPress={() => { setOptionPage(1); setSort(value); }} />)}
            </ScrollView>
              <Action title="Clear filters" onPress={clearFilters} />
              <Action title="Show results" onPress={() => setFiltersOpen(false)} />
            </View> : undefined}
            ListEmptyComponent={activeOptions?.data ? <ScreenNotice icon="search-outline" title="No matching components" actionLabel="Clear filters" onAction={clearFilters} /> : undefined}
            contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12, width: "100%", maxWidth: 760, alignSelf: "center" }}
            renderItem={({ item: product }) => {
            const selected = components.some((item) => item.product_id === product.id);
            return <View className="rounded-lg border border-border bg-card p-4">
              <View className="flex-row items-center gap-3">
                <View className="h-20 w-20 items-center justify-center rounded-lg bg-secondary">{product.image_url ? <ProductImage source={{ uri: product.image_url }} style={{ width: 72, height: 72 }} resizeMode="contain" /> : <Ionicons name={CATEGORY_ICONS[product.component_type] ?? "hardware-chip-outline"} size={28} color={colors.icon} />}</View>
                <View className="flex-1"><Text className="text-foreground font-semibold" numberOfLines={3}>{product.name}</Text><Text className="mt-1 text-primary-text font-bold">{money(Number(product.price))}</Text><Text className="mt-1 text-xs text-muted-foreground">{(product.stock_quantity ?? 0) > 0 ? `${product.stock_quantity} in stock` : "Out of stock"}</Text></View>
              </View>
              <Text className="mt-3 text-xs leading-5 text-muted-foreground">{Object.entries(product.specifications).slice(0, 4).map(([key, value]) => `${key.replace(/_/g, " ")}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`).join(" · ")}</Text>
              <Text className={product.selection_status === "incompatible" ? "mt-2 font-semibold text-danger" : "mt-2 text-sm text-muted-foreground"}>{OPTION_LABELS[product.selection_status]}</Text>
              {product.selection_reasons.map((reason) => <Text key={reason} className="mt-1 text-xs text-muted-foreground">{reason}</Text>)}
              <View className="mt-3"><Action title={selected ? "Remove part" : "Add part"} label={(selected ? "Remove " : "Add ") + product.name} primary={!selected && product.selectable} disabled={busy || (!selected && !product.selectable)} onPress={() => selected ? setComponents((rows) => rows.filter((item) => item.product_id !== product.id)) : choose(product)} /></View>
            </View>;
          }} />
          {activeOptions?.data && activeOptions.data.last_page > 1 && <View className="w-full max-w-[760px] flex-row flex-wrap items-center justify-between gap-2 self-center px-4 py-2">
            <Action title="Previous" disabled={optionPage <= 1} onPress={() => setOptionPage((page) => page - 1)} />
            <Text className="self-center text-foreground">Page {optionPage} of {activeOptions.data.last_page}</Text>
            <Action title="Next" disabled={optionPage >= activeOptions.data.last_page} onPress={() => setOptionPage((page) => page + 1)} />
          </View>}
        </KeyboardViewport>
      </SafeAreaView>
    </ThemedModal>
    <MockSignInSheet visible={signIn} onClose={() => { if (getLocalUserId() === "guest") guestContinuation.current = null; setSignIn(false); }} />
  </SafeAreaView>;
}
