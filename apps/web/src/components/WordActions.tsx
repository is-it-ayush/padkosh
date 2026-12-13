import { useEffect, useState } from "react";

/** A voice for the language, if the browser has one (they load late, so this listens for them). */
function useVoice(lang: string): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const pick = () =>
      setVoice(
        speechSynthesis.getVoices().find((v) => v.lang.toLowerCase() === `${lang}-in`) ??
          speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ??
          null,
      );
    pick();
    speechSynthesis.addEventListener("voiceschanged", pick);
    return () => speechSynthesis.removeEventListener("voiceschanged", pick);
  }, [lang]);
  return voice;
}

const button = "label border border-rule px-2.5 py-1.5 transition-colors duration-150 hover:bg-ink hover:text-paper";

/** Copy the term, and hear it when the browser has a voice for the language. */
export function WordActions({ text, lang }: { text: string; lang: string }) {
  const voice = useVoice(lang);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => undefined,
    );
  };
  const say = () => {
    if (!voice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.9;
    speechSynthesis.speak(u);
  };

  return (
    <span className="flex flex-wrap gap-2">
      <button type="button" onClick={copy} className={button} aria-live="polite">
        {copied ? "Copied ✓" : "Copy"}
      </button>
      {voice && (
        <button type="button" onClick={say} className={button}>
          Listen ▶
        </button>
      )}
    </span>
  );
}
