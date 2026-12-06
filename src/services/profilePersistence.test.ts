import { beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@supabase/supabase-js";

const { from, maybeSingle, single, upsert, update, eq, select } = vi.hoisted(() => ({
  from: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(), upsert: vi.fn(),
  update: vi.fn(), eq: vi.fn(), select: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
import { loadAccountProfile, saveAccountProfile } from "./profilePersistence";

const user: User = { id: "student-id", email: "student@example.test", user_metadata: { full_name: "Student", school_name: "School" }, app_metadata: {}, aud: "authenticated", created_at: "2026-12-06T00:00:00Z" };
const row = { id: user.id, full_name: "Student", selected_subjects: [] };

beforeEach(() => {
  vi.resetAllMocks();
  const chain = { select, eq, maybeSingle, single, upsert, update };
  from.mockReturnValue(chain);
  select.mockReturnValue(chain);
  eq.mockReturnValue(chain);
  update.mockReturnValue(chain);
  maybeSingle.mockResolvedValue({ data: row, error: null });
  upsert.mockResolvedValue({ error: null });
  single.mockResolvedValue({ data: row, error: null });
});

describe("account profile persistence", () => {
  it("repairs a missing profile without replacing an existing account record", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(loadAccountProfile(user)).resolves.toEqual(row);
    expect(upsert).toHaveBeenCalledWith({ id: user.id, email: user.email, full_name: "Student", school_name: "School" }, { onConflict: "id", ignoreDuplicates: true });
    expect(eq).toHaveBeenCalledWith("id", user.id);
  });

  it("does not insert when a profile already exists", async () => {
    await loadAccountProfile(user);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("saves the selected subjects to the authenticated owner", async () => {
    const saved = { ...row, selected_subjects: ["mathematics", "biology"] };
    single.mockResolvedValue({ data: saved, error: null });
    await expect(saveAccountProfile(user, { selected_subjects: ["mathematics", "biology"] })).resolves.toEqual(saved);
    expect(update).toHaveBeenCalledWith({ selected_subjects: ["mathematics", "biology"] });
    expect(eq).toHaveBeenCalledWith("id", user.id);
    expect(single).toHaveBeenCalledOnce();
  });

  it("saves a changed name and returns the persisted value", async () => {
    single.mockResolvedValue({ data: { ...row, full_name: "New Name" }, error: null });
    const saved = await saveAccountProfile(user, { full_name: "New Name" });
    expect(saved.full_name).toBe("New Name");
    expect(update).toHaveBeenCalledWith({ full_name: "New Name" });
  });

  it("never reports success for a zero-row update", async () => {
    single.mockResolvedValue({ data: null, error: null });
    await expect(saveAccountProfile(user, { full_name: "New Name" })).rejects.toThrow("weren't saved");
  });

  it("shows database permission failures instead of claiming changes saved", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    upsert.mockResolvedValue({ error: { message: "new row violates row-level security policy" } });
    await expect(saveAccountProfile(user, { full_name: "New Name" })).rejects.toThrow("row-level security");
    expect(update).not.toHaveBeenCalled();
  });

  it("does not create a profile when the read itself failed", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "Network unavailable" } });
    await expect(loadAccountProfile(user)).rejects.toThrow("Network unavailable");
    expect(upsert).not.toHaveBeenCalled();
  });
});