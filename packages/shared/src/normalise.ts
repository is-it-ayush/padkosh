/**
 * Normalise an English query or headword for matching.
 * Must stay identical to `norm_en` in pipeline/build_sql.py.
 */
export function normalise(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Shard key: first two non-space characters of the normalised string. */
export function prefix2(normalised: string): string {
  return normalised.replace(/ /g, "").slice(0, 2);
}
