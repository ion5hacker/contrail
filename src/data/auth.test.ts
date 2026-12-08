import { describe, expect, it } from "vitest";
import { errorKey } from "./auth";

describe("errorKey", () => {
  it("maps supabase errors", () => {
    expect(errorKey({ code: "invalid_credentials" })).toBe("errInvalid");
    expect(errorKey({ message: "User already registered" })).toBe("errExists");
    expect(errorKey({ code: "weak_password" })).toBe("errWeak");
    expect(errorKey({ code: "signup_disabled" })).toBe("errClosed");
    expect(errorKey({ message: "Failed to fetch" })).toBe("errNetwork");
    expect(errorKey(null)).toBe("errGeneric");
  });
});
