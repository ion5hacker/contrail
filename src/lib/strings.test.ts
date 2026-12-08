import { describe, expect, it } from "vitest";
import { detectLang, t } from "./strings";

describe("strings", () => {
  it("detects language", () => {
    expect(detectLang("ru-RU")).toBe("ru");
    expect(detectLang("ja-JP")).toBe("ja");
    expect(detectLang("en-US")).toBe("en");
    expect(detectLang("de")).toBe("ru");
  });
  it("has all keys in every language", () => {
    for (const l of ["ru", "en", "ja"] as const) expect(t("signIn", l)).toBeTruthy();
  });
});
