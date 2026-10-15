import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const DESIGNATED_OWNER_EMAIL = "saggyphiri@outlook.com";

export interface AdminAccess {
  loading: boolean;
  isSuperAdmin: boolean;
  permissions: Set<string>;
  hasPermission: (key: string) => boolean;
  canSeeAdminMenu: boolean;
}

/**
 * The designated owner account is recognized immediately in the UI while the database
 * function remains the authority for protected reads and writes.
 */
export const useAdminAccess = (): AdminAccess => {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setIsSuperAdmin(false);
      setPermissions(new Set());
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    (async () => {
      const [{ data: roles }, { data: perms }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("user_permissions").select("permission_key").eq("user_id", user.id).eq("active", true),
      ]);
      if (!alive) return;
      const roleSet = new Set((roles ?? []).map((r: any) => r.role));
      const isDesignatedOwner = user.email?.toLowerCase().trim() === DESIGNATED_OWNER_EMAIL.toLowerCase();
      setIsSuperAdmin(isDesignatedOwner || roleSet.has("super_admin") || roleSet.has("admin"));
      setPermissions(new Set((perms ?? []).map((p: any) => p.permission_key)));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user, authLoading]);

  const hasPermission = (key: string) => isSuperAdmin || permissions.has(key);
  const canSeeAdminMenu = isSuperAdmin || permissions.size > 0;

  return { loading, isSuperAdmin, permissions, hasPermission, canSeeAdminMenu };
};
