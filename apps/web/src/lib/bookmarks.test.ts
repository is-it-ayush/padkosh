import { describe, expect, it } from "vitest";
import { toCsv } from "./bookmarks";

const b = (en: string, text: string | null = "पद") => ({ id: 1, en, text, domain: "Physics", at: 0 });

describe("toCsv", () => {
  it("quotes commas and quotes", () => {
    expect(toCsv([b('a, "b"')], "https://x").split("\r\n")[1]).toBe('"a, ""b""",पद,Physics,https://x/term/1');
  });
  it("stops spreadsheet formulas", () => {
    const line = toCsv([b("=HYPERLINK(1)"), b("-ion", "+1"), b("@x")], "https://x").split("\r\n");
    expect(line[1]!.startsWith("'=HYPERLINK")).toBe(true);
    expect(line[2]!.startsWith("'-ion,'+1,")).toBe(true);
    expect(line[3]!.startsWith("'@x,")).toBe(true);
  });
});
