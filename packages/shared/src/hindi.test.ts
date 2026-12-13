import { describe, expect, it } from "vitest";
import fixtures from "./hindi.fixtures.json";
import { hiKey, isDevanagari, normaliseHi } from "./hindi";

describe("Hindi matching (shared fixtures with the pipeline)", () => {
  it.each(fixtures as [string, string, string][])("%s", (raw, norm, key) => {
    expect(normaliseHi(raw)).toBe(norm);
    expect(hiKey(norm)).toBe(key);
  });
  it("detects Devanagari", () => {
    expect(isDevanagari("algorithm")).toBe(false);
    expect(isDevanagari("कलन")).toBe(true);
  });
});
