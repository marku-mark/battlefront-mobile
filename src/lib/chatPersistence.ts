import type { ChatMessage } from "./chatState";
import { safeChatPresentation } from "./chatApi.ts";

const lifetime = 15 * 60 * 1000;
const privateInput = /\b(?:password|passcode|otp|pin|secret|api[ _-]?key)\s*(?::|=|is)?\s*\S*\d\S*|\b(?:password|passcode|api[ _-]?key)\s*[:=]\s*\S+|\bBearer\s+\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+63|0)9[\d -]{9,}/iu;
export type ChatTranscript = { messages: ChatMessage[]; contextToken: string | null; expiresAt: number };
export function readChatTranscript(raw: string | null, identity: string, now = Date.now()): ChatTranscript | null {
  try {
    if (!raw || raw.length > 200000) return null;
    const saved = JSON.parse(raw);
    if (saved.version !== 2 || saved.identity !== identity || !Number.isFinite(saved.expiresAt) || saved.expiresAt <= now || saved.expiresAt > now + lifetime || !Array.isArray(saved.messages) || saved.messages.length > 60 || !(saved.contextToken === null || typeof saved.contextToken === "string")) return null;
    const messages = saved.messages.filter((message: any) => message && message.retain === true && (message.role === "assistant" || message.role === "user" && message.status === "sent") && typeof message.text === "string" && message.text.length <= 12000).map((message: any, index: number) => ({ id: "saved-" + index, role: message.role, text: message.role === "user" && privateInput.test(message.text) ? "Question omitted from saved history for privacy." : message.text, retain: true, status: message.role === "user" ? "sent" : undefined, source: typeof message.source === "string" ? message.source.slice(0, 32) : undefined, language: typeof message.language === "string" ? message.language.slice(0, 16) : undefined, presentation: safeChatPresentation(message.presentation) } as ChatMessage));
    if (!messages.length || messages.length !== saved.messages.length) return null;
    return { messages, contextToken: saved.contextToken, expiresAt: saved.expiresAt };
  } catch { return null; }
}
export function writeChatTranscript(identity: string, messages: ChatMessage[], contextToken: string | null, expiresAt: number): string | null {
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + lifetime) return null;
  const latestReply = messages.findLast((message) => message.role === "assistant");
  const cleanMessages = messages.filter((message) => message.retain === true && (message.role === "assistant" || message.status === "sent")).slice(-60).map((message) => message.role === "user" && privateInput.test(message.text) ? { ...message, text: "Question omitted from saved history for privacy." } : message);
  if (!cleanMessages.length) return null;
  const raw = JSON.stringify({ version: 2, identity, messages: cleanMessages, contextToken: latestReply?.retain === true ? contextToken : null, expiresAt });
  return raw.length <= 200000 ? raw : null;
}
