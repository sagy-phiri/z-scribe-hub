import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface AdminAccess {
  loading: boolean;
  isSuperAdmin: boolean;
  permissions: Set<string>;
  hasPermission: (key: string) => boolean;
  canSeeAdminMenu: boolean;
}

/**
 * Admin access is sourced ENTIRELY from the `user_roles` and `user_permissions` tables.
 * There is no hardcoded email fallback — grant access via the Users & Roles admin page,
 * or rely on the `auto_grant_super_admin` DB trigger for designated emails on first sign-up.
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
      setIsSuperAdmin(roleSet.has("super_admin") || roleSet.has("admin"));
      setPermissions(new Set((perms ?? []).map((p: any) => p.permission_key)));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user, authLoading]);

  const hasPermission = (key: string) => isSuperAdmin || permissions.has(key);
  const canSeeAdminMenu = isSuperAdmin || permissions.size > 0;

  return { loading, isSuperAdmin, permissions, hasPermission, canSeeAdminMenu };
};
