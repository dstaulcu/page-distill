/**
 * Turns an AI-provider failure into a message that says what actually went
 * wrong (CF-3.3).
 *
 * The streaming client reports the browser's raw text — for a refused
 * connection that is just "NetworkError when attempting to fetch resource.",
 * which reads like a problem with the page. These messages name the provider
 * (and, for Ollama, the likely cause: it is not running) and say what to do.
 * The raw detail is still logged by the streaming client and the controller.
 */

import type { AiProvider } from "@shared/types";
import type { StreamChatCompletionResult } from "./streaming-client";

export interface ProviderTarget {
  readonly provider: AiProvider;
  readonly baseUrl: string;
  readonly modelId: string;
}

type ProviderFailure = Extract<StreamChatCompletionResult, { ok: false }>;

/**
 * Where the provider lives, for display: origin only, so a path, query string
 * or credentials in the base URL are never shown. Unparseable values are shown
 * as typed (the user needs to see what is wrong).
 */
function describeEndpoint(baseUrl: string): string {
  try {
    return new URL(baseUrl).origin;
  } catch {
    return baseUrl;
  }
}

export function describeProviderFailure(failure: ProviderFailure, target: ProviderTarget): string {
  const where = describeEndpoint(target.baseUrl);
  const isOllama = target.provider === "ollama";
  const subject = isOllama ? `Ollama at ${where}` : `the AI provider at ${where}`;
  const Subject = isOllama ? `Ollama at ${where}` : `The AI provider at ${where}`;

  switch (failure.reason) {
    case "network":
      if (failure.partialContent.length > 0) {
        return `The connection to ${subject} was lost while it was replying. ${
          isOllama ? "Check that Ollama is still running, then press Retry." : "Check your network connection, then press Retry."
        }`;
      }
      return isOllama
        ? `Couldn't reach ${subject}. Make sure Ollama is running, then press Retry.`
        : `Couldn't reach ${subject}. Check the base URL in Settings and your network connection, then press Retry.`;

    case "timeout":
      return `${Subject} stopped responding. ${
        isOllama ? "Ollama may still be loading the model — wait a moment, then press Retry." : "It may be busy or loading the model — wait a moment, then press Retry."
      }`;

    case "non-2xx": {
      const status = failure.statusCode;
      if (status === 401 || status === 403) {
        return `${Subject} rejected the request (${status}). Check the API key in Settings.`;
      }
      if (status === 404) {
        const model = target.modelId ? ` and that the model "${target.modelId}" exists` : "";
        return `${Subject} answered 404 (not found). Check the base URL${model} in Settings.`;
      }
      if (status === 429) {
        return `${Subject} is rate limiting requests (429). Wait a moment, then press Retry.`;
      }
      if (status !== undefined && status >= 500) {
        return `${Subject} reported an internal error (${status}). Press Retry, or check the provider's status.`;
      }
      return `${Subject} answered with an error (${status ?? "unknown status"}).`;
    }

    case "malformed":
      return `${Subject} sent an unexpected response that could not be read.`;

    default:
      // "aborted" is handled by the controller before this is called; keep the
      // client's own wording rather than inventing one.
      return failure.detail;
  }
}
