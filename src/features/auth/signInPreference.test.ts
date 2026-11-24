import { beforeEach, describe, expect, it } from "vitest";
import {
  clearLastSignInEmail,
  getLastSignInEmail,
  getPreferredSignInMethod,
  rememberSignInEmail,
  savePreferredSignInMethod,
} from "./signInPreference";

describe("sign-in preferences", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to password until a method is selected", () => {
    expect(getPreferredSignInMethod()).toBe("password");
  });

  it("normalizes email addresses and keeps preferences per account", () => {
    savePreferredSignInMethod(" Student@Example.com ", "pin");
    savePreferredSignInMethod("other@example.com", "passkey");

    expect(getPreferredSignInMethod("student@example.com")).toBe("pin");
    expect(getPreferredSignInMethod("other@example.com")).toBe("passkey");
  });

  it("remembers and clears the last sign-in email", () => {
    rememberSignInEmail(" Student@Example.com ");

    expect(getLastSignInEmail()).toBe("student@example.com");
    clearLastSignInEmail();
    expect(getLastSignInEmail()).toBe("");
  });
});
