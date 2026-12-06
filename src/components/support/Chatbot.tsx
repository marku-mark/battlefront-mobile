import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { useChat } from "@/hooks/useChat";
import { chatMessagesForDisplay, type ChatMessage } from "@/lib/chatState";
import { useRouter } from "expo-router";

import { useTheme } from "@/theme/ThemeProvider";
import { chatQuestions } from "@/lib/chatQuestions";
import { clearChatbotContext } from "@/lib/api";
import { resolveChatAction } from "@/lib/chatActions";
import { activeChatChoiceToken } from "@/lib/chatApi";

export function Chatbot() {
  const { colors, reducedMotion } = useTheme();
  const { messages, pending: isReplying, error, retryAt, visible, close, draft, setDraft, send, sendChoice, reset, quickMenu, selectQuickMenu } = useChat();
  const visibleMessages = useMemo(() => chatMessagesForDisplay(messages, error), [messages, error]);
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const nearBottom = useRef(true);
  const [availableHeight, setAvailableHeight] = useState(height);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillChangeFrame" : "keyboardDidShow", (event) => setKeyboardTop(event.endCoordinates.height > 0 ? event.endCoordinates.screenY : null));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardTop(null));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const keyboardOverlap = keyboardTop === null ? 0 : Math.max(0, availableHeight - keyboardTop);
  const panelSpace = Math.max(0, availableHeight - keyboardOverlap - insets.top - 24);
  const [newMessage, setNewMessage] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const cooldown = Math.max(0, Math.ceil((retryAt - clock) / 1000));
  useEffect(() => { if (messages.length === 1) { nearBottom.current = true; setNewMessage(false); } }, [messages.length]);
  useEffect(() => { if (retryAt <= Date.now()) return; setClock(Date.now()); const timer = setInterval(() => { setClock(Date.now()); if (Date.now() >= retryAt) clearInterval(timer); }, 1000); return () => clearInterval(timer); }, [retryAt]);
  useEffect(() => { if (visible && !isReplying && visibleMessages.length > 1) AccessibilityInfo.announceForAccessibility(visibleMessages[visibleMessages.length - 1].text); }, [visibleMessages, visible, isReplying]);
  useEffect(() => {
    if (!visible) return;
    const now = Date.now();
    const expiries = messages.flatMap(({ presentation }) => presentation
      ? [presentation, ...(presentation.sections ?? [])]
        .filter((section) => activeChatChoiceToken(section, now))
        .map((section) => section.choice_expires_at! * 1000)
      : []);
    if (!expiries.length) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(...expiries) - now);
    return () => clearTimeout(timer);
  }, [messages, visible, clock]);
  function scrollToBottom() { nearBottom.current = true; setNewMessage(false); listRef.current?.scrollToEnd({ animated: !reducedMotion }); }
  function handleSend() { if (draft.trim() && !isReplying && !cooldown) { const text = draft; setDraft(""); nearBottom.current = true; void send(text); } }
  function clearConversation() { reset(); nearBottom.current = true; setNewMessage(false); }
  function onClose() { close(); }
  function navigate(path: "/orders" | "/store-locator") { close(false); router.push(path); }
  function runQuickQuestion(question: string) { if (isReplying || cooldown) return; clearChatbotContext(); void send(question); }
  function openAction(action: NonNullable<ChatMessage["presentation"]>["actions"][number]) {
    const destination = resolveChatAction(action);
    if (!destination) return;
    close(false);
    if (destination.kind === "product") router.push({ pathname: "/product/[id]", params: { id: destination.id } });
    else if (destination.kind === "catalog") router.push({ pathname: "/(tabs)/categories", params: destination.query ? { query: destination.query } : {} });
    else if (destination.kind === "branches") router.push("/store-locator");
    else if (destination.kind === "orders") router.push("/orders");
    else if (destination.kind === "builder") router.push("/(tabs)/builder");
    else if (destination.kind === "login") router.push("/(tabs)/account");
  }
  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? "none" : "slide"}
      transparent
      onRequestClose={onClose}
      onShow={() => { if (nearBottom.current) listRef.current?.scrollToEnd({ animated: false }); }}
    >
      <View
        className="flex-1 bg-black/45 justify-end items-center"
      >
        <View style={{ flex: 1, width: "100%", alignItems: "center", justifyContent: "flex-end" }} onLayout={({ nativeEvent }) => setAvailableHeight(nativeEvent.layout.height)}>
        <Pressable className="absolute inset-0" onPress={onClose} />
        <SafeAreaView edges={[]} style={{ width: Math.max(0, Math.min(520, width - 32 - insets.left - insets.right)), height: Math.min(height * 0.75, 640, panelSpace), marginBottom: keyboardOverlap + 8, paddingBottom: keyboardTop === null ? Math.max(insets.bottom, 8) : 8, borderRadius: 12 }} accessibilityViewIsModal className="bg-background border border-border overflow-hidden">
          <View className="flex-row items-center justify-between px-3 py-2 border-b border-border">
            <View className="flex-row items-center gap-2 flex-1">
              <View className="w-8 h-8 rounded-lg bg-primary items-center justify-center">
                <Ionicons name="chatbubble-ellipses" size={17} color={colors.primaryForeground} />
              </View>
              <View className="flex-1">
                <Text className="text-foreground text-base font-semibold">Support</Text>
                <Text className="text-muted-foreground text-xs">Shopping and order help</Text>
              </View>
            </View>
            <Pressable
              accessibilityLabel="Clear conversation"
              onPress={() => Alert.alert("New conversation?", "Clear this conversation?", [{ text: "Cancel", style: "cancel" }, { text: "Clear", style: "destructive", onPress: clearConversation }])}
              hitSlop={10}
              className="w-12 h-12 items-center justify-center"
            >
              <Ionicons name="refresh-outline" size={20} color={colors.icon} />
            </Pressable>
            <Pressable
              accessibilityLabel="Close chat"
              onPress={onClose}
              hitSlop={10}
              className="w-12 h-12 items-center justify-center"
            >
              <Ionicons name="close" size={23} color={colors.foreground} />
            </Pressable>
          </View>

          <FlatList
            ref={listRef}
            data={visibleMessages}
            onScroll={({ nativeEvent: e }) => { nearBottom.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 80; if (nearBottom.current) setNewMessage(false); }}
            onContentSizeChange={() => { if (nearBottom.current) listRef.current?.scrollToEnd({ animated: !reducedMotion }); else setNewMessage(true); }}
            onLayout={() => { if (nearBottom.current) listRef.current?.scrollToEnd({ animated: false }); }}
            keyExtractor={(item) => item.id}
            className="flex-1"
            // Match the web widget's 16px message inset and 12px message rhythm.
            contentContainerStyle={{ padding: 16, gap: 12 }}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <View
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${
                  item.role === "user"
                    ? "self-end bg-primary"
                    : "self-start bg-card border border-border"
                }`}
              >
                {(item.presentation ? [...(item.presentation.sections ?? []), item.presentation] : [undefined]).map((section, sectionIndex) => (
                  <View key={sectionIndex}>
                    {section?.heading ? <Text className="mt-2 text-sm font-semibold text-foreground">{section.heading}</Text> : null}
                    {(section?.intro ?? item.text) ? (
                      <Text className={`text-sm leading-5 ${item.role === "user" ? "text-primary-foreground" : "text-foreground"}`}>
                        {section?.intro ?? item.text}
                      </Text>
                    ) : null}
                    {section?.facts.map((fact, index) => (
                      <View key={index} className="mt-2">
                        <Text className="text-muted-foreground text-xs">{fact.label}</Text>
                        <Text className="text-foreground text-sm font-semibold">{fact.value}</Text>
                      </View>
                    ))}
                    {section?.products.map((product) => (
                      <View key={product.id} className="mt-2 p-3 rounded-lg bg-secondary border border-border">
                        <Text className="text-foreground text-sm font-semibold">
                          {product.labels?.name ?? "Product name"}: {product.name}
                        </Text>
                        <Text className="text-foreground text-sm mt-1">
                          {product.labels?.price ?? "Price"}: {product.price === null
                            ? product.unavailable_price ?? "Price unavailable"
                            : "PHP " + product.price.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Text>
                        <Text className="text-foreground text-sm mt-1">
                          {product.labels?.stock ?? "Availability"}: {product.stock}
                        </Text>
                        {product.link_available === false ? (
                          <Text className="text-muted-foreground text-sm mt-1">{product.labels?.view ?? "Product page unavailable"}</Text>
                        ) : (
                          <Pressable
                            accessibilityRole="link"
                            accessibilityLabel={"Open " + product.name}
                            onPress={() => openAction({ kind: "product", id: product.id, label: product.name })}
                            className="mt-1 min-h-10 justify-center"
                          >
                            <Text className="text-primary-text text-sm underline">{product.labels?.view ?? "View Product"}</Text>
                          </Pressable>
                        )}
                        {product.notice ? <Text className="text-muted-foreground text-xs mt-1">{product.notice}</Text> : null}
                      </View>
                    ))}
                    {section?.follow_up ? <Text className="text-muted-foreground text-sm mt-2">{section.follow_up}</Text> : null}
                    {section?.choices.map((choice, index) => (
                      <Pressable
                        key={"choice-" + index}
                        disabled={isReplying || cooldown > 0 || !activeChatChoiceToken(section)}
                        onPress={() => {
                          const token = activeChatChoiceToken(section);
                          if (token && !isReplying && !cooldown) void sendChoice(choice.question, token);
                        }}
                        className="min-h-12 mt-2 px-3 justify-center rounded-lg border border-border"
                      >
                        <Text className="text-primary-text text-sm">{choice.label}</Text>
                      </Pressable>
                    ))}
                    {section?.query ? (
                      <Pressable
                        accessibilityRole="link"
                        disabled={isReplying}
                        onPress={() => openAction({ kind: "catalog", query: section.query, label: section.browse_label ?? "Browse matching products" })}
                        className="min-h-12 mt-2 px-3 justify-center rounded-lg border border-primary"
                      >
                        <Text className="text-primary-text text-sm">{section.browse_label || "Browse matching products"}</Text>
                      </Pressable>
                    ) : null}
                    {section?.actions
                      .filter((action) => !(action.kind === "product" && section.products.some((product) => product.id === action.id))
                        && !(action.kind === "catalog" && section.query && action.query === section.query))
                      .map((action, index) => (
                        <Pressable
                          key={"action-" + index}
                          disabled={isReplying}
                          onPress={() => openAction(action)}
                          className="min-h-12 mt-2 px-3 justify-center rounded-lg border border-primary"
                        >
                          <Text className="text-primary-text text-sm">{action.label}</Text>
                        </Pressable>
                      ))}
                  </View>
                ))}
                {item.status === "sending" && <Text className="text-primary-foreground/80 text-xs mt-1">Sending…</Text>}
                {item.status === "failed" && <Pressable accessibilityRole="button" accessibilityLabel="Retry failed message" disabled={isReplying || cooldown > 0} onPress={() => void send(item.text, item.id)} className="min-h-12 justify-center"><Text className="text-primary-foreground text-sm underline">{cooldown ? `Retry in ${cooldown}s` : "Message not sent. Tap to retry."}</Text></Pressable>}
              </View>
            )}
            ListFooterComponent={isReplying ? (
              <View className="self-start max-w-[82%] rounded-2xl border border-border bg-secondary px-3.5 py-2.5">
                <Text className="text-muted-foreground text-xs">Support is replying…</Text>
              </View>
            ) : null}
          />

          {newMessage && <Pressable accessibilityRole="button" onPress={scrollToBottom} className="min-h-12 items-center justify-center"><Text className="text-primary-text">Jump to latest ↓</Text></Pressable>}
          {error && visibleMessages === messages && <Text accessibilityLiveRegion="polite" className="px-4 py-2 text-danger text-sm">{error}</Text>}
          {messages.length === 1 && <View className="py-2 border-t border-border">
            {quickMenu !== "main" && <Pressable accessibilityRole="button" onPress={() => selectQuickMenu("main")} className="px-4 py-2"><Text className="text-primary-text text-sm">‹ All support topics</Text></Pressable>}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
              {chatQuestions[quickMenu].map((question) => <Pressable key={question.label} accessibilityRole="button" disabled={isReplying || cooldown > 0} onPress={() => question.menu ? selectQuickMenu(question.menu) : question.question && runQuickQuestion(question.question)} className="min-h-10 px-3 justify-center rounded-full border border-border bg-secondary"><Text className="text-foreground text-xs">{question.label}</Text></Pressable>)}
            </ScrollView>
          </View>}
          {messages.length === 1 && <View className="flex-row px-4 border-t border-border">
            <Pressable accessibilityRole="button" onPress={() => navigate("/orders")} className="min-h-12 flex-1 justify-center"><Text className="text-primary-text text-sm">View orders</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => navigate("/store-locator")} className="min-h-12 flex-1 justify-center"><Text className="text-primary-text text-sm">Contact a store</Text></Pressable>
          </View>}
          <View className="flex-row items-end gap-2 px-4 py-3 border-t border-border">
              <TextInput
              accessibilityLabel="Message to support"
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask about a product or order"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={1000}
              className="flex-1 min-h-12 bg-secondary border border-border rounded-lg px-3 py-2.5 text-foreground text-sm"
              style={{ maxHeight: height < 500 ? 56 : 96 }}
              onSubmitEditing={handleSend}
            />
            <Pressable
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !draft.trim() || isReplying || cooldown > 0 }}
              disabled={!draft.trim() || isReplying || cooldown > 0}
              onPress={handleSend}
              className="w-12 h-12 rounded-lg bg-primary items-center justify-center"
              style={({ pressed }) => ({ opacity: !draft.trim() || isReplying || cooldown > 0 ? 0.45 : pressed ? 0.8 : 1 })}
            >
              <Ionicons name="send" size={17} color={colors.primaryForeground} />
            </Pressable>
          </View>
        </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}
