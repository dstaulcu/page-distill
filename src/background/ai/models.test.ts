import { describe, it, expect, vi } from "vitest";
import { createModelsService } from "./models";
import type { Settings } from "@shared/types";
import type { SecureStore } from "@background/secure-store";

function settings(apiKeyRef: string | null): Settings {
  return {
    schemaVersion: 1,
    ai: { provider: "openai-compatible", baseUrl: "https://llm.example.com", modelId: "m", apiKeyRef, systemPrompt: "", contextWindowTokens: 8192 },
    export: { filenamePattern: "YYYY-MM-DD-slugified-title", defaultDestination: { kind: "download" }, frontmatterFields: ["title"] },
    sitePatterns: [],
    debugLogging: false,
  };
}

function secureStore(stored: string | null): SecureStore {
  return {
    setSecret: vi.fn(),
    getSecret: vi.fn().mockResolvedValue(stored),
    deleteSecret: vi.fn(),
    createRef: vi.fn().mockReturnValue("ref"),
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function setup(opts: { apiKeyRef?: string | null; storedKey?: string | null; response?: () => Response | Promise<Response> } = {}) {
  const fetchFn = vi.fn<typeof globalThis.fetch>(async () => (opts.response ? opts.response() : json({ data: [{ id: "b-model" }, { id: "a-model" }] })));
  const service = createModelsService({
    getSettings: async () => settings(opts.apiKeyRef === undefined ? "ref-1" : opts.apiKeyRef),
    secureStore: secureStore(opts.storedKey === undefined ? "sk-saved" : opts.storedKey),
    fetch: fetchFn,
  });
  const headersOf = (): Record<string, string> => (fetchFn.mock.calls[0][1]?.headers ?? {}) as Record<string, string>;
  return { service, fetchFn, headersOf };
}

describe("CF-5.3 model list uses the same key resolution as Test Connection", () => {
  it("sends the SAVED key when no key was typed (the bug: the list stayed empty on hosted services)", async () => {
    const { service, headersOf } = setup();
    const result = await service.list({ baseUrl: "https://llm.example.com", apiKey: "" });
    expect(result.ok).toBe(true);
    expect(headersOf().Authorization).toBe("Bearer sk-saved");
  });

  it("a key typed into the form wins over the saved one", async () => {
    const { service, headersOf } = setup();
    await service.list({ baseUrl: "https://llm.example.com", apiKey: "  sk-typed  " });
    expect(headersOf().Authorization).toBe("Bearer sk-typed");
  });

  it("sends no Authorization header for a keyless endpoint (Ollama at home)", async () => {
    const { service, headersOf } = setup({ apiKeyRef: null, storedKey: null });
    await service.list({ baseUrl: "http://localhost:11434", apiKey: "" });
    expect(headersOf().Authorization).toBeUndefined();
  });
});

describe("CF-5.4 model list request and result", () => {
  it("asks <baseUrl>/v1/models with GET, ignoring trailing slashes", async () => {
    const { service, fetchFn } = setup();
    await service.list({ baseUrl: "https://llm.example.com//", apiKey: "" });
    expect(fetchFn.mock.calls[0][0]).toBe("https://llm.example.com/v1/models");
    expect(fetchFn.mock.calls[0][1]?.method).toBe("GET");
  });

  it("returns the model ids sorted alphabetically", async () => {
    const { service } = setup();
    expect(await service.list({ baseUrl: "https://llm.example.com", apiKey: "" })).toEqual({ ok: true, models: ["a-model", "b-model"] });
  });

  it("an empty list is still a success", async () => {
    const { service } = setup({ response: () => json({ data: [] }) });
    expect(await service.list({ baseUrl: "https://x.example.com", apiKey: "" })).toEqual({ ok: true, models: [] });
  });

  it("reports a non-2xx answer with its status", async () => {
    const { service } = setup({ response: () => json({ error: "no" }, 401) });
    const result = await service.list({ baseUrl: "https://llm.example.com", apiKey: "" });
    expect(result).toMatchObject({ ok: false, reason: "non-2xx", statusCode: 401 });
  });

  it("reports an unreachable server as a network failure", async () => {
    const { service } = setup({ response: () => { throw new TypeError("NetworkError when attempting to fetch resource."); } });
    expect(await service.list({ baseUrl: "http://localhost:11434", apiKey: "" })).toMatchObject({ ok: false, reason: "network" });
  });

  it("reports a reply that is not a model list as malformed", async () => {
    const { service } = setup({ response: () => new Response("<html>nope</html>", { status: 200 }) });
    expect(await service.list({ baseUrl: "https://llm.example.com", apiKey: "" })).toMatchObject({ ok: false, reason: "malformed" });
  });
});
