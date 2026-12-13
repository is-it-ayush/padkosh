// Links that open X's compose box with the text filled in. Nothing is posted until the person does it.
export const HANDLE = "is_it_ayush";
export const SITE = "https://www.padkosh.in";
export const REPO = "https://github.com/is-it-ayush/padkosh";

const intent = (params: Record<string, string>) => `https://x.com/intent/tweet?${new URLSearchParams(params)}`;

/** A post addressed to me. */
export const tweetMe = intent({ text: `@${HANDLE} ` });

/** A post sharing the site. */
export const tweetShare = intent({
  text: "Padkosh: the real Hindi term for a technical word, not a transliteration. algorithm → कलन विधि, not एल्गोरिदम.",
  url: SITE,
  via: HANDLE,
});
