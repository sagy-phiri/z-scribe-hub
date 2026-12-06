import { useState, useEffect, useCallback, useRef } from "react";
import { loadAccountProfile } from "@/services/profilePersistence";
import { useAuth } from "@/hooks/useAuth";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  school_name: string;
  selected_subjects: string[];
  avatar_url: string | null;
  learning_style: string;
  why_category: string | null;
  why_statement: string | null;
  vibe_interests: string[];
  pilot_mode: boolean;
}

export const useProfile = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestVersion = useRef(0);

  const loadProfile = useCallback(async () => {
    const version = ++requestVersion.current;
    if (!user) {
      setProfile(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await loadAccountProfile(user);
      if (version !== requestVersion.current) return;
      setProfile({
        id: data.id,
        full_name: data.full_name,
        email: data.email,
        school_name: (data as any).school_name || "",
        selected_subjects: (data as any).selected_subjects || [],
        avatar_url: data.avatar_url,
        learning_style: (data as any).learning_style || "mixed",
        why_category: (data as any).why_category ?? null,
        why_statement: (data as any).why_statement ?? null,
        vibe_interests: (data as any).vibe_interests || [],
        pilot_mode: (data as any).pilot_mode === true,
      });
    } catch (err) {
      if (version !== requestVersion.current) return;
      setProfile(null);
      setError(err instanceof Error ? err.message : "Couldn't load your profile. Please try again.");
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setProfile(null);
    void loadProfile();
    return () => { requestVersion.current += 1; };
  }, [loadProfile]);

  const needsOnboarding = profile && profile.selected_subjects.length === 0;

  return { profile, loading, error, needsOnboarding, refetch: loadProfile };
};
