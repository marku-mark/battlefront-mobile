import type { ChatPresentation } from "./chatApi";

export type ChatAction = ChatPresentation["actions"][number];

export function chatSectionActions(section: ChatPresentation, text: string) {
  const paragraphs = text.split(/\n\s*\n/);
  const remaining: ChatAction[] = [];
  const inline = new Map<number, ChatAction[]>();
  for (const action of section.actions) {
    if (action.kind === "catalog" && section.query && action.query === section.query) continue;
    if (action.kind === "product" && section.products.some((product) => product.id === action.id)) continue;

    const label = action.label.trim().toLocaleLowerCase();
    const paragraph = action.kind === "product" && label
      ? paragraphs.findLastIndex((entry) => entry.toLocaleLowerCase().includes(label))
      : -1;
    if (paragraph < 0) remaining.push(action);
    else inline.set(paragraph, [...(inline.get(paragraph) ?? []), action]);
  }
  return { paragraphs: paragraphs.map((content, index) => ({ content, actions: inline.get(index) ?? [] })), remaining };
}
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
