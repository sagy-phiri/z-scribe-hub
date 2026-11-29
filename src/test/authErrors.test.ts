import { describe, expect, it } from "vitest";
import { friendlyAuthError } from "@/features/auth/authErrors";

describe("friendlyAuthError", () => {
  it("explains invalid email/password credentials", () => {
    expect(friendlyAuthError("Invalid login credentials"))
      .toContain("email or password");
  });

  it("asks users to verify an unconfirmed email", () => {
    expect(friendlyAuthError("Email not confirmed"))
      .toContain("verify your email");
  });

  it("identifies disabled OAuth providers and offers email sign-in", () => {
    expect(friendlyAuthError("Unsupported provider: provider is not enabled", "azure"))
      .toContain("Microsoft sign-in isn't configured in Supabase");
  });
});
