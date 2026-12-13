import { describe, expect, it } from "vitest";
import type { ShardRow } from "@padkosh/shared";
import { Engine, foldSpelling } from "./engine";

const rows: ShardRow[] = [
  [1, "algorithm theory", ["एल्गोरिथ्म सिद्धांत"], 1],
  [2, "algorithm", ["कलन विधि"], 1],
  [3, "algorithmic language", ["कलनविधीय भाषा"], 2],
  [4, "Algorithm", ["एल्गोरिथ्म"], 2],
  [5, "alias", ["उपनाम"], 1],
];

describe("Engine", () => {
  const e = new Engine();
  e.addShard("al", rows);

  it("ranks exact matches first", () => {
    const hits = e.search("algorithm");
    expect(hits.slice(0, 2).map((h) => h.id).sort()).toEqual([2, 4]);
    expect(hits[0]!.exact).toBe(true);
  });

  it("matches by prefix", () => {
    expect(e.search("algor").map((h) => h.id)).toContain(3);
  });

  it("tolerates a typo in longer words", () => {
    expect(e.search("algoritm").map((h) => h.id)).toContain(2);
  });

  it("filters by domain", () => {
    expect(e.search("algorithm", { domains: new Set([2]) }).every((h) => h.domainId === 2)).toBe(true);
  });

  it("ignores queries under two characters", () => {
    expect(e.search("a")).toEqual([]);
  });

  it("does not index a shard twice", () => {
    e.addShard("al", rows);
    expect(e.search("alias")).toHaveLength(1);
  });
});

describe("foldSpelling", () => {
  it.each([
    ["magnetization", "magnetisation"],
    ["ionized gas", "ionised gas"],
    ["analyze", "analyse"],
    ["color filter", "colour filter"],
    ["behavior", "behaviour"],
    ["center of mass", "centre of mass"],
  ])("%s = %s", (a, b) => expect(foldSpelling(a)).toBe(foldSpelling(b)));
  it.each(["size", "prize", "seize", "four hours", "flour", "metre", "wise"])("leaves %s alone", (w) =>
    expect(foldSpelling(w)).toBe(w),
  );
});

describe("Engine spellings", () => {
  const e = new Engine();
  e.addShard("ma", [
    [10, "martitization", ["मार्टाइटी भवन"], 1],
    [11, "magnetisation", ["चुंबकन"], 1],
  ]);
  it("finds the British spelling from the American one", () => {
    const hits = e.search("magnetization");
    expect(hits[0]!.id).toBe(11);
    expect(hits[0]!.exact).toBe(true);
  });
});
