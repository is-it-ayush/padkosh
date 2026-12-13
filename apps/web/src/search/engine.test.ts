import { describe, expect, it } from "vitest";
import type { ShardRow } from "@viswakosh/shared";
import { Engine } from "./engine";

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
