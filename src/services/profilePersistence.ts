import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type ProfilePatch = {
  full_name?: string;
  school_name?: string | null;
  selected_subjects?: string[];
  learning_style?: string;
  why_category?: string | null;
  why_statement?: string | null;
  vibe_interests?: string[];
};

function fail(error: { message: string } | null) {
  if (error) throw new Error(`Couldn't save or load your profile: ${error.message}`);
}

/** Repair a missing account profile without overwriting an existing one. */
export async function loadAccountProfile(user: User) {
  const result = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  fail(result.error);
  if (result.data) return result.data;

  const created = await supabase.from("profiles").upsert({
    id: user.id,
    email: user.email || "",
    full_name: typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "",
    school_name: typeof user.user_metadata?.school_name === "string" ? user.user_metadata.school_name : "",
  }, { onConflict: "id", ignoreDuplicates: true });
  fail(created.error);

  const restored = await supabase.from("profiles").select("*").eq("id", user.id).single();
  fail(restored.error);
  if (!restored.data) throw new Error("Your profile couldn't be created. Please try again.");
  return restored.data;
}

export async function saveAccountProfile(user: User, patch: ProfilePatch) {
  await loadAccountProfile(user);
  const saved = await supabase.from("profiles").update(patch).eq("id", user.id).select("*").single();
  fail(saved.error);
  if (!saved.data || saved.data.id !== user.id) {
    throw new Error("Your changes weren't saved. Please try again.");
  }
  return saved.data;
}