import type { ChatPresentation } from "./chatApi";

export type ChatAction = ChatPresentation["actions"][number];
export function resolveChatAction(action: ChatAction):
  | { kind: "product"; id: string }
  | { kind: "catalog"; query?: string }
  | { kind: "branches" | "orders" | "builder" | "login" }
  | null {
  if (!action || typeof action.label !== "string") return null;
  switch (action.kind) {
    case "product": return Number.isInteger(action.id) && Number(action.id) > 0 ? { kind: "product", id: String(action.id) } : null;
    case "catalog": return { kind: "catalog", ...(typeof action.query === "string" ? { query: action.query.slice(0, 200) } : {}) };
    case "branches": case "orders": case "builder": case "login": return { kind: action.kind };
    default: return null;
  }
}
