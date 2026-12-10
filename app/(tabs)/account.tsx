import { FormScrollView, KeyboardViewport } from "@/components/layout/KeyboardViewport";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GestureResponderEvent } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MockSignInSheet } from "@/components/account/MockSignInSheet";
import { PasswordForm } from "@/components/account/PasswordForm";
import { useChat } from "@/hooks/useChat";
import { ScreenHeader } from "@/components/layout/ScreenHeader";
import { ScreenNotice } from "@/components/layout/ScreenNotice";
import { LoadingState } from "@/components/layout/LoadingState";
import { useSession } from "@/hooks/useSession";
import { getSessionRevision, getNegrosDeliveryLocations, getDeliveryLocations, resolveDeliveryLocation } from "@/lib/api";
import { DeliveryAddressFields } from "@/components/addresses/DeliveryAddressFields";
import { EMPTY_DELIVERY_ADDRESS, formatDeliveryAddress, isCompleteDeliveryAddress, type DeliveryAddress, type DeliveryBarangay, type DeliveryLocation } from "@/lib/deliveryAddress";
import { loadSavedAddresses, persistSavedAddresses, type SavedAddress } from "@/lib/savedAddresses";
import { ThemedModal, useTheme } from "@/theme/ThemeProvider";
import { useToast } from "@/hooks/useToast";

type AccountRowProps = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  detail?: string;
  onPress: (event: GestureResponderEvent) => void;
  first?: boolean;
  destructive?: boolean;
  disabled?: boolean;
};

function AccountRow({ icon, label, detail, onPress, first, destructive, disabled }: AccountRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={detail}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={["min-h-12 flex-row items-center gap-3 px-4 py-3", first ? "" : "border-t border-border"].join(" ")}
      style={({ pressed }) => ({ opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}
    >
      <Ionicons accessible={false} name={icon} size={21} color={destructive ? colors.primaryText : colors.icon} />
      <View className="flex-1">
        <Text className={destructive ? "font-semibold text-danger" : "font-semibold text-foreground"}>{label}</Text>
        {detail && <Text className="mt-0.5 text-sm text-muted-foreground">{detail}</Text>}
      </View>
      {!destructive && <Ionicons accessible={false} name="chevron-forward" size={17} color={colors.muted} />}
    </Pressable>
  );
}

function AccountGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="px-1 text-sm font-semibold text-muted-foreground">{title}</Text>
      <View className="rounded-lg border border-border bg-card">{children}</View>
    </View>
  );
}

export default function AccountScreen() {
  const router = useRouter();
  const { isDark, toggleMode, colors, reducedMotion } = useTheme();
  const { showToast } = useToast();
  const { session, isHydrated, signOut, saveProfile, refreshProfile } = useSession();
  const isCustomer = session.mode === "customer";
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const { open: openChat } = useChat();
  const [selectedUtility, setSelectedUtility] = useState<"Account settings" | "Delivery addresses" | null>(null);
  const [returnsToProfile, setReturnsToProfile] = useState(false);
  const [addressLoadFailed, setAddressLoadFailed] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [isAddressesLoading, setIsAddressesLoading] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [isAddingAddress, setIsAddingAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState("");
  const [newAddressRecipient, setNewAddressRecipient] = useState("");
  const [newAddressPhone, setNewAddressPhone] = useState("");
  const [newAddress, setNewAddress] = useState<DeliveryAddress>(EMPTY_DELIVERY_ADDRESS);
  const [locations, setLocations] = useState<DeliveryLocation[]>([]);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");

  const [personalizedRecommendationsEnabled, setPersonalizedRecommendationsEnabled] = useState(true);
  const [searchRecommendationsEnabled, setSearchRecommendationsEnabled] = useState(true);
  const [productViewRecommendationsEnabled, setProductViewRecommendationsEnabled] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [isProfileLoaded, setIsProfileLoaded] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const customerId = session.mode === "customer" ? session.user.id : null;
  const previousCustomerId = useRef(customerId);
  useEffect(() => {
    const previousId = previousCustomerId.current;
    previousCustomerId.current = customerId;
    if (previousId === null || previousId === customerId) return;
    setSelectedUtility(null);
    setReturnsToProfile(false);
    setAddressLoadFailed(false);
    setNewAddressLabel(""); setNewAddressRecipient(""); setNewAddressPhone("");
    setProfileName(""); setProfileEmail(""); setProfilePhone("");
    setPersonalizedRecommendationsEnabled(true); setSearchRecommendationsEnabled(true); setProductViewRecommendationsEnabled(true);
    setSavedAddresses([]); setIsAddingAddress(false); setNewAddress(EMPTY_DELIVERY_ADDRESS); setLocations([]);
    setAddressError(""); setProfileError("");
    setIsSavingAddress(false); setIsAddressesLoading(false); setIsSavingProfile(false); setIsProfileLoading(false); setIsProfileLoaded(false);
  }, [customerId]);
  useEffect(() => {
    const cityCode = newAddress.delivery_destination;
    if (!/^\d{10}$/.test(cityCode) || !locations.some((item) => item.code === cityCode)) return;
    if (locations.find((item) => item.code === cityCode)?.barangays.length) return;
    let active = true;
    void getDeliveryLocations<DeliveryBarangay>("barangays", cityCode).then((barangays) => {
      if (active) setLocations((current) => current.map((item) => item.code === cityCode ? { ...item, barangays } : item));
    }).catch((reason) => { if (active) setAddressError(reason instanceof Error ? reason.message : "Could not load barangays."); });
    return () => { active = false; };
  }, [newAddress.delivery_destination, locations]);

  async function openProfileSettings() {
    const revision = getSessionRevision();
    setSelectedUtility("Account settings"); setProfileError(""); setIsProfileLoading(true);
    try {
      const user = await refreshProfile();
      if (getSessionRevision() !== revision) return;
      setProfileName(user.name); setProfileEmail(user.email);
      setProfilePhone(user.default_delivery_contact_number ?? "");
      setPersonalizedRecommendationsEnabled(user.personalized_recommendations_enabled);
      setSearchRecommendationsEnabled(user.search_recommendations_enabled);
      setProductViewRecommendationsEnabled(user.product_view_recommendations_enabled);
      setIsProfileLoaded(true);
    } catch (reason) { if (getSessionRevision() === revision) setProfileError(reason instanceof Error ? reason.message : "Could not load your profile."); }
    finally { if (getSessionRevision() === revision) setIsProfileLoading(false); }
  }

  async function submitProfile() {
    if (isSavingProfile || !isProfileLoaded || customerId === null) return;
    if (!profileName.trim() || !profileEmail.trim()) { setProfileError("Enter your name and email address."); return; }
    const revision = getSessionRevision();
    setIsSavingProfile(true); setProfileError("");
    try {
      await saveProfile({
        name: profileName,
        email: profileEmail,
        default_delivery_contact_number: profilePhone.trim() || null,
        personalized_recommendations_enabled: personalizedRecommendationsEnabled,
        search_recommendations_enabled: searchRecommendationsEnabled,
        product_view_recommendations_enabled: productViewRecommendationsEnabled,
      }, customerId);
      if (getSessionRevision() === revision) setSelectedUtility(null);
    } catch (reason) { if (getSessionRevision() === revision) setProfileError(reason instanceof Error ? reason.message : "Could not save your profile."); }
    finally { if (getSessionRevision() === revision) setIsSavingProfile(false); }
  }

  async function useDefaultAddress(address: SavedAddress | null) {
    if (isSavingAddress) return;
    const revision = getSessionRevision();
    setIsSavingAddress(true); setAddressError("");
    try {
      const user = await refreshProfile();
      if (address && (!address.delivery_destination || !address.delivery_barangay_code || !address.delivery_address_details)) throw new Error("Recreate this address with a city and barangay before setting it as default.");
      const city = address?.delivery_destination ? await resolveDeliveryLocation(address.delivery_destination) : null;
      if (getSessionRevision() !== revision) return;
      await saveProfile(address ? {
        name: user.name, email: user.email, default_delivery_address_action: "save",
        default_delivery_region_code: city?.region_code,
        default_delivery_province_code: city?.province?.code ?? null,
        default_delivery_city_code: address.delivery_destination,
        default_delivery_barangay_code: address.delivery_barangay_code,
        default_delivery_address_details: address.delivery_address_details,
      } : { name: user.name, email: user.email, default_delivery_address_action: "clear" }, user.id);
    } catch (reason) { if (getSessionRevision() === revision) setAddressError(reason instanceof Error ? reason.message : "Could not update your default address."); }
    finally { if (getSessionRevision() === revision) setIsSavingAddress(false); }
  }

  async function openSavedAddresses(fromProfile = false) {
    setReturnsToProfile(fromProfile);
    setAddressLoadFailed(false);
    setSelectedUtility("Delivery addresses");
    setIsAddressesLoading(true);
    setAddressError("");
    const revision = getSessionRevision();
    try {
      const [addresses, , directory] = await Promise.all([loadSavedAddresses(), refreshProfile(), getNegrosDeliveryLocations()]);
      if (getSessionRevision() === revision) { setSavedAddresses(addresses); setLocations(directory); }
    } catch (reason) { if (getSessionRevision() === revision) {
        setAddressLoadFailed(true);
        setAddressError(reason instanceof Error ? reason.message : "Could not load your addresses.");
      } }
    finally { if (getSessionRevision() === revision) setIsAddressesLoading(false); }
  }

  async function removeSavedAddress(addressId: string) {
    if (isSavingAddress) return;
    const revision = getSessionRevision();
    const nextAddresses = savedAddresses.filter((address) => address.id !== addressId);
    setIsSavingAddress(true);
    try {
      await persistSavedAddresses(nextAddresses);
      if (getSessionRevision() !== revision) return;
      setSavedAddresses(nextAddresses);
      setAddressError("");
    } catch {
      if (getSessionRevision() === revision) setAddressError("Couldn't remove this address. Please try again.");
    } finally {
      if (getSessionRevision() === revision) setIsSavingAddress(false);
    }
  }

  async function addSavedAddress() {
    if (isSavingAddress) return;
    const revision = getSessionRevision();
    const label = newAddressLabel.trim();
    const recipient = newAddressRecipient.trim();
    const phone = newAddressPhone.trim();
    if (!label || !recipient || !phone || !isCompleteDeliveryAddress(newAddress, locations)) {
      setAddressError("Complete the label, recipient, phone, city, barangay, and street details.");
      return;
    }

    const existingAddress = savedAddresses.find((address) => address.label.toLowerCase() === label.toLowerCase());
    const savedEntry: SavedAddress = {
      id: existingAddress?.id ?? `address-${Date.now()}`,
      label,
      recipient,
      phone,
      address: formatDeliveryAddress(newAddress, locations),
      ...newAddress,
    };
    const nextAddresses = [savedEntry, ...savedAddresses.filter((address) => address.id !== savedEntry.id)];
    setIsSavingAddress(true);
    try {
      await persistSavedAddresses(nextAddresses);
      if (getSessionRevision() !== revision) return;
      setSavedAddresses(nextAddresses);
      setNewAddressLabel("");
      setNewAddressRecipient("");
      setNewAddressPhone("");
      setNewAddress(EMPTY_DELIVERY_ADDRESS);
      setIsAddingAddress(false);
      setAddressError("");
    } catch {
      if (getSessionRevision() === revision) setAddressError("Couldn't save this address. Please try again.");
    } finally {
      if (getSessionRevision() === revision) setIsSavingAddress(false);
    }
  }

  function openSignIn(message = "") {
    setAuthMessage(message);
    setIsAuthOpen(true);
  }

  async function handleSignOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
      showToast("You have been logged out.", "info");
    } catch {
      showToast("Could not sign out. Please try again.", "error");
    } finally {
      setIsSigningOut(false);
    }
  }

  function closeUtility() {
    if (selectedUtility === "Delivery addresses" && returnsToProfile) {
      setReturnsToProfile(false);
      setSelectedUtility("Account settings");
    } else {
      setSelectedUtility(null);
    }
  }

  if (!isHydrated) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <LoadingState label="Loading account..." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["left", "right"]} className="flex-1 bg-background">
      <ScreenHeader title="Account" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 24, width: "100%", maxWidth: 680, alignSelf: "center" }}>
        <View className="rounded-lg border border-border bg-card">
          <View className="flex-row items-center gap-3 p-4">
            <View className="h-12 w-12 items-center justify-center rounded-lg bg-secondary">
              <Ionicons accessible={false} name="person-outline" size={24} color={colors.icon} />
            </View>
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-lg font-bold text-foreground">
                {isCustomer ? session.user.displayName : "You're shopping as a guest"}
              </Text>
              {!isCustomer && <Text className="mt-1 text-sm text-muted-foreground">Sign in to view orders and sync your wishlist.</Text>}
            </View>
          </View>
          {isCustomer ? (
            <AccountRow icon="person-circle-outline" label="Account settings" onPress={() => void openProfileSettings()} />
          ) : (
            <Pressable accessibilityRole="button" onPress={() => openSignIn()} className="mx-4 mb-4 min-h-12 items-center justify-center rounded-lg bg-primary px-4 py-3" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
              <Text className="font-semibold text-primary-foreground">Sign in</Text>
            </Pressable>
          )}
        </View>

        <AccountGroup title="Shopping">
          <AccountRow first icon="receipt-outline" label="My orders" onPress={() => isCustomer ? router.push("/orders") : openSignIn("Sign in to view your order history.")} />
          <AccountRow icon="mail-unread-outline" label="Order updates" onPress={() => router.push("/notifications")} />
          <AccountRow icon="heart-outline" label="Wishlist" detail={isCustomer ? "Synced across devices" : "Saved on this device"} onPress={() => router.push("/wishlist")} />
          <AccountRow icon="location-outline" label="Delivery addresses" onPress={() => isCustomer ? void openSavedAddresses() : openSignIn("Sign in to view your saved delivery addresses.")} />
        </AccountGroup>

        <AccountGroup title="Preferences">
          <View className="min-h-12 flex-row items-center gap-3 px-4 py-3">
            <Ionicons accessible={false} name="moon-outline" size={21} color={colors.icon} />
            <Text className="flex-1 font-semibold text-foreground">Dark mode</Text>
            <View className="min-h-12 min-w-12 items-center justify-center">
              <Switch accessibilityLabel="Dark mode" accessibilityRole="switch" value={isDark} onValueChange={toggleMode} hitSlop={8} />
            </View>
          </View>
          <AccountRow icon="notifications-outline" label="Order notifications" detail="Manage push alerts on this device" onPress={() => router.push("/notification-settings")} />
        </AccountGroup>

        <AccountGroup title="Help">
          <AccountRow first icon="chatbubble-ellipses-outline" label="Battlefront support" onPress={(event) => openChat(event.nativeEvent.target)} />
          <AccountRow icon="storefront-outline" label="Store locator" onPress={() => router.push("/store-locator")} />
        </AccountGroup>

        {isCustomer && <View className="rounded-lg border border-border bg-card">
          <AccountRow first destructive icon="log-out-outline" label={isSigningOut ? "Signing out..." : "Sign out"} disabled={isSigningOut} onPress={() => void handleSignOut()} />
        </View>}
      </ScrollView>

      <MockSignInSheet
        visible={isAuthOpen}
        message={authMessage || undefined}
        onClose={() => {
          setIsAuthOpen(false);
        }}
      />


      <ThemedModal visible={selectedUtility !== null && isCustomer && previousCustomerId.current === customerId} animationType={reducedMotion ? "none" : "slide"} presentationStyle="fullScreen" onRequestClose={closeUtility}>
        <SafeAreaView edges={["left", "right", "bottom"]} className="flex-1 bg-background" accessibilityViewIsModal>
          <ScreenHeader title={selectedUtility ?? ""} onBack={closeUtility} />
          <KeyboardViewport>
            <FormScrollView key={selectedUtility} contentContainerStyle={{ width: "100%", maxWidth: 680, alignSelf: "center", padding: 16, paddingBottom: 32 }}>
            {selectedUtility === "Delivery addresses" ? (
              <View className="gap-3">
                <Text className="text-muted-foreground text-xs">Your default address syncs with Battlefront and pre-fills delivery checkout. Additional addresses stay on this device.</Text>
                {session.mode === "customer" && session.user.default_delivery_address && <View className="rounded-lg border border-border bg-card p-3">
                  <Text className="text-foreground text-sm font-semibold">Default delivery address</Text>
                  <Text className="text-muted-foreground text-xs leading-5 mt-1">{session.user.default_delivery_address}</Text>
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: isSavingAddress || isAddressesLoading }} disabled={isSavingAddress || isAddressesLoading} onPress={() => void useDefaultAddress(null)} className="mt-3 min-h-12 justify-center py-2"><Text className="text-primary-text text-xs font-semibold">{isSavingAddress ? "Updating..." : "Clear default address"}</Text></Pressable>
                </View>}
                {isAddressesLoading ? (
                  <LoadingState label="Loading delivery addresses..." />
                ) : addressLoadFailed ? (
                  <ScreenNotice icon="cloud-offline-outline" title="Could not load addresses" message={addressError} actionLabel="Try again" onAction={() => void openSavedAddresses(returnsToProfile)} />
                ) : savedAddresses.length > 0 ? (
                  savedAddresses.map((address) => (
                    <View key={address.id} className="flex-row items-center rounded-lg border border-border bg-card p-3">
                      <View className="flex-1">
                        <Text className="text-foreground text-sm font-semibold">{address.label} · {address.recipient}</Text>
                        <Text className="text-muted-foreground text-xs leading-5 mt-1">{address.address}</Text>
                        <Text className="text-muted-foreground text-xs mt-1">{address.phone}</Text>
                        <Pressable accessibilityRole="button" disabled={isSavingAddress || isAddressesLoading || !locations.some((item) => item.code === address.delivery_destination) || !address.delivery_barangay_code || !address.delivery_address_details || (session.mode === "customer" && session.user.default_delivery_address === address.address)} onPress={() => void useDefaultAddress(address)} className="mt-2 min-h-12 justify-center py-2">
                          <Text className="text-primary-text text-xs font-semibold">{session.mode === "customer" && session.user.default_delivery_address === address.address ? "Default address" : !locations.some((item) => item.code === address.delivery_destination) ? "Recreate to use as default" : isSavingAddress ? "Updating..." : "Use as default"}</Text>
                        </Pressable>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${address.label} address from this device`}
                        disabled={isSavingAddress}
                        onPress={() => void removeSavedAddress(address.id)}
                        className="h-12 w-12 items-center justify-center"
                      >
                        <Ionicons name="trash-outline" size={17} color={colors.muted} />
                      </Pressable>
                    </View>
                  ))
                ) : (
                  <Text className="text-muted-foreground text-xs">No additional addresses saved on this device. Add one below.</Text>
                )}
                {!isAddressesLoading && !addressLoadFailed && isAddingAddress && (
                  <View className="rounded-lg border border-border bg-secondary p-3">
                    <Text className="text-foreground text-sm font-semibold">New address</Text>
                    <Text className="mt-3 font-semibold text-foreground">Address label</Text>
                    <TextInput
                      accessibilityLabel="Address label"
                      value={newAddressLabel}
                      onChangeText={setNewAddressLabel}
                      placeholder="Label (Home, Work)"
                      placeholderTextColor={colors.muted}
                      className="mt-3 min-h-12 rounded-lg border border-control-border bg-background px-3 text-foreground text-sm"
                    />
                    <Text className="mt-3 font-semibold text-foreground">Address recipient</Text>
                    <TextInput
                      accessibilityLabel="Address recipient"
                      value={newAddressRecipient}
                      onChangeText={setNewAddressRecipient}
                      placeholder="Recipient name"
                      placeholderTextColor={colors.muted}
                      className="mt-2 min-h-12 rounded-lg border border-control-border bg-background px-3 text-foreground text-sm"
                    />
                    <Text className="mt-3 font-semibold text-foreground">Address phone number</Text>
                    <TextInput
                      accessibilityLabel="Address phone number"
                      value={newAddressPhone}
                      onChangeText={setNewAddressPhone}
                      placeholder="Phone number"
                      placeholderTextColor={colors.muted}
                      keyboardType="phone-pad"
                      className="mt-2 min-h-12 rounded-lg border border-control-border bg-background px-3 text-foreground text-sm"
                    />
                    <DeliveryAddressFields value={newAddress} locations={locations} onLocation={(city) => setLocations((rows) => [...rows.filter((row) => row.code !== city.code), city])} onChange={setNewAddress} disabled={isSavingAddress} />
                    <View className="mt-3 flex-row gap-2">
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setIsAddingAddress(false);
                          setAddressError("");
                        }}
                        className="min-h-12 flex-1 px-2 py-2 items-center justify-center rounded-lg border border-border"
                      >
                        <Text className="text-foreground text-xs font-semibold">Cancel</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isSavingAddress}
                        onPress={() => void addSavedAddress()}
                        className="min-h-12 flex-1 px-2 py-2 items-center justify-center rounded-lg bg-primary"
                        style={{ opacity: isSavingAddress ? 0.6 : 1 }}
                      >
                        <Text className="text-primary-foreground text-xs font-bold">{isSavingAddress ? "Saving..." : "Save address"}</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
                {addressError && !addressLoadFailed ? <Text accessibilityRole="alert" className="text-sm text-danger">{addressError}</Text> : null}
                {!isAddressesLoading && !addressLoadFailed && !isAddingAddress && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setAddressError("");
                      setIsAddingAddress(true);
                    }}
                    className="min-h-12 flex-row px-3 py-2 items-center justify-center gap-2 rounded-lg bg-primary"
                  >
                    <Ionicons accessible={false} name="add" size={18} color={colors.primaryForeground} />
                    <Text className="text-primary-foreground text-sm font-bold">Add address</Text>
                  </Pressable>
                )}
              </View>
            ) : selectedUtility === "Account settings" && isCustomer ? (
              <View className="rounded-lg border border-border bg-card p-4">
                {isProfileLoading ? <ActivityIndicator accessibilityLabel="Loading profile" /> : <>
                  <Text className="text-foreground text-sm font-semibold">Name</Text>
                  <TextInput accessibilityLabel="Profile name" value={profileName} onChangeText={setProfileName} editable={!isSavingProfile} autoComplete="name" returnKeyType="done" maxLength={255} className="mt-2 min-h-12 rounded-lg border border-control-border bg-secondary px-3 text-foreground text-sm" />
                  <Text className="text-foreground text-sm font-semibold mt-4">Email address</Text>
                  <Text selectable className="mt-2 text-foreground">{profileEmail}</Text>
                  <Text className="mt-1 text-muted-foreground text-xs">Your account email cannot be changed.</Text>
                  <Text className="mt-4 text-foreground text-sm font-semibold">Default contact number</Text>
                  <TextInput accessibilityLabel="Default contact number" value={profilePhone} onChangeText={setProfilePhone} editable={!isSavingProfile} keyboardType="phone-pad" autoComplete="tel" returnKeyType="done" maxLength={30} className="mt-2 min-h-12 rounded-lg border border-control-border px-3 text-foreground" />
                  <Text className="text-foreground text-sm font-semibold mt-4">Default delivery address</Text>
                  <Text className="mt-2 text-foreground text-sm">{session.user.default_delivery_address || "No default address selected."}</Text>
                  <Pressable accessibilityRole="button" onPress={() => void openSavedAddresses(true)} className="mt-2 min-h-12 rounded-lg border border-border bg-secondary px-3 py-3"><Text className="text-primary-text text-sm font-semibold">Manage delivery addresses</Text></Pressable>
                  <View className="mt-5 rounded-lg border border-border bg-background p-3">
                    <Text className="text-foreground text-sm font-semibold">Recommendation privacy</Text>
                    <Text className="text-muted-foreground text-xs leading-5 mt-1">Choose which activity Battlefront may use to personalize product suggestions. Turning off a source deletes its saved recommendation history.</Text>
                    <View className="mt-3 flex-row items-center justify-between gap-3">
                      <View className="flex-1"><Text className="text-foreground text-sm">Personalized recommendations</Text><Text className="text-muted-foreground text-xs mt-1">Use your available shopping activity for suggestions.</Text></View>
                      <Switch hitSlop={8} accessibilityRole="switch" accessibilityLabel="Personalized recommendations" value={personalizedRecommendationsEnabled} onValueChange={setPersonalizedRecommendationsEnabled} disabled={isSavingProfile} />
                    </View>
                    <View className="mt-3 flex-row items-center justify-between gap-3">
                      <View className="flex-1"><Text className="text-foreground text-sm">Use catalog searches</Text><Text className="text-muted-foreground text-xs mt-1">Search activity can inform suggestions.</Text></View>
                      <Switch hitSlop={8} accessibilityRole="switch" accessibilityLabel="Use catalog searches for recommendations" value={searchRecommendationsEnabled} onValueChange={setSearchRecommendationsEnabled} disabled={isSavingProfile} />
                    </View>
                    <View className="mt-3 flex-row items-center justify-between gap-3">
                      <View className="flex-1"><Text className="text-foreground text-sm">Use product views</Text><Text className="text-muted-foreground text-xs mt-1">Viewed products can inform suggestions.</Text></View>
                      <Switch hitSlop={8} accessibilityRole="switch" accessibilityLabel="Use product views for recommendations" value={productViewRecommendationsEnabled} onValueChange={setProductViewRecommendationsEnabled} disabled={isSavingProfile} />
                    </View>
                  </View>
                  {profileError && isProfileLoaded && <Text accessibilityRole="alert" className="mt-3 text-sm text-danger">{profileError}</Text>}
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: isSavingProfile || !isProfileLoaded }} disabled={isSavingProfile || !isProfileLoaded} onPress={() => void submitProfile()} className="mt-4 min-h-12 justify-center rounded-lg bg-primary items-center py-3"><Text className="text-primary-foreground text-sm font-semibold">{isSavingProfile ? "Saving..." : "Save changes"}</Text></Pressable>
                  <PasswordForm key={customerId} />
                </>}
                {profileError && !isProfileLoaded ? <Text accessibilityRole="alert" className="text-danger text-xs mt-3">{profileError}</Text> : null}
                {!isProfileLoading && !isProfileLoaded && <Pressable accessibilityRole="button" onPress={() => void openProfileSettings()} className="mt-3 min-h-12 justify-center py-2"><Text className="text-primary-text text-sm">Retry loading profile</Text></Pressable>}
              </View>
            ) : null}
            </FormScrollView>
          </KeyboardViewport>
        </SafeAreaView>
      </ThemedModal>
    </SafeAreaView>
  );
}
