import { describe, it, expect } from "vitest";
import { mergeSitePatterns } from "./pattern-merge";
import type { SitePattern } from "@shared/types";

const p = (id: string, selector = "article"): SitePattern => ({ id, source: "user", urlMatchPattern: `*://${id}.example.com/*`, contentSelector: selector });
const ids = (list: ReadonlyArray<SitePattern>) => list.map((x) => x.id);

describe("CF-6 mergeSitePatterns — Save Settings must not lose patterns saved elsewhere", () => {
  it("keeps a pattern the sidebar picker added after the page loaded", () => {
    const merged = mergeSitePatterns({ loaded: [p("a")], local: [p("a")], stored: [p("a"), p("b")] });
    expect(ids(merged)).toEqual(["a", "b"]);
  });

  it("takes the newer stored selector when the user did not touch that pattern here", () => {
    const merged = mergeSitePatterns({ loaded: [p("a", "article")], local: [p("a", "article")], stored: [p("a", ".post-body")] });
    expect(merged).toEqual([p("a", ".post-body")]);
  });

  it("keeps the user's own edit when they changed that pattern here", () => {
    const merged = mergeSitePatterns({ loaded: [p("a", "article")], local: [p("a", "main")], stored: [p("a", ".post-body")] });
    expect(merged).toEqual([p("a", "main")]);
  });

  it("honours a deletion made on the page (does not bring the pattern back)", () => {
    const merged = mergeSitePatterns({ loaded: [p("a"), p("b")], local: [p("a")], stored: [p("a"), p("b")] });
    expect(ids(merged)).toEqual(["a"]);
  });

  it("keeps a pattern added here that is not stored yet", () => {
    const merged = mergeSitePatterns({ loaded: [p("a")], local: [p("a"), p("c")], stored: [p("a")] });
    expect(ids(merged)).toEqual(["a", "c"]);
  });

  it("with nothing changed elsewhere, returns the local list unchanged", () => {
    const merged = mergeSitePatterns({ loaded: [p("a"), p("b")], local: [p("a"), p("b")], stored: [p("a"), p("b")] });
    expect(merged).toEqual([p("a"), p("b")]);
  });

  it("works from nothing: no stored settings yet", () => {
    expect(mergeSitePatterns({ loaded: [], local: [p("a")], stored: [] })).toEqual([p("a")]);
  });
});
