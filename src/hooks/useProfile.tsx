import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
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

  useEffect(() => {
    if (user) loadProfile();
    else {
      setProfile(null);
      setLoading(false);
    }
  }, [user]);

  const loadProfile = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    
    if (data) {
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
    }
    setLoading(false);
  };

  const needsOnboarding = profile && profile.selected_subjects.length === 0;

  return { profile, loading, needsOnboarding, refetch: loadProfile };
};
