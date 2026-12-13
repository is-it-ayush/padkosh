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
}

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
}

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
  /** Shared normalised tokens with the centre term. */
  shared: string[];
}

export interface TermResponse {
  term: TermDetail;
  neighbours: Neighbour[];
}
