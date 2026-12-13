import { describe, expect, it } from "vitest";
import { englishSoundKey, romanisable, romanKey, romanKeyLatin, romanShard, soundSkeleton } from "./roman";

// [typed in English letters, Hindi term]: each pair must get the same key.
const SAME: [string, string][] = [
  ["bal", "बल"],
  ["bala", "बल"],
  ["samikaran", "समीकरण"],
  ["sameekaran", "समीकरण"],
  ["kalan vidhi", "कलन विधि"],
  ["upgrah", "उपग्रह"],
  ["upagraha", "उपग्रह"],
  ["anu", "अणु"],
  ["parikalpana", "परिकल्पना"],
  ["gurutv", "गुरुत्व"],
  ["gurutva", "गुरुत्व"],
  ["sambandh", "संबंध"],
  ["sambandh", "सम्बन्ध"],
  ["kshetra", "क्षेत्र"],
  ["gyan", "ज्ञान"],
  ["utprerak", "उत्प्रेरक"],
  ["jeevanu", "जीवाणु"],
];

describe("romanised search keys", () => {
  it.each(SAME)("%s ~ %s", (typed, hi) => {
    expect(romanKeyLatin(typed)).toBe(romanKey(hi, "hi"));
  });
  it("covers other Brahmic scripts through the shared layout", () => {
    expect(romanKey("বল", "bn")).toBe(romanKey("बल", "hi"));
    expect(romanKey("બળ", "gu")).toBe("bl");
  });
  it("has no key for scripts without a table", () => {
    expect(romanisable("ur")).toBe(false);
    expect(romanKey("قوت", "ur")).toBe("");
  });
  it("shards on two letters", () => {
    expect(romanShard("b")).toBe("");
    expect(romanShard("b l")).toBe("bl");
  });
});

describe("englishSoundKey", () => {
  it.each([
    ["structure", "स्ट्रक्चर"],
    ["temperature", "टेम्परेचर"],
    ["catalyst", "कैटलिस्ट"],
    ["operating", "ऑपरेटिंग"],
  ])("%s sounds like %s", (en, hi) => expect(soundSkeleton(englishSoundKey(en))).toBe(soundSkeleton(romanKey(hi, "hi"))));
});
