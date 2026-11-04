export type ChatPresentation = {
  intro: string;
  products: { id: number; name: string; price: number; stock: string; notice?: string | null; image?: string | null }[];
  follow_up: string;
  query: string;
  actions: { kind: "product" | "catalog" | "branches" | "orders" | "builder" | "login"; id?: number; label: string; query?: string }[];
  choices: { label: string; question: string }[];
  facts: { label: string; value: string }[];
};
export type ChatReply = { message: string; presentation?: ChatPresentation; source?: string; context_token: string | null; language: string };

export function safeChatPresentation(value: unknown): ChatPresentation | undefined {
  if (!value || typeof value !== "object" || typeof (value as any).intro !== "string") return undefined;
  const row = value as Record<string, any>;
  const validText = (text: unknown, max = 12000): text is string => typeof text === "string" && text.length <= max;
  return {
    intro: row.intro.slice(0, 12000),
    products: (Array.isArray(row.products) ? row.products : []).filter((product: any) => product && Number.isInteger(product.id) && product.id > 0 && validText(product.name) && Number.isFinite(Number(product.price)) && validText(product.stock)).slice(0, 6).map((product: any) => ({ id: product.id, name: product.name, price: Number(product.price), stock: product.stock, notice: validText(product.notice) ? product.notice : null, image: validText(product.image) ? product.image : null })),
    follow_up: validText(row.follow_up) ? row.follow_up : "",
    query: validText(row.query, 200) ? row.query : "",
    actions: (Array.isArray(row.actions) ? row.actions : []).filter((action: any) => action && ["product", "catalog", "branches", "orders", "builder", "login"].includes(action.kind) && validText(action.label) && (action.kind !== "product" || Number.isInteger(action.id) && action.id > 0)).slice(0, 8).map((action: any) => ({ kind: action.kind, label: action.label, ...(Number.isInteger(action.id) && action.id > 0 ? { id: action.id } : {}), ...(validText(action.query, 200) ? { query: action.query } : {}) })),
    choices: (Array.isArray(row.choices) ? row.choices : []).filter((choice: any) => choice && validText(choice.label) && validText(choice.question, 2000)).slice(0, 6),
    facts: (Array.isArray(row.facts) ? row.facts : []).filter((fact: any) => fact && validText(fact.label) && validText(fact.value)).slice(0, 8),
  };
}

export function createChatApi(request: <T>(path: string, options?: RequestInit) => Promise<T>) {
  let context: string | null = null;
  let generation = 0;
  return {
    reset() { context = null; generation++; },
    getContext() { return context; },
    restoreContext(token: string | null) { context = token; generation++; },
    async reply(message: string): Promise<ChatReply> {
      const owner = generation;
      const response = await request<{ data: { message: string; context_token: string | null; presentation?: unknown; source?: string; language?: string } }>("chatbot", { method: "POST", body: JSON.stringify({ message, context_token: context }) });
      const result = response?.data;
      if (!result || typeof result.message !== "string" || !result.message.trim() || (result.context_token !== null && typeof result.context_token !== "string")) throw new Error("Support returned an unexpected reply. Please try again.");
      if (owner === generation) context = result.context_token;
      return { message: result.message, presentation: safeChatPresentation(result.presentation), source: typeof result.source === "string" ? result.source : undefined, context_token: result.context_token, language: typeof result.language === "string" ? result.language : "en" };
    },
  };
}
