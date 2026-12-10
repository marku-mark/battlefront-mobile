import { getChatPanelLayout } from "@/lib/keyboardLayout";
import { keyboardDismissMode, useKeyboardViewport } from "@/components/layout/KeyboardViewport";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useChat } from "@/hooks/useChat";
import { chatMessagesForDisplay, type ChatMessage } from "@/lib/chatState";
import { useRouter } from "expo-router";

import { ThemedModal, useTheme } from "@/theme/ThemeProvider";
import { chatQuestions } from "@/lib/chatQuestions";
import { chatSectionActions, resolveChatAction, type ChatAction } from "@/lib/chatActions";
import { activeChatChoiceToken } from "@/lib/chatApi";
import { ReplyStatus, replyingLabel } from "@/components/support/ReplyStatus";

export function Chatbot() {
  const { colors, reducedMotion } = useTheme();
  const { messages, pending: isReplying, replyStartedAt, error, retryAt, visible, close, draft, setDraft, send, sendChoice, sendQuickQuestion, reset, quickMenu, selectQuickMenu } = useChat();
  const visibleMessages = useMemo(() => chatMessagesForDisplay(messages, error), [messages, error]);
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const nearBottom = useRef(true);
  const scrollOffset = useRef(0);
  const navigating = useRef(false);
  const pendingDestination = useRef<ReturnType<typeof resolveChatAction>>(null);
  const openPendingDestination = useCallback(() => {
    const destination = pendingDestination.current;
    if (destination === null) return;
    pendingDestination.current = null;

    switch (destination.kind) {
      case "product":
        router.push({ pathname: "/product/[id]", params: { id: destination.id } });
        break;
      case "catalog":
        router.push({ pathname: "/(tabs)/categories", params: destination.query ? { query: destination.query } : {} });
        break;
      case "branches":
        router.push("/store-locator");
        break;
      case "orders":
        router.push("/orders");
        break;
      case "builder":
        router.push("/(tabs)/builder");
        break;
      case "login":
        router.push("/(tabs)/account");
        break;
    }
  }, [router]);
  useEffect(() => {
    if (visible) {
      navigating.current = false;
    } else if (Platform.OS !== "ios") {
      openPendingDestination();
    }
  }, [visible, openPendingDestination]);
  const viewport = useKeyboardViewport(visible);
  const { compactHeight, ...panelStyle } = getChatPanelLayout({
    width, windowHeight: height, viewportHeight: viewport.height, overlap: viewport.overlap, keyboardOpen: viewport.keyboardOpen, ...insets,
  });
  const [showQuickQuestions, setShowQuickQuestions] = useState(false);
  const [newMessage, setNewMessage] = useState(false);
  const newestMessageId = visibleMessages.at(-1)?.id;
  const lastMessageId = useRef(newestMessageId);
  useEffect(() => {
    if (newestMessageId && lastMessageId.current !== newestMessageId && !nearBottom.current) setNewMessage(true);
    lastMessageId.current = newestMessageId;
  }, [newestMessageId]);
  const [clock, setClock] = useState(Date.now());
  const cooldown = Math.max(0, Math.ceil((retryAt - clock) / 1000));
  useEffect(() => { if (messages.length === 1) { nearBottom.current = true; setNewMessage(false); setShowQuickQuestions(false); } }, [messages.length]);
  useEffect(() => { if (retryAt <= Date.now()) return; setClock(Date.now()); const timer = setInterval(() => { setClock(Date.now()); if (Date.now() >= retryAt) clearInterval(timer); }, 1000); return () => clearInterval(timer); }, [retryAt]);
  const announcedWaiting = useRef<number | null>(null);
  useEffect(() => {
    if (replyStartedAt === null) {
      announcedWaiting.current = null;
      return;
    }
    if (!visible || announcedWaiting.current === replyStartedAt) return;

    const timer = setTimeout(() => {
      announcedWaiting.current = replyStartedAt;
      announceChatStatus(replyingLabel);
    }, Math.max(0, 450 - (Date.now() - replyStartedAt)));
    return () => clearTimeout(timer);
  }, [visible, replyStartedAt]);

  const observedAnnouncement = useRef(newestMessageId);
  useEffect(() => {
    const latest = visibleMessages.at(-1);
    const isNewMessage = latest?.id !== observedAnnouncement.current;
    observedAnnouncement.current = latest?.id;
    if (visible && !isReplying && isNewMessage && latest?.role === "assistant" && latest.id !== "welcome") {
      announceChatStatus(latest.text);
    }
  }, [visible, isReplying, visibleMessages]);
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
  function onClose() { Keyboard.dismiss(); close(); }
  async function runQuickQuestion(question: string) {
    if (isReplying || cooldown) return;
    if (await sendQuickQuestion(question)) setShowQuickQuestions(false);
  }
  function openAction(action: NonNullable<ChatMessage["presentation"]>["actions"][number]) {
    const destination = resolveChatAction(action);
    if (!destination || navigating.current) return;
    navigating.current = true;
    pendingDestination.current = destination;
    Keyboard.dismiss();
    close(false);
  }
  function productAction(action: ChatAction, index: number) {
    return <Pressable key={index} accessibilityRole="link" accessibilityLabel={"Open " + action.label} onPress={() => openAction(action)} className="min-h-12 justify-center">
      <Text className="text-primary-text text-sm underline">{action.view_label ?? "View Product"}</Text>
    </Pressable>;
  }
  return (
    <ThemedModal
      visible={visible}
      animationType={reducedMotion ? "none" : "slide"}
      transparent
      onRequestClose={onClose}
      onDismiss={openPendingDestination}
      onShow={() => {
        if (nearBottom.current) listRef.current?.scrollToEnd({ animated: false });
        else listRef.current?.scrollToOffset({ animated: false, offset: scrollOffset.current });
      }}
    >
      <View
        className="flex-1 bg-black/45 justify-end items-center"
      >
        <View ref={viewport.ref} collapsable={false} style={{ flex: 1, width: "100%", alignItems: "center", justifyContent: "flex-end" }} onLayout={viewport.measure}>
        <Pressable accessible={false} importantForAccessibility="no" className="absolute inset-0" onPress={onClose} />
        <View style={{ ...panelStyle, borderRadius: 12 }} accessibilityViewIsModal className="bg-background border border-border overflow-hidden">
          <View className={`flex-row items-center justify-between px-3 border-b border-border ${compactHeight ? "" : "py-2"}`}>
            <View className="flex-row items-center gap-2 flex-1">
              <View className="w-8 h-8 rounded-lg bg-primary items-center justify-center">
                <Ionicons name="chatbubble-ellipses" size={17} color={colors.primaryForeground} />
              </View>
              <View className="flex-1">
                <Text accessibilityRole="header" className="text-foreground text-base font-semibold">Support</Text>
                {!compactHeight && <Text className="text-muted-foreground text-xs">Shopping and order help</Text>}
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear conversation"
              onPress={() => Alert.alert("New conversation?", "Clear this conversation?", [{ text: "Cancel", style: "cancel" }, { text: "Clear", style: "destructive", onPress: clearConversation }])}

              className="w-12 h-12 items-center justify-center"
            >
              <Ionicons name="refresh-outline" size={20} color={colors.icon} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close chat"
              onPress={onClose}

              className="w-12 h-12 items-center justify-center"
            >
              <Ionicons name="close" size={23} color={colors.foreground} />
            </Pressable>
          </View>

          <FlatList
            ref={listRef}
            data={visibleMessages}
            onScroll={({ nativeEvent: e }) => { scrollOffset.current = e.contentOffset.y; nearBottom.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 80; if (nearBottom.current) setNewMessage(false); }}
            onContentSizeChange={() => { if (nearBottom.current) listRef.current?.scrollToEnd({ animated: !reducedMotion && !viewport.keyboardOpen }); }}
            onLayout={() => { if (nearBottom.current) listRef.current?.scrollToEnd({ animated: false }); }}
            keyExtractor={(item) => item.id}
            className="flex-1"
            // Match the web widget's 16px message inset and 12px message rhythm.
            contentContainerStyle={{ padding: 16, gap: 12 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={keyboardDismissMode}
            renderItem={({ item }) => (
              <View
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${
                  item.role === "user"
                    ? "self-end bg-primary"
                    : "self-start bg-card border border-border"
                }`}
              >
                {(item.presentation ? [...(item.presentation.sections ?? []), item.presentation] : [undefined]).map((section, sectionIndex) => {
                  const text = section?.intro || (item.presentation?.sections?.length || section?.products.length ? "" : item.text);
                  const actions = section ? chatSectionActions(section, text) : undefined;
                  return <View key={sectionIndex}>
                    {section?.heading ? <Text className="mt-2 text-sm font-semibold text-foreground">{section.heading}</Text> : null}
                    {(actions?.paragraphs ?? [{ content: text, actions: [] }]).map((paragraph, index) => (
                      <View key={index}>
                        {paragraph.content ? <Text className={`text-sm leading-5 ${item.role === "user" ? "text-primary-foreground" : "text-foreground"}`}>{paragraph.content}</Text> : null}
                        {paragraph.actions.map(productAction)}
                      </View>
                    ))}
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
                    {actions?.remaining.map((action, index) => action.kind === "product" ? productAction(action, index) : (
                        <Pressable
                          key={"action-" + index}
                          disabled={isReplying}
                          onPress={() => openAction(action)}
                          className="min-h-12 mt-2 px-3 justify-center rounded-lg border border-primary"
                        >
                          <Text className="text-primary-text text-sm">{action.label}</Text>
                        </Pressable>
                      ))}
                  </View>;
                })}
                {item.status === "failed" && <Pressable accessibilityRole="button" accessibilityLabel="Retry failed message" disabled={isReplying || cooldown > 0} onPress={() => void send(item.text, item.id)} className="min-h-12 justify-center"><Text className="text-primary-foreground text-sm underline">{cooldown ? `Retry in ${cooldown}s` : "Message not sent. Tap to retry."}</Text></Pressable>}
              </View>
            )}
            ListFooterComponent={
              <View>
                {error && visibleMessages === messages && <Text accessibilityLiveRegion="polite" className="px-4 py-2 text-danger text-sm">{error}</Text>}
                {(messages.length === 1 || showQuickQuestions) && <View className="py-2 border-t border-border">
                  {quickMenu !== "main" && <Pressable accessibilityRole="button" onPress={() => selectQuickMenu("main")} className="min-h-12 justify-center px-4 py-2"><Text className="text-primary-text text-sm">Back to topics</Text></Pressable>}
                  <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
                    {chatQuestions[quickMenu].map((question) => <Pressable key={question.label} accessibilityRole="button" disabled={isReplying || cooldown > 0} onPress={() => question.menu ? selectQuickMenu(question.menu) : question.question && runQuickQuestion(question.question)} className="min-h-12 px-3 justify-center rounded-full border border-border bg-secondary"><Text className="text-foreground text-xs">{question.label}</Text></Pressable>)}
                  </ScrollView>
                </View>}
                {messages.length > 1 && (
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: showQuickQuestions }} onPress={() => { selectQuickMenu("main"); setShowQuickQuestions(!showQuickQuestions); }} className="min-h-12 px-4 justify-center">
                    <Text className="text-primary-text text-sm">Quick questions</Text>
                  </Pressable>
                )}
              </View>
            }
          />

          {newMessage && !compactHeight && <Pressable accessibilityRole="button" onPress={scrollToBottom} className="min-h-12 items-center justify-center"><Text className="text-primary-text">Jump to latest</Text></Pressable>}
          <View className="border-t border-border bg-card">
            {visible && replyStartedAt !== null && (
              <ReplyStatus key={replyStartedAt} startedAt={replyStartedAt} compact={compactHeight} />
            )}
            <View className={`flex-row items-end gap-2 px-4 ${compactHeight ? "py-1" : "py-3"}`}>
              <TextInput
                accessibilityLabel="Message to support"
                value={draft}
                onChangeText={setDraft}
                placeholder="Ask about a product or order"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={1000}
                className="flex-1 min-h-12 bg-secondary border border-control-border rounded-lg px-3 py-2.5 text-foreground text-sm"
                style={{ maxHeight: compactHeight ? 56 : 96 }}
                textAlignVertical="top"
                submitBehavior="newline"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                accessibilityState={{ disabled: !draft.trim() || isReplying || cooldown > 0, busy: isReplying }}
                disabled={!draft.trim() || isReplying || cooldown > 0}
                onPress={handleSend}
                className="w-12 h-12 rounded-lg bg-primary items-center justify-center"
                style={({ pressed }) => ({ opacity: !draft.trim() || isReplying || cooldown > 0 ? 0.45 : pressed ? 0.8 : 1 })}
              >
                <Ionicons name="send" size={17} color={colors.primaryForeground} />
              </Pressable>
            </View>
          </View>
        </View>
        </View>
      </View>
    </ThemedModal>
  );
}

function announceChatStatus(status: string) {
  if (Platform.OS === "ios") {
    AccessibilityInfo.announceForAccessibilityWithOptions(status, { queue: true });
  } else {
    AccessibilityInfo.announceForAccessibility(status);
  }
}
