/**
 * Normalise Hindi (Devanagari) text for matching: no nukta, chandrabindu as anusvara, a half nasal
 * before a consonant of its own class as anusvara (चन्द्र = चंद्र, सम्बन्ध = संबंध), no joiners,
 * punctuation as spaces. Must stay identical to `norm_hi` in pipeline/build_sql.py
 * (both are tested against hindi.fixtures.json).
 */
export function normaliseHi(s: string): string {
  return s
    .normalize("NFD")
    .replace(/़/g, "")
    .normalize("NFC")
    .replace(/ँ/g, "ं")
    .replace(/ङ्(?=[क-ङ])|ञ्(?=[च-ञ])|ण्(?=[ट-ण])|न्(?=[त-न])|म्(?=[प-म])/g, "ं")
    .replace(/[‌‍]/g, "")
    .replace(/[^ऀ-ॣ०-ॿ0-9]+/g, " ")
    .trim();
}

const LETTER = /[अ-हॠॡ]/;

/**
 * Shard key for Hindi search: the first two letters (consonants or vowels), keeping a virama that
 * joins them, so प्र and पर are different shards. Empty until two letters have been typed.
 */
export function hiKey(normalised: string): string {
  let out = "";
  let letters = 0;
  for (const ch of normalised) {
    if (ch === "्") {
      if (letters === 1 && !out.endsWith("्")) out += ch;
      continue;
    }
    if (!LETTER.test(ch)) continue;
    if (letters === 2) break;
    out += ch;
    letters++;
  }
  return letters === 2 ? out : "";
}

/** True when the text has any Devanagari, i.e. the user is searching in Hindi. */
export const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s);
