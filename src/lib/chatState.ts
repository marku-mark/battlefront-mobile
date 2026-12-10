import type { ChatReply, ChatPresentation } from "./chatApi";
export type ChatMessage = { id: string; role: "assistant" | "user"; text: string; status?: "sending" | "sent" | "failed"; presentation?: ChatPresentation; source?: string; language?: string; retain?: boolean };
export type ChatState = { messages: ChatMessage[]; pending: boolean; replyStartedAt: number | null; error: string; retryAt: number };
const lengthError = "Keep messages within 1,000 characters.";

export function chatMessagesForDisplay(messages: ChatMessage[], error: string): ChatMessage[] {
  return error && error !== lengthError
    ? [...messages, { id: "request-notice", role: "assistant", text: error, source: "fallback" }]
    : messages;
}

export function createChatState(send: (text: string, choiceToken?: string, freshContext?: boolean) => Promise<ChatReply>, resetContext: () => void, now = Date.now) {
  let sequence = 0;
  let generation = 0;
  const listeners = new Set<() => void>();
  const initial = (): ChatState => ({ messages: [{ id: "welcome", role: "assistant", text: "Hi! Ask about products, delivery, or orders." }], pending: false, replyStartedAt: null, error: "", retryAt: 0 });
  let state = initial();
  function publish(next: ChatState) { state = next; listeners.forEach((listener) => listener()); }
  return {
    snapshot: () => state,
    setError(error: string) { publish({ ...state, error }); },
    restore(messages: ChatMessage[]) { generation++; const clean = messages.slice(-59).filter((message) => (message.role === "assistant" || message.role === "user") && typeof message.text === "string").map((message, index) => ({ ...message, id: "restored-" + index, status: message.role === "user" ? (message.status === "failed" ? "failed" as const : "sent" as const) : undefined })); publish({ ...state, messages: clean.length ? clean : initial().messages, pending: false, replyStartedAt: null, error: "", retryAt: 0 }); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    reset() { generation++; resetContext(); publish(initial()); },
    async send(text: string, retryId?: string, choiceToken?: string, freshContext = false) {
      text = text.trim();
      if (!text || state.pending || now() < state.retryAt) return false;
      const previous = retryId ? state.messages.find((message) => message.id === retryId && message.status === "failed") : undefined;
      if (retryId && !previous) return false;
      if (text.length > 1000) { publish({ ...state, error: lengthError }); return false; }
      const owner = generation;
      const id = previous?.id ?? `message-${++sequence}`;
      const message: ChatMessage = { id, role: "user", text: previous?.text ?? text, status: "sending" };
      const pendingMessages = choiceToken ? state.messages
        : previous ? state.messages.map((row) => row.id === id ? message : row) : [...state.messages, message];
      publish({ ...state, pending: true, replyStartedAt: now(), error: "", messages: pendingMessages });
      try {
        const reply = await send(message.text, choiceToken, freshContext);
        if (owner !== generation) return false;
        if (!reply || typeof reply.message !== "string" || !reply.message.trim()) throw new Error("Support returned an unexpected reply. Please try again.");
        const sentMessage = { ...message, status: "sent" as const, retain: reply.retain_in_browser === true };
        const sentMessages = choiceToken ? [...state.messages, sentMessage] : state.messages.map((row) => row.id === id ? sentMessage : row);
        publish({ messages: [...sentMessages, { id: `message-${++sequence}`, role: "assistant", text: reply.message, presentation: reply.presentation, source: reply.source, language: reply.language, retain: sentMessage.retain }], pending: false, replyStartedAt: null, error: reply.context_status === "stale" ? "The earlier chat context changed. Include the product, branch, or order reference if you need to continue it." : "", retryAt: 0 });
        return true;
      } catch (error) {
        if (owner !== generation) return false;
        const failure = error as { message?: string; status?: number; retryAfter?: number; errors?: Record<string, string[]> } | null;
        const status = failure?.status;
        const retryAfter = failure?.retryAfter ?? 60;
        const rejectedChoice = choiceToken && status === 422 && failure?.errors?.choice_token?.length;
        const notice = rejectedChoice
          ? "This follow-up is no longer available. Please ask your question again."
          : status === 429
            ? "You’ve sent too many questions. Please wait and try again."
            : failure?.message === "The server took too long to respond. Please try again."
            || failure?.message === "Support returned an unexpected reply. Please try again."
            ? failure.message
            : "Unable to send your question. Please try again.";
        publish({ ...state, pending: false, replyStartedAt: null, error: notice, retryAt: status === 429 ? now() + Math.max(1, Number.isFinite(retryAfter) ? retryAfter : 60) * 1000 : 0, messages: state.messages.map((row) => row.id === id ? { ...row, status: "failed" } : row) });
        return false;
      }
    },
  };
}
