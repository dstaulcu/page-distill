/**
 * Model list for the Settings page (CF-5.3, CF-5.4).
 *
 * Asks `<baseUrl>/v1/models`. Lives in the background so it can use the SAVED
 * API key when none was typed — the Settings page never holds the key (it only
 * has an opaque reference), and a hosted service answers 401 without it.
 */

import type { Settings } from "@shared/types";
import type { SecureStore } from "@background/secure-store";
import { resolveApiKey } from "@background/credentials";

export type ListModelsResult =
  | { readonly ok: true; readonly models: ReadonlyArray<string> }
  | {
      readonly ok: false;
      readonly reason: "network" | "timeout" | "non-2xx" | "malformed";
      readonly statusCode?: number;
      readonly detail: string;
    };

export interface ModelsService {
  /** `apiKey` is what the user typed into the form ("" when nothing was typed). */
  list(req: { readonly baseUrl: string; readonly apiKey: string }): Promise<ListModelsResult>;
}

export interface CreateModelsServiceOptions {
  readonly getSettings: () => Promise<Settings>;
  readonly secureStore: SecureStore;
  readonly fetch?: typeof globalThis.fetch;
  /** Default: 5 000 ms. */
  readonly timeoutMs?: number;
}

export function createModelsService(opts: CreateModelsServiceOptions): ModelsService {
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 5_000;

  return {
    async list(req): Promise<ListModelsResult> {
      const settings = await opts.getSettings();
      const key = await resolveApiKey({ settings, secureStore: opts.secureStore, override: req.apiKey });
      const endpoint = req.baseUrl.replace(/\/+$/, "") + "/v1/models";

      let response: Response;
      try {
        response = await fetchFn(endpoint, {
          method: "GET",
          headers: key ? { Authorization: `Bearer ${key}` } : {},
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "TimeoutError") {
          return { ok: false, reason: "timeout", detail: `No answer within ${timeoutMs}ms` };
        }
        return { ok: false, reason: "network", detail: err instanceof Error ? err.message : "Network error" };
      }

      if (!response.ok) {
        return { ok: false, reason: "non-2xx", statusCode: response.status, detail: `Server returned ${response.status}` };
      }

      let json: unknown;
      try {
        json = await response.json();
      } catch {
        return { ok: false, reason: "malformed", detail: "The reply was not JSON" };
      }

      const data = (json as { data?: unknown } | null)?.data;
      if (!Array.isArray(data)) {
        return { ok: false, reason: "malformed", detail: "The reply had no model list" };
      }
      const ids = data
        .map((m) => (m as { id?: unknown } | null)?.id)
        .filter((id): id is string => typeof id === "string");
      return { ok: true, models: [...ids].sort((a, b) => a.localeCompare(b)) };
    },
  };
}
