export type ChatPresentation = {
  intro: string;
  heading?: string;
  sections?: ChatPresentation[];
  products: { id: number; name: string; price: number | null; unavailable_price?: string; link_available?: boolean; labels?: { name: string; price: string; stock: string; view: string }; stock: string; notice?: string | null; image?: string | null }[];
  browse_label?: string;
  choice_context?: string;
  choice_expires_at?: number;
  follow_up: string;
  query: string;
  actions: { kind: "product" | "catalog" | "branches" | "orders" | "builder" | "login"; id?: number; label: string; query?: string; view_label?: string }[];
  choices: { label: string; question: string }[];
  facts: { label: string; value: string }[];
};
export type ChatReply = { message: string; presentation?: ChatPresentation; source?: string; context_token: string | null; language: string; retain_in_browser: boolean; context_status?: "stale" };

export function activeChatChoiceToken(section: ChatPresentation, now = Date.now()): string | undefined {
  return section.choice_expires_at !== undefined && section.choice_expires_at * 1000 > now
    ? section.choice_context
    : undefined;
}

export function safeChatPresentation(value: unknown, nested = false): ChatPresentation | undefined {
  if (!value || typeof value !== "object" || typeof (value as any).intro !== "string") return undefined;
  const row = value as Record<string, any>;
  const validText = (text: unknown, max = 12000): text is string => typeof text === "string" && text.length <= max;
  return {
    intro: row.intro.slice(0, 12000),
    heading: validText(row.heading, 200) ? row.heading : undefined,
    browse_label: validText(row.browse_label, 200) ? row.browse_label : undefined,
    ...(validText(row.choice_context, 16384) && row.choice_context.trim() && Number.isSafeInteger(row.choice_expires_at)
      ? { choice_context: row.choice_context, choice_expires_at: row.choice_expires_at }
      : {}),
    sections: !nested && Array.isArray(row.sections)
      ? row.sections.slice(0, 3).map((section: unknown) => safeChatPresentation(section, true)).filter((section: ChatPresentation | undefined): section is ChatPresentation => Boolean(section?.heading))
      : undefined,
    products: (Array.isArray(row.products) ? row.products : []).filter((product: any) => product && Number.isInteger(product.id) && product.id > 0 && validText(product.name) && validText(product.stock)).slice(0, 6).map((product: any) => ({ id: product.id, name: product.name, price: ((typeof product.price === "number" || typeof product.price === "string" && product.price.trim() !== "") && Number.isFinite(Number(product.price))) ? Number(product.price) : null,
      unavailable_price: validText(product.unavailable_price, 200) ? product.unavailable_price : undefined,
      link_available: typeof product.link_available === "boolean" ? product.link_available : undefined,
      labels: product.labels && ["name", "price", "stock", "view"].every((label) => validText(product.labels[label], 100)) ? { name: product.labels.name, price: product.labels.price, stock: product.labels.stock, view: product.labels.view } : undefined,
      stock: product.stock, notice: validText(product.notice) ? product.notice : null, image: validText(product.image) ? product.image : null })),
    follow_up: validText(row.follow_up) ? row.follow_up : "",
    query: validText(row.query, 200) ? row.query : "",
    actions: (Array.isArray(row.actions) ? row.actions : []).filter((action: any) => action && ["product", "catalog", "branches", "orders", "builder", "login"].includes(action.kind) && validText(action.label) && (action.kind !== "product" || Number.isInteger(action.id) && action.id > 0)).slice(0, 8).map((action: any) => ({ kind: action.kind, label: action.label, ...(validText(action.view_label, 200) ? { view_label: action.view_label } : {}), ...(Number.isInteger(action.id) && action.id > 0 ? { id: action.id } : {}), ...(validText(action.query, 200) ? { query: action.query } : {}) })),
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
    async reply(message: string, choiceToken?: string, freshContext = false): Promise<ChatReply> {
      const owner = generation;
      const response = await request<{ data: { message: string; context_token: string | null; presentation?: unknown; source?: string; language?: string; retain_in_browser?: boolean; context_status?: string } }>("chatbot", {
        method: "POST",
        body: JSON.stringify({ message, context_token: freshContext ? null : context, ...(choiceToken ? { choice_token: choiceToken } : {}) }),
      });
      const result = response?.data;
      if (!result || typeof result.message !== "string" || !result.message.trim() || (result.context_token !== null && typeof result.context_token !== "string")) throw new Error("Support returned an unexpected reply. Please try again.");
      if (owner === generation) context = result.context_token;
      return { message: result.message, presentation: safeChatPresentation(result.presentation), source: typeof result.source === "string" ? result.source : undefined, context_token: result.context_token, language: typeof result.language === "string" ? result.language : "en", retain_in_browser: result.retain_in_browser === true, ...(result.context_status === "stale" ? { context_status: "stale" as const } : {}) };
    },
  };
}
