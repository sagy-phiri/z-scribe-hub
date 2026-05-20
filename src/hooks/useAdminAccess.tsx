import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const SUPER_ADMIN_EMAIL = "saggyphiri@outlook.com";

export interface AdminAccess {
  loading: boolean;
  isSuperAdmin: boolean;
  permissions: Set<string>;
  hasPermission: (key: string) => boolean;
  canSeeAdminMenu: boolean;
}

export const useAdminAccess = (): AdminAccess => {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());

  const emailIsSuper = (user?.email || "").toLowerCase() === SUPER_ADMIN_EMAIL;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setIsSuperAdmin(false);
      setPermissions(new Set());
      setLoading(false);
      return;
    }
    // Hardcoded fallback — always treat saggyPhiri@outlook.com as super admin
    if (emailIsSuper) {
      setIsSuperAdmin(true);
    }
    let alive = true;
    (async () => {
      const [{ data: roles }, { data: perms }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("user_permissions").select("permission_key").eq("user_id", user.id).eq("active", true),
      ]);
      if (!alive) return;
      const roleSet = new Set((roles ?? []).map((r: any) => r.role));
      setIsSuperAdmin(emailIsSuper || roleSet.has("super_admin") || roleSet.has("admin"));
      setPermissions(new Set((perms ?? []).map((p: any) => p.permission_key)));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user, authLoading, emailIsSuper]);

  const hasPermission = (key: string) => emailIsSuper || isSuperAdmin || permissions.has(key);
  const canSeeAdminMenu = emailIsSuper || isSuperAdmin || permissions.size > 0;

  return { loading, isSuperAdmin: emailIsSuper || isSuperAdmin, permissions, hasPermission, canSeeAdminMenu };
};
