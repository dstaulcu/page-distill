import { describe, it, expect } from "vitest";
import { describeProviderFailure } from "./provider-errors";
import type { StreamChatCompletionResult } from "./streaming-client";

type Failure = Extract<StreamChatCompletionResult, { ok: false }>;

const OLLAMA = { provider: "ollama", baseUrl: "http://localhost:11434", modelId: "llama3" } as const;
const HOSTED = { provider: "openai-compatible", baseUrl: "https://llm.example.com/api", modelId: "gpt-4" } as const;

function failure(over: Partial<Failure>): Failure {
  return { ok: false, reason: "network", detail: "NetworkError when attempting to fetch resource.", partialContent: "", ...over };
}

describe("CF-3.3 describeProviderFailure — the message names the AI provider, not the page", () => {
  describe("provider unreachable (network, nothing received yet)", () => {
    it("tells an Ollama user that Ollama is not reachable and how to recover", () => {
      const msg = describeProviderFailure(failure({}), OLLAMA);
      expect(msg).toContain("Ollama");
      expect(msg).toContain("http://localhost:11434");
      expect(msg.toLowerCase()).toContain("running");
      expect(msg).toContain("Retry");
    });

    it("tells a hosted-provider user to check the URL and connection, and does not say Ollama", () => {
      const msg = describeProviderFailure(failure({}), HOSTED);
      expect(msg).toContain("AI provider");
      expect(msg).toContain("https://llm.example.com");
      expect(msg).not.toContain("Ollama");
    });

    it("never blames the page or the content extraction", () => {
      for (const target of [OLLAMA, HOSTED]) {
        const msg = describeProviderFailure(failure({}), target).toLowerCase();
        expect(msg).not.toContain("extract");
        expect(msg).not.toContain("content area");
        expect(msg).not.toContain("this page");
      }
    });

    it("does not surface the browser's raw fetch error text", () => {
      expect(describeProviderFailure(failure({}), OLLAMA)).not.toContain("NetworkError");
    });

    it("shows only the origin: no path, credentials or query that might hold a secret", () => {
      const msg = describeProviderFailure(failure({}), {
        provider: "openai-compatible",
        baseUrl: "https://user:pa55@llm.example.com/secret/path?key=abc",
        modelId: "m",
      });
      expect(msg).toContain("https://llm.example.com");
      expect(msg).not.toContain("pa55");
      expect(msg).not.toContain("secret");
      expect(msg).not.toContain("abc");
    });

    it("falls back to the raw value when the base URL cannot be parsed", () => {
      const msg = describeProviderFailure(failure({}), { provider: "ollama", baseUrl: "not a url", modelId: "m" });
      expect(msg).toContain("not a url");
    });
  });

  describe("connection lost mid-reply (network, some text already received)", () => {
    it("says the connection dropped while replying rather than that the provider is unreachable", () => {
      const msg = describeProviderFailure(failure({ partialContent: "The article says" }), OLLAMA);
      expect(msg.toLowerCase()).toContain("lost");
      expect(msg).toContain("Ollama");
      expect(msg).toContain("Retry");
    });
  });

  describe("timeout", () => {
    it("says the provider stopped responding and hints the model may still be loading", () => {
      const msg = describeProviderFailure(failure({ reason: "timeout", detail: "No token received within 30000ms" }), OLLAMA);
      expect(msg).toContain("Ollama");
      expect(msg.toLowerCase()).toContain("loading");
      expect(msg).toContain("Retry");
    });
  });

  describe("HTTP errors from the provider", () => {
    const http = (statusCode: number) => failure({ reason: "non-2xx", statusCode, detail: `Server returned ${statusCode}` });

    it("401 and 403 point at the API key in Settings", () => {
      for (const code of [401, 403]) {
        const msg = describeProviderFailure(http(code), HOSTED);
        expect(msg).toContain(String(code));
        expect(msg).toContain("API key");
        expect(msg).toContain("Settings");
      }
    });

    it("404 points at the base URL and the model name", () => {
      const msg = describeProviderFailure(http(404), OLLAMA);
      expect(msg).toContain("404");
      expect(msg).toContain("llama3");
      expect(msg).toContain("Settings");
    });

    it("429 says the provider is rate limiting", () => {
      expect(describeProviderFailure(http(429), HOSTED).toLowerCase()).toContain("rate");
    });

    it("5xx says the provider had an internal error and keeps the status code", () => {
      const msg = describeProviderFailure(http(503), HOSTED);
      expect(msg).toContain("503");
      expect(msg.toLowerCase()).toContain("error");
    });

    it("any other status still names the provider and the status code", () => {
      const msg = describeProviderFailure(http(400), HOSTED);
      expect(msg).toContain("AI provider");
      expect(msg).toContain("400");
    });
  });

  describe("malformed response", () => {
    it("says the provider answered with something unreadable", () => {
      const msg = describeProviderFailure(failure({ reason: "malformed", detail: "Response body is null" }), HOSTED);
      expect(msg).toContain("AI provider");
      expect(msg.toLowerCase()).toContain("unexpected");
    });
  });

  it("an unknown model id is not echoed when it is empty", () => {
    const msg = describeProviderFailure(
      failure({ reason: "non-2xx", statusCode: 404, detail: "Server returned 404" }),
      { provider: "ollama", baseUrl: "http://localhost:11434", modelId: "" },
    );
    expect(msg).not.toContain('""');
  });
});
