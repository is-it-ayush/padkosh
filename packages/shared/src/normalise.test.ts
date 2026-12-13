import { describe, expect, it } from "vitest";
import { normalise, prefix2 } from "./normalise";

describe("normalise", () => {
  it("lowercases and strips punctuation", () => {
    expect(normalise("  Bar-code Reader! ")).toBe("bar code reader");
  });
  it("applies NFKC", () => {
    expect(normalise("ﬁle")).toBe("file");
  });
  it("matches the pipeline for brackets", () => {
    expect(normalise("delivery (rhetorical)")).toBe("delivery rhetorical");
  });
});

describe("prefix2", () => {
  it("ignores spaces", () => {
    expect(prefix2("a b")).toBe("ab");
    expect(prefix2("x")).toBe("x");
  });
});
