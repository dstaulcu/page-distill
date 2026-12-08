/**
 * Options page: the model list is fetched through the background (so the saved
 * API key is used), and Save Settings keeps site patterns saved elsewhere.
 * Loads the real options.html into jsdom, like options.provider.test.ts.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const html = readFileSync(resolve(__dirname, "options.html"), "utf-8");
const bodyHtml = html.slice(html.indexOf("<body"), html.indexOf("</body>")).replace(/<body[^>]*>/, "").replace(/<script[\s\S]*?<\/script>/g, "");

type Sent = { kind: string; payload: any };
let syncData: Record<string, any>;
let sent: Sent[];
let modelsReply: unknown;
let fetchSpy: ReturnType<typeof vi.fn>;

function installBrowser(): void {
  const g = globalThis as unknown as { CSS?: { escape?: (v: string) => string } };
  g.CSS = { ...(g.CSS ?? {}), escape: (v: string) => v.replace(/[^a-zA-Z0-9_-]/g, (c) => "\\" + c) };
  fetchSpy = vi.fn(async () => { throw new Error("the options page must not call the AI server directly"); });
  (globalThis as unknown as { fetch: unknown }).fetch = fetchSpy;
  Object.defineProperty(globalThis, "browser", {
    configurable: true,
    writable: true,
    value: {
      storage: {
        sync: { get: vi.fn(async (key: string) => ({ [key]: syncData[key] })) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      },
      runtime: {
        sendMessage: vi.fn(async (msg: Sent) => {
          sent.push(msg);
          if (msg.kind === "settingsChanged") return { kind: "settingsSaveResult", payload: { ok: true } };
          if (msg.kind === "modelsRequest") return modelsReply;
          return { kind: "noop", payload: {} };
        }),
        onMessage: { addListener: vi.fn() },
      },
      tabs: { query: vi.fn(async () => []), sendMessage: vi.fn() },
    },
  });
}

async function loadOptions(): Promise<void> {
  document.body.innerHTML = bodyHtml;
  vi.resetModules();
  await import("./options");
  document.dispatchEvent(new Event("DOMContentLoaded"));
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
}

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const pattern = (id: string, selector = "article") => ({ id, source: "user", urlMatchPattern: `*://${id}.example.com/*`, contentSelector: selector });

function storedSettings(sitePatterns: unknown[], baseUrl = "https://llm.example.com") {
  return {
    schemaVersion: 1,
    ai: { provider: "openai-compatible", baseUrl, modelId: "m1", apiKeyRef: "ref-1", systemPrompt: "", contextWindowTokens: 8192 },
    export: { filenamePattern: "YYYY-MM-DD-slugified-title", defaultDestination: { kind: "download" }, frontmatterFields: ["title"] },
    sitePatterns,
    debugLogging: false,
  };
}

describe("CF-5.3 options page model list goes through the background", () => {
  beforeEach(() => {
    syncData = { settings: storedSettings([]) };
    sent = [];
    modelsReply = { kind: "modelsResult", payload: { ok: true, models: ["gpt-b", "gpt-a"] } };
    installBrowser();
  });
  afterEach(() => { delete (globalThis as unknown as { browser?: unknown }).browser; });

  it("asks the background for the models, sending only a typed key (the background supplies the saved one)", async () => {
    await loadOptions();
    const asked = sent.filter((m) => m.kind === "modelsRequest");
    expect(asked.length).toBeGreaterThan(0);
    expect(asked[0].payload).toEqual({ baseUrl: "https://llm.example.com", apiKey: "" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("fills the model dropdown from the answer", async () => {
    await loadOptions();
    const options = Array.from((document.getElementById("ai-model-select") as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    // The configured model ("m1") is kept in the list even when the server does not know it
    expect(options).toEqual(["gpt-b", "gpt-a", "m1"]);
  });

  it("a typed key is passed along when Refresh is clicked", async () => {
    await loadOptions();
    sent.length = 0;
    input("ai-api-key").value = "sk-typed";
    (document.getElementById("btn-fetch-models") as HTMLButtonElement).click();
    await flush();
    expect(sent.find((m) => m.kind === "modelsRequest")?.payload).toEqual({ baseUrl: "https://llm.example.com", apiKey: "sk-typed" });
  });

  it("leaves the list alone and the page usable when the background says it failed", async () => {
    modelsReply = { kind: "modelsResult", payload: { ok: false, reason: "non-2xx" } };
    await loadOptions();
    const options = Array.from((document.getElementById("ai-model-select") as HTMLSelectElement).options).map((o) => o.value).filter(Boolean);
    expect(options).toEqual([]);
    expect(input("ai-model-id").value).toBe("m1");
  });
});

describe("CF-6 options page Save Settings keeps patterns saved from the sidebar", () => {
  beforeEach(() => {
    syncData = { settings: storedSettings([pattern("a")]) };
    sent = [];
    modelsReply = { kind: "modelsResult", payload: { ok: true, models: [] } };
    installBrowser();
  });
  afterEach(() => { delete (globalThis as unknown as { browser?: unknown }).browser; });

  it("a pattern picked in the sidebar while Settings was open survives clicking Save", async () => {
    await loadOptions();

    // The sidebar's picker saves a new pattern through the background while this tab is open
    syncData = { settings: storedSettings([pattern("a"), pattern("b", ".post-body")]) };

    input("ai-model-id").value = "m2";
    (document.getElementById("btn-save-settings") as HTMLButtonElement).click();
    await flush();

    const save = sent.find((m) => m.kind === "settingsChanged");
    expect(save).toBeDefined();
    expect(save!.payload.ai.modelId).toBe("m2");
    expect(save!.payload.sitePatterns.map((p: { id: string }) => p.id)).toEqual(["a", "b"]);
  });

  it("with nothing saved elsewhere, Save sends the patterns unchanged", async () => {
    await loadOptions();
    (document.getElementById("btn-save-settings") as HTMLButtonElement).click();
    await flush();
    expect(sent.find((m) => m.kind === "settingsChanged")!.payload.sitePatterns).toEqual([pattern("a")]);
  });
});
