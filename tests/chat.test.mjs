import test from "node:test";
import assert from "node:assert/strict";
import { chatMessagesForDisplay, createChatState } from "../src/lib/chatState.ts";
import { activeChatChoiceToken, createChatApi } from "../src/lib/chatApi.ts";
import { readChatTranscript, writeChatTranscript } from "../src/lib/chatPersistence.ts";
import { chatSectionActions, resolveChatAction } from "../src/lib/chatActions.ts";

const deferred = () => { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const reply = message => ({ message, context_token: null, language: "en" });

test("chat serializes rapid sends and preserves a single transcript", async () => {
  const response = deferred(); let calls = 0;
  const store = createChatState(() => { calls++; return response.promise; }, () => {}, () => 1234);
  const first = store.send("GPU advice");
  assert.equal(await store.send("GPU advice"), false);
  assert.equal(store.snapshot().pending, true);
  assert.equal(store.snapshot().replyStartedAt, 1234);
  assert.equal(store.snapshot().messages[1].status, "sending");
  response.resolve(reply("What is your budget?")); await first;
  assert.equal(calls, 1);
  assert.equal(store.snapshot().messages.length, 3);
  assert.equal(store.snapshot().pending, false);
  assert.equal(store.snapshot().replyStartedAt, null);
  assert.equal(store.snapshot().messages[1].status, "sent");
});

test("waiting ends when the network request times out", async () => {
  const response = deferred();
  const store = createChatState(() => response.promise, () => {});
  const request = store.send("Where is my order?");
  assert.equal(store.snapshot().pending, true);

  response.reject(new Error("The server took too long to respond. Please try again."));
  assert.equal(await request, false);
  assert.equal(store.snapshot().pending, false);
  assert.equal(store.snapshot().replyStartedAt, null);
  assert.equal(store.snapshot().messages.at(-1).status, "failed");
});

test("retry keeps the failed message in place and honors server cooldown", async () => {
  let time = 0; let calls = 0;
  const store = createChatState(async () => { if (++calls === 1) throw { status: 429, retryAfter: 5, message: "Too many requests" }; return reply("Ready"); }, () => {}, () => time);
  await store.send("Delivery?");
  const id = store.snapshot().messages[1].id;
  assert.equal(await store.send("Delivery?", id), false);
  time = 5000; await store.send("Delivery?", id);
  assert.equal(calls, 2);
  assert.equal(store.snapshot().messages.length, 3);
  assert.equal(store.snapshot().messages[1].id, id);
});

test("reset or account change discards late successes and failures", async () => {
  for (const fails of [false, true]) {
    const response = deferred(); let resets = 0;
    const store = createChatState(() => response.promise, () => { resets++; });
    const pending = store.send("Private order"); store.reset();
    if (fails) response.reject(new Error("Offline")); else response.resolve(reply("Private answer"));
    await pending;
    assert.equal(resets, 1); assert.equal(store.snapshot().messages.length, 1);
    assert.equal(store.snapshot().pending, false); assert.equal(store.snapshot().error, "");
  }
});

test("malformed replies and network failures remain retryable", async () => {
  for (const result of ["", null, undefined, { message: "  " }]) {
    const store = createChatState(async () => result, () => {});
    await store.send("Hello");
    assert.equal(store.snapshot().messages[1].status, "failed");
    assert.match(store.snapshot().error, /unexpected/);
  }
  const store = createChatState(async () => { throw new Error("The server took too long to respond. Please try again."); }, () => {});
  await store.send("Hello"); assert.match(store.snapshot().error, /too long/);
});

test("request failures are safe transient assistant messages", async () => {
  const store = createChatState(async () => { throw { status: 500, message: "internal server detail" }; }, () => {});
  await store.send("Do you have this?");
  const { messages, error } = store.snapshot();
  assert.deepEqual(chatMessagesForDisplay(messages, error).at(-1), { id: "request-notice", role: "assistant", text: "Unable to send your question. Please try again.", source: "fallback" });
  assert.equal(messages.at(-1).status, "failed");
  assert.equal(chatMessagesForDisplay(messages, ""), messages);
});

test("multipart replies preserve section headings and unavailable prices", async () => {
  const api = createChatApi(async () => ({ data: {
    message: "Monitors: Price unavailable", context_token: null,
    presentation: { intro: "", sections: [{ heading: "Monitors", intro: "Available models", products: [
      { id: 1, name: "Monitor", price: null, unavailable_price: "Price unavailable", stock: "In stock" },
    ] }] },
  } }));
  const result = await api.reply("Monitors");
  assert.equal(result.presentation.sections[0].heading, "Monitors");
  assert.equal(result.presentation.sections[0].products[0].price, null);
});

test("section choices carry the original token without clearing the active topic", async () => {
  const bodies = [];
  const api = createChatApi(async (_, options) => {
    bodies.push(JSON.parse(options.body));
    if (bodies.length === 2) throw { status: 422, errors: { choice_token: ["Expired"] } };
    return { data: {
      message: "Answer", context_token: bodies.length === 1 ? "active-topic" : "selected-topic",
      presentation: { intro: "", sections: [{ heading: "Monitors", intro: "No results", choice_context: "section-token", choice_expires_at: 20,
        choices: [{ label: "Any price", question: "Any price" }],
        products: [{ id: 4, name: "Monitor", stock: "Out of stock", link_available: false }],
      }] },
    } };
  });
  const store = createChatState(api.reply, api.reset, () => 0);
  await store.send("Monitors");
  const section = store.snapshot().messages.at(-1).presentation.sections[0];
  assert.equal(section.products[0].link_available, false);
  assert.equal(activeChatChoiceToken(section, 19999), "section-token");
  assert.equal(activeChatChoiceToken(section, 20000), undefined);

  assert.equal(await store.send("Any price", undefined, activeChatChoiceToken(section, 0)), false);
  assert.equal(api.getContext(), "active-topic");
  assert.equal(store.snapshot().messages.length, 3);
  assert.match(store.snapshot().error, /follow-up is no longer available/);
  assert.equal(await store.send("Any price", undefined, activeChatChoiceToken(section, 0)), true);
  assert.equal(api.getContext(), "selected-topic");
  assert.deepEqual(bodies[2], { message: "Any price", context_token: "active-topic", choice_token: "section-token" });
});

test("chat API carries only successful context and validates responses", async () => {
  const bodies = []; let calls = 0;
  const api = createChatApi(async (_, options) => { bodies.push(JSON.parse(options.body)); calls++; if (calls === 2) return { data: { message: "", context_token: "bad" } }; return { data: { message: "Answer", context_token: "valid", language: "tl", presentation: { intro: "Intro", facts: [{ label: "Price", value: "PHP 2" }], products: [], actions: [], choices: [], follow_up: "Next?", query: "gpu" } } }; });
  const first = await api.reply("one"); assert.equal(first.message, "Answer"); assert.equal(first.language, "tl"); assert.equal(first.presentation?.facts[0].value, "PHP 2"); await assert.rejects(api.reply("two")); await api.reply("three");
  assert.deepEqual(bodies.map(row => row.context_token), [null, "valid", "valid"]);
  api.reset(); await api.reply("new"); assert.equal(bodies.at(-1).context_token, null);
});

test("late transport response cannot restore cleared context", async () => {
  const response = deferred(); const bodies = [];
  const api = createChatApi(async (_, options) => { bodies.push(JSON.parse(options.body)); return bodies.length === 1 ? response.promise : { data: { message: "new", context_token: null } }; });
  const pending = api.reply("old"); api.reset(); response.resolve({ data: { message: "old", context_token: "old-token" } }); await pending;
  await api.reply("new"); assert.equal(bodies[1].context_token, null);
});

test("chat transcript saves only approved replies, scopes them to identity, and expires", () => {
  const expiry = Date.now() + 15 * 60 * 1000;
  const raw = writeChatTranscript("customer:12", [
    { id: "1", role: "user", text: "My email is person@example.com", status: "sent", retain: true },
    { id: "2", role: "assistant", text: "Here is the GPU", retain: true, source: "fallback", language: "en", presentation: { intro: "Here is the GPU", products: [{ id: 4, name: "GPU", price: 25, stock: "In stock" }], actions: [], choices: [], facts: [], follow_up: "Want another?", query: "GPU" } },
    { id: "3", role: "user", text: "Interrupted question", status: "sending", retain: true },
    { id: "4", role: "assistant", text: "Private order details", retain: false },
    { id: "5", role: "user", text: "Failed question", status: "failed", retain: true },
  ], "private-token", expiry);
  const restored = readChatTranscript(raw, "customer:12");
  assert.equal(restored.messages[0].text, "Question omitted from saved history for privacy.");
  assert.equal(restored.messages[1].presentation.products[0].name, "GPU");
  assert.equal(restored.messages.length, 2);
  assert.equal(restored.contextToken, null);
  assert.equal(readChatTranscript(raw.replace('"version":2', '"version":1'), "customer:12"), null);
  const publicRaw = writeChatTranscript("customer:12", restored.messages, "public-token", expiry);
  assert.equal(readChatTranscript(publicRaw, "customer:12").contextToken, "public-token");
  assert.equal(readChatTranscript(raw, "customer:13"), null);
  assert.equal(readChatTranscript(raw, "customer:12", expiry), null);
});

test("chat action destinations cover customer routes and reject malformed product links", () => {
  assert.deepEqual(resolveChatAction({ kind: "product", id: 8, label: "GPU" }), { kind: "product", id: "8" });
  assert.deepEqual(resolveChatAction({ kind: "catalog", label: "Browse", query: "graphics card" }), { kind: "catalog", query: "graphics card" });
  for (const kind of ["branches", "orders", "builder", "login"]) assert.deepEqual(resolveChatAction({ kind, label: kind }), { kind });
  assert.equal(resolveChatAction({ kind: "product", label: "Missing id" }), null);
});


test("quick questions are independent and a failed shortcut leaves the previous context usable", async () => {
  const bodies = [];
  const api = createChatApi(async (_, options) => {
    bodies.push(JSON.parse(options.body));
    if (bodies.length === 2) throw new Error("offline");
    return { data: { message: "Answer", context_token: "catalog-token", retain_in_browser: true,
      ...(bodies.length === 3 ? { context_status: "stale" } : {}) } };
  });
  const store = createChatState(api.reply, api.reset);
  await store.send("Show me GPUs");
  assert.equal(await store.send("What are the payment options?", undefined, undefined, true), false);
  await store.send("Do you sell another one?");
  assert.deepEqual(bodies.map((body) => body.context_token), [null, null, "catalog-token"]);
  assert.match(store.snapshot().error, /earlier chat context changed/);
  assert.equal(store.snapshot().messages.at(-1).retain, true);
});

test("mobile places localized links near product descriptions and lets unavailable cards own their actions", async () => {
  const api = createChatApi(async () => ({ data: { message: "Products", context_token: null, presentation: {
    intro: "Compare a GPU and CPU.", sections: [{ heading: "Products", intro: "GPU summary.\n\nGPU details.\n\nCPU details.",
      products: [{ id: 2, name: "CPU", stock: "Unavailable", link_available: false }],
      actions: [{ kind: "product", id: 1, label: "GPU", view_label: "Tingnan" }, { kind: "product", id: 2, label: "CPU" }, { kind: "product", id: 3, label: "RAM" }]
    }],
  } } }));
  const section = (await api.reply("Compare products")).presentation.sections[0];
  const { paragraphs, remaining } = chatSectionActions(section, section.intro);
  assert.deepEqual(paragraphs.map((entry) => entry.actions.map((action) => action.id)), [[], [1], []]);
  assert.equal(paragraphs[1].actions[0].view_label, "Tingnan");
  assert.deepEqual(remaining.map((action) => action.id), [3]);
});
