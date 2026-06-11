import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Search, UserPlus, Shield, Crown, ShieldCheck } from "lucide-react";

type AppRole = "super_admin" | "admin";
const MANAGEABLE_ROLES: AppRole[] = ["super_admin", "admin"];


const ALL_PERMISSIONS = [
  "admin_dashboard.view",
  "summary_studio.view", "summary_studio.edit", "summary_studio.generate", "summary_studio.approve", "summary_studio.publish",
  "questions_studio.view", "questions_studio.edit", "questions_studio.generate", "questions_studio.approve", "questions_studio.publish",
  "visuals_studio.view", "visuals_studio.edit", "visuals_studio.generate", "visuals_studio.approve", "visuals_studio.publish",
  "quotes_studio.view", "quotes_studio.edit", "quotes_studio.generate", "quotes_studio.approve", "quotes_studio.publish",
  "videos_manager.view", "videos_manager.edit", "videos_manager.approve", "videos_manager.publish",
  "subject_builder.view", "subject_builder.generate", "subject_builder.publish",
  "batch_generation.view", "batch_generation.run",
  "users_roles.view", "users_roles.edit",
  "ai_settings.view", "ai_settings.edit",
  "analytics.view", "activity_logs.view",
  "app_content_settings.edit",
];

const UsersRoles = () => {
  const { isSuperAdmin, loading } = useAdminAccess();
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePerms, setInvitePerms] = useState<Set<string>>(new Set());

  const [selectedRoles, setSelectedRoles] = useState<Set<AppRole>>(new Set());
  const [savingRoles, setSavingRoles] = useState(false);
  const [inviteRoles, setInviteRoles] = useState<Set<AppRole>>(new Set());


  useEffect(() => { loadUsers(); }, [search]);

  const loadUsers = async () => {
    const q = supabase.from("profiles").select("id, email, full_name, school_name").limit(50);
    const { data } = search
      ? await q.or(`email.ilike.%${search}%,full_name.ilike.%${search}%,school_name.ilike.%${search}%`)
      : await q;
    setUsers(data ?? []);
  };

  const openUser = async (u: any) => {
    setSelected(u);
    const [{ data: perms }, { data: roles }] = await Promise.all([
      supabase.from("user_permissions").select("permission_key").eq("user_id", u.id).eq("active", true),
      supabase.from("user_roles").select("role").eq("user_id", u.id),
    ]);
    setSelectedPerms(new Set((perms ?? []).map((r: any) => r.permission_key)));
    setSelectedRoles(new Set((roles ?? []).map((r: any) => r.role).filter((r: string) => MANAGEABLE_ROLES.includes(r as AppRole))));
  };


  const togglePerm = (perm: string, set: Set<string>, setter: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(perm)) next.delete(perm); else next.add(perm);
    setter(next);
  };

  const savePerms = async () => {
    if (!selected) return;
    // delete existing then insert
    await supabase.from("user_permissions").delete().eq("user_id", selected.id);
    if (selectedPerms.size > 0) {
      const rows = Array.from(selectedPerms).map((p) => ({
        user_id: selected.id, user_email: selected.email, permission_key: p, active: true,
      }));
      const { error } = await supabase.from("user_permissions").insert(rows);
      if (error) { toast.error(error.message); return; }
    }
    toast.success(`Saved ${selectedPerms.size} permissions for ${selected.email}`);
  };

  const toggleRole = (role: AppRole, set: Set<AppRole>, setter: (s: Set<AppRole>) => void) => {
    const next = new Set(set);
    if (next.has(role)) next.delete(role); else next.add(role);
    setter(next);
  };

  const saveRoles = async () => {
    if (!selected) return;
    setSavingRoles(true);
    try {
      // Remove only manageable roles, then insert current selection — preserves other role values if any.
      await supabase.from("user_roles").delete().eq("user_id", selected.id).in("role", MANAGEABLE_ROLES);
      if (selectedRoles.size > 0) {
        const rows = Array.from(selectedRoles).map((r) => ({ user_id: selected.id, role: r }));
        const { error } = await supabase.from("user_roles").insert(rows);
        if (error) { toast.error(error.message); return; }
      }
      toast.success(selectedRoles.size > 0
        ? `${selected.email} is now ${Array.from(selectedRoles).join(" + ")}`
        : `Revoked all admin roles from ${selected.email}`);
    } finally { setSavingRoles(false); }
  };

  const sendInvite = async () => {
    if (!inviteEmail.trim() || (invitePerms.size === 0 && inviteRoles.size === 0)) {
      toast.error("Enter email and choose at least one role or permission");
      return;
    }
    const email = inviteEmail.trim();
    const { data: existing } = await supabase.from("profiles").select("id, email").ilike("email", email).maybeSingle();
    if (existing) {
      if (invitePerms.size > 0) {
        const rows = Array.from(invitePerms).map((p) => ({
          user_id: existing.id, user_email: existing.email, permission_key: p, active: true,
        }));
        await supabase.from("user_permissions").upsert(rows, { onConflict: "user_id,permission_key" });
      }
      if (inviteRoles.size > 0) {
        const rows = Array.from(inviteRoles).map((r) => ({ user_id: existing.id, role: r }));
        const { error } = await supabase.from("user_roles").upsert(rows, { onConflict: "user_id,role" });
        if (error) { toast.error(error.message); return; }
      }
      toast.success(`Updated access for ${existing.email}`);
    } else {
      if (invitePerms.size > 0) {
        const { error } = await supabase.from("pending_permissions").insert({
          email, permission_keys: Array.from(invitePerms),
        });
        if (error) { toast.error(error.message); return; }
      }
      if (inviteRoles.size > 0) {
        toast.info("Role will be granted after this user signs up. Promote them from the list below once they appear.");
      } else {
        toast.success(`Invite saved. ${email} will get access on first sign-up.`);
      }
    }
    setInviteEmail("");
    setInvitePerms(new Set());
    setInviteRoles(new Set());
  };


  if (loading) return null;
  if (!isSuperAdmin) return <Navigate to="/" replace />;

  return (
    <LivingLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Shield className="h-6 w-6 text-primary" /> Users & Roles</h1>
          <p className="text-sm text-muted-foreground mt-1">Grant page-level admin access to your team.</p>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><UserPlus className="h-4 w-4" /> Grant Access by Email</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="friend@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Admin roles</p>
              <div className="flex flex-wrap gap-2">
                {MANAGEABLE_ROLES.map((r) => {
                  const active = inviteRoles.has(r);
                  return (
                    <button key={r} type="button" onClick={() => toggleRole(r, inviteRoles, setInviteRoles)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-secondary border-border"}`}>
                      {r === "super_admin" ? <Crown className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                      {r === "super_admin" ? "Super Admin" : "Admin"}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">Roles unlock all admin pages. Use permissions below for page-level access only.</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Page permissions (optional)</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-auto p-2 border rounded">
                {ALL_PERMISSIONS.map((p) => (
                  <label key={p} className="flex items-center gap-2 text-xs cursor-pointer">
                    <Checkbox checked={invitePerms.has(p)} onCheckedChange={() => togglePerm(p, invitePerms, setInvitePerms)} />
                    {p}
                  </label>
                ))}
              </div>
            </div>
            <Button onClick={sendInvite}>Save / Invite</Button>
          </CardContent>
        </Card>


        <div className="grid md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Users</CardTitle>
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Search by name, email, school" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </CardHeader>
            <CardContent className="space-y-1 max-h-[500px] overflow-auto">
              {users.map((u) => (
                <button key={u.id} onClick={() => openUser(u)}
                  className={`w-full text-left p-2 rounded text-sm hover:bg-secondary/50 ${selected?.id === u.id ? "bg-primary/10" : ""}`}>
                  <div className="font-medium">{u.full_name || "(no name)"}</div>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                  {u.school_name && <Badge variant="outline" className="mt-1 text-[10px]">{u.school_name}</Badge>}
                </button>
              ))}
              {users.length === 0 && <p className="text-xs text-muted-foreground p-2">No users.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">{selected ? `Access: ${selected.email}` : "Select a user"}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {selected ? (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Admin roles</p>
                    <div className="space-y-2 p-3 border rounded-lg bg-secondary/20">
                      {MANAGEABLE_ROLES.map((r) => (
                        <div key={r} className="flex items-center justify-between">
                          <label htmlFor={`role-${r}`} className="flex items-center gap-2 text-sm cursor-pointer">
                            {r === "super_admin" ? <Crown className="h-4 w-4 text-primary" /> : <ShieldCheck className="h-4 w-4 text-primary" />}
                            <span className="font-medium">{r === "super_admin" ? "Super Admin" : "Admin"}</span>
                            <span className="text-[11px] text-muted-foreground">
                              {r === "super_admin" ? "full access + manage roles" : "all admin pages"}
                            </span>
                          </label>
                          <Switch
                            id={`role-${r}`}
                            checked={selectedRoles.has(r)}
                            onCheckedChange={() => toggleRole(r, selectedRoles, setSelectedRoles)}
                          />
                        </div>
                      ))}
                    </div>
                    <Button onClick={saveRoles} disabled={savingRoles} size="sm" className="w-full">
                      {savingRoles ? "Saving..." : "Save Roles"}
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Page permissions</p>
                    <div className="grid grid-cols-1 gap-1 max-h-[320px] overflow-auto p-2 border rounded">
                      {ALL_PERMISSIONS.map((p) => (
                        <label key={p} className="flex items-center gap-2 text-xs cursor-pointer">
                          <Checkbox checked={selectedPerms.has(p)} onCheckedChange={() => togglePerm(p, selectedPerms, setSelectedPerms)} />
                          {p}
                        </label>
                      ))}
                    </div>
                    <Button onClick={savePerms} size="sm" variant="outline" className="w-full">Save Permissions</Button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Pick a user to manage their roles and permissions.</p>
              )}
            </CardContent>
          </Card>

        </div>
      </div>
    </LivingLayout>
  );
};

export default UsersRoles;
