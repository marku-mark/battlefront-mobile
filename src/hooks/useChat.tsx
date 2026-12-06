import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { clearChatbotContext, getChatbotContext, getChatbotReply, onSessionChange, restoreChatbotContext } from "@/lib/api";
import { createChatState, type ChatMessage } from "@/lib/chatState";
import { readChatTranscript, writeChatTranscript } from "@/lib/chatPersistence";
import { useSession } from "@/hooks/useSession";

const transcriptKey = (identity: string) => "battlefront_chat_transcript_v1:" + identity;
const guestIdentityKey = "battlefront_chat_guest_identity_v1";
const transcriptLifetime = 15 * 60 * 1000;

function useChatValue() {
  const [store] = useState(() => createChatState(getChatbotReply, clearChatbotContext));
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const { session } = useSession();
  const sessionIdentity = session.mode === "customer" ? "customer:" + session.user.id : null;
  const [identity, setIdentity] = useState<string | null>(sessionIdentity);
  const [hydratedIdentity, setHydratedIdentity] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState("");
  const [quickMenu, setQuickMenu] = useState<"main" | "returns" | "builder">("main");
  const [expiresAt, setExpiresAt] = useState(0);
  const opener = useRef<number | undefined>(undefined);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const identityRequest = useRef(0);
  const skipPersistenceFor = useRef<string | null>(null);

  useEffect(() => {
    const request = ++identityRequest.current;
    if (sessionIdentity) { setIdentity(sessionIdentity); return; }
    void (async () => {
      try {
        let guestId = await AsyncStorage.getItem(guestIdentityKey);
        if (!guestId) { guestId = randomUUID(); await AsyncStorage.setItem(guestIdentityKey, guestId); }
        if (identityRequest.current === request) setIdentity("guest:" + guestId);
      } catch {
        if (identityRequest.current === request) setIdentity("guest:temporary");
      }
    })();
  }, [sessionIdentity]);

  useEffect(() => {
    let active = true;
    setHydratedIdentity(null);
    store.reset(); setDraft(""); setQuickMenu("main"); setExpiresAt(0);
    if (!identity) return;
    void (async () => {
      try {
        const saved = readChatTranscript(await AsyncStorage.getItem(transcriptKey(identity)), identity);
        if (!active) return;
        if (saved) {
          store.restore(saved.messages);
          setDraft(saved.draft);
          setExpiresAt(saved.expiresAt);
          restoreChatbotContext(saved.contextToken);
          if (saved.messages.some((message) => message.status === "failed")) store.setError("Your previous question was interrupted. Retry it when you are ready.");
        } else {
          await AsyncStorage.removeItem(transcriptKey(identity));
          restoreChatbotContext(null);
        }
      } catch {
        if (active) { store.reset(); restoreChatbotContext(null); }
      } finally { if (active) { skipPersistenceFor.current = identity; setHydratedIdentity(identity); } }
    })();
    return () => { active = false; };
  }, [identity, store]);

  useEffect(() => onSessionChange(() => { store.reset(); setDraft(""); setQuickMenu("main"); setExpiresAt(0); }), [store]);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  useEffect(() => {
    if (!identity || hydratedIdentity !== identity) return;
    if (skipPersistenceFor.current === identity) { skipPersistenceFor.current = null; return; }
    if (state.messages.length <= 1 && !draft.trim()) {
      setExpiresAt(0);
      void AsyncStorage.removeItem(transcriptKey(identity)).catch(() => undefined);
      return;
    }
    const raw = writeChatTranscript(identity, state.messages, draft, getChatbotContext(), expiresAt || Date.now() + transcriptLifetime);
    if (raw) void AsyncStorage.setItem(transcriptKey(identity), raw).catch(() => undefined);
    else void AsyncStorage.removeItem(transcriptKey(identity)).catch(() => undefined);
  }, [state, draft, identity, hydratedIdentity, expiresAt]);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = setTimeout(() => {
      if (Date.now() >= expiresAt) { store.reset(); setDraft(""); setQuickMenu("main"); setExpiresAt(0); if (identity) void AsyncStorage.removeItem(transcriptKey(identity)).catch(() => undefined); }
    }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt, identity, store]);

  return {
    ...state, visible, draft, quickMenu,
    selectQuickMenu: setQuickMenu,
    open: (target?: number | string) => { clearTimeout(focusTimer.current); const tag = Number(target); opener.current = Number.isFinite(tag) && tag > 0 ? tag : undefined; setVisible(true); },
    close: (restoreFocus = true) => {
      setVisible(false);
      if (restoreFocus && opener.current) focusTimer.current = setTimeout(() => { if (opener.current) AccessibilityInfo.setAccessibilityFocus(opener.current); }, 400);
    },
    send: (text: string, retryId?: string) => { setExpiresAt(Date.now() + transcriptLifetime); return store.send(text, retryId); },
    sendChoice: async (text: string, choiceToken: string) => {
      if (await store.send(text, undefined, choiceToken)) setExpiresAt(Date.now() + transcriptLifetime);
    },
    setDraft: (text: string) => { if (text && !expiresAt) setExpiresAt(Date.now() + transcriptLifetime); setDraft(text); },
    reset: () => { store.reset(); setDraft(""); setQuickMenu("main"); setExpiresAt(0); if (identity) void AsyncStorage.removeItem(transcriptKey(identity)).catch(() => undefined); },
  };
}

const ChatContext = createContext<ReturnType<typeof useChatValue> | null>(null);
export function ChatProvider({ children }: { children: ReactNode }) {
  return <ChatContext.Provider value={useChatValue()}>{children}</ChatContext.Provider>;
}
export function useChat() {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useChat requires ChatProvider");
  return value;
}
