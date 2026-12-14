export interface Language {
  code: string;
  name: string;
  native: string;
  script: string;
  /** Number of terms with at least one translation in this language. */
  terms: number;
}

export interface Domain {
  id: number;
  slug: string;
  nameEn: string;
  nameHi: string;
  terms: number;
  /** Science and technology come first in lists and ranking. */
  field: Field;
}

export type Field = "science" | "technology" | "humanities";
export const FIELDS: { id: Field; name: string }[] = [
  { id: "science", name: "Science" },
  { id: "technology", name: "Technology" },
  { id: "humanities", name: "Humanities and administration" },
];

export interface Meta {
  dataVersion: string;
  languages: Language[];
  domains: Domain[];
  totals: { terms: number; translations: number };
}

/** Compact shard row: [termId, english, translations, domainId]. */
export type ShardRow = [number, string, string[], number];

export interface Shard {
  lang: string;
  prefix: string;
  rows: ShardRow[];
}

export interface Translation {
  lang: string;
  text: string;
  source: { slug: string; title: string; url: string };
  page: string | null;
  /** The archive.org viewer open at the scanned page this came from. */
  scan: string | null;
  /** From a volume whose OCR is noticeably rough, so worth checking against the scan. */
  noisy: boolean;
  /** This reading may be wrong (see pipeline/schema/0005_check_text.sql); the text is as read. */
  doubt: Doubt | null;
}

export type Doubt = "letters" | "longer" | "signs";

export interface TermDetail {
  id: number;
  en: string;
  domain: Domain;
  translations: Translation[];
}

export interface Neighbour {
  id: number;
  en: string;
  text: string | null;
  domainId: number;
  /** Shared normalised English tokens with the centre term. */
  shared: string[];
  /** Shared Hindi words with the centre term's translations. */
  sharedHi: string[];
}

/** The same English headword in another subject. */
export interface Sense {
  id: number;
  domain: { slug: string; nameEn: string; nameHi: string };
  texts: string[];
}

export interface TermResponse {
  term: TermDetail;
  /** Same headword in other subjects, often with a different Hindi term. */
  senses: Sense[];
  neighbours: Neighbour[];
}

/** One page of a subject's terms starting with a letter. Rows are [termId, english, firstTranslation]. */
export interface Browse {
  domain: Domain;
  letter: string;
  page: number;
  pages: number;
  /** Terms per first letter in this subject; "#" covers digits. */
  letters: [string, number][];
  rows: [number, string, string | null][];
}

/** A term picked for the home page. */
export interface PickedTerm {
  id: number;
  en: string;
  text: string;
  domain: { slug: string; nameEn: string };
}

/** A word in checked text that looks like English spelled out (or written in English letters). */
export interface CheckMatch {
  /** The word as it appears in the text. */
  word: string;
  /** "sound": English spelled out in the script; "english": an English headword as is. */
  kind: "sound" | "english";
  en: string;
  /** The term to link to. */
  id: number;
  domain: string;
  /** CSTT's terms for it, exactly as published (several subjects may differ). */
  terms: string[];
}

export interface CheckResponse {
  lang: string;
  matches: CheckMatch[];
}
