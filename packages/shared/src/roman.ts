/**
 * Search Indian-language terms by typing them in English letters: "bal", "bala" and "baal" all find बल.
 *
 * Both sides become a loose "sound key": aspiration, vowel length, retroflex/dental and the three
 * sibilants are folded together, and the short "a" (which people add or skip at random) is dropped
 * except at the start of a word. The key is for finding, never for showing.
 *
 * All Brahmic Unicode blocks share one layout (from ISCII), so one table covers Devanagari, Bengali,
 * Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam. A language in another script
 * (Urdu, Kashmiri, Santali, Meitei) has no key until it gets its own table.
 */

/** Start of each language's Unicode block. */
const BLOCK: Record<string, number> = {
  hi: 0x900, mr: 0x900, ne: 0x900, sa: 0x900, mai: 0x900, doi: 0x900, brx: 0x900, gom: 0x900,
  bn: 0x980, as: 0x980,
  pa: 0xa00,
  gu: 0xa80,
  or: 0xb00,
  ta: 0xb80,
  te: 0xc00,
  kn: 0xc80,
  ml: 0xd00,
};

/** Languages whose terms can be found by typing in English letters. */
export const romanisable = (lang: string) => lang in BLOCK;

// Offsets within a block. Consonants 0x15–0x39, folded: kh→k, ṭ→t, ś/ṣ→s and so on.
const CONS = "kkggnccjjnttddnttddnnppbbmyrrlllvsssh";
// Independent vowels 0x05–0x14 and vowel signs 0x3E–0x4C, folded: ā→a, ī→i, ai→e, au→o.
const VOWEL: Record<number, string> = {
  0x05: "a", 0x06: "a", 0x07: "i", 0x08: "i", 0x09: "u", 0x0a: "u", 0x0b: "ri", 0x0c: "li",
  0x0d: "e", 0x0e: "e", 0x0f: "e", 0x10: "e", 0x11: "o", 0x12: "o", 0x13: "o", 0x14: "o",
  0x60: "ri", 0x61: "li",
};
const SIGN: Record<number, string> = {
  0x3e: "a", 0x3f: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri", 0x44: "ri", 0x45: "e", 0x46: "e",
  0x47: "e", 0x48: "e", 0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "o", 0x62: "li", 0x63: "li",
};

/** The steps both sides share, on lowercase Latin letters and spaces. */
function fold(s: string): string {
  return s
    .replace(/ph|f/g, "p")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/jn/g, "gy") // ज्ञ is said and typed "gy"
    .replace(/ch/g, "c")
    .replace(/sh/g, "s")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ai/g, "e")
    .replace(/au/g, "o")
    .replace(/ou/g, "o")
    .replace(/m(?=[pb])/g, "n") // अनुस्वार before p/b is written m or n
    .split(" ")
    .map((w) => (w[0] ?? "") + w.slice(1).replace(/a/g, ""))
    .join(" ")
    .replace(/([^aeiou\s])h/g, "$1") // aspiration (kh, th, bh) and h after a dropped "a"
    .replace(/(.)\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Sound key of what someone typed in English letters. */
export function romanKeyLatin(typed: string): string {
  return fold(
    typed
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " "),
  );
}

/** Sound key of a term in an Indian script; "" for a language without a table. */
export function romanKey(text: string, lang: string): string {
  const base = BLOCK[lang];
  if (base === undefined) return "";
  let out = "";
  let start = true;
  for (const ch of text.normalize("NFD")) {
    const o = ch.codePointAt(0)! - base;
    if (o < 0 || o > 0x7f) {
      // anything outside the block (spaces, hyphens, Latin) ends a word
      if (!start) out += " ";
      start = true;
      continue;
    }
    let add = "";
    if (o >= 0x15 && o <= 0x39) add = CONS[o - 0x15]!;
    else if (o >= 0x58 && o <= 0x5f) add = "kkgjddpy"[o - 0x58]!;
    else if (VOWEL[o]) add = VOWEL[o]!;
    else if (SIGN[o]) add = SIGN[o]!;
    else if (o === 0x01 || o === 0x02) add = "n";
    else if (o >= 0x66 && o <= 0x6f) add = String(o - 0x66);
    if (!add) continue; // virama, nukta, visarga, avagraha, accents
    out += add;
    start = false;
  }
  return fold(out);
}

/** Shard key: the first two letters of the sound key, ignoring spaces. Empty until there are two. */
export function romanShard(key: string): string {
  const k = key.replace(/ /g, "").slice(0, 2);
  return k.length === 2 ? k : "";
}

/**
 * Sound key of an English word as it is said, so it can be compared with the same word spelled out
 * in an Indian script ("catalyst" and कैटलिस्ट). Rough English spelling rules, then romanKeyLatin.
 */
export function englishSoundKey(en: string): string {
  return romanKeyLatin(
    en
      .toLowerCase()
      .replace(/[ts]ion\b/g, "shan")
      .replace(/ck/g, "k")
      .replace(/c(?=[eiy])/g, "s")
      .replace(/c/g, "k")
      .replace(/ture\b/g, "char") // structure, temperature
      .replace(/qu/g, "kv")
      .replace(/y/g, "i")
      .replace(/gh/g, "g")
      .replace(/([^aeiou])e\b/g, "$1"), // silent final e
  );
}

/** Consonants only, with voicing folded (t/d, k/g, p/b, c/j): the coarse key both sides are looked up by. */
export function soundSkeleton(key: string): string {
  return key
    .replace(/[aeiouy ]/g, "")
    .replace(/d/g, "t")
    .replace(/g/g, "k")
    .replace(/b/g, "p")
    .replace(/j/g, "c")
    .replace(/(.)\1+/g, "$1");
}
