import Seo from "@/components/Seo";
import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Bell,
  Check,
  Clock3,
  Copy,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

type Buddy = {
  id: string;
  buddyId: string;
  handle: string;
  schoolName: string;
  connectedAt: string;
};

type BuddyInviteRow = {
  id: string;
  code: string;
  created_at: string;
  accepted_by: string | null;
  accepted_at: string | null;
};

type BuddyNudge = {
  id: string;
  from_user: string;
  message: string;
  created_at: string;
};

type BuddyProfile = { id: string; handle: string | null; school_name: string | null };

const getBuddyProfiles = supabase.rpc as unknown as (
  functionName: string,
  args: { p_user_ids: string[] },
) => Promise<{ data: BuddyProfile[] | null; error: { message: string } | null }>;

const Buddies = () => {
  const { user, loading: authLoading } = useAuth();
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [invites, setInvites] = useState<BuddyInviteRow[]>([]);
  const [nudges, setNudges] = useState<BuddyNudge[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [busyBuddy, setBusyBuddy] = useState<string | null>(null);
  const [busyNudge, setBusyNudge] = useState<string | null>(null);

  const loadBuddies = useCallback(async (quiet = false) => {
    if (!user) return;
    if (quiet) setRefreshing(true);
    else setLoading(true);

    try {
      const [pairsResult, invitesResult, nudgesResult] = await Promise.all([
        supabase
          .from("buddies")
          .select("id,user_a,user_b,created_at")
          .or(`user_a.eq.${user.id},user_b.eq.${user.id}`)
          .order("created_at", { ascending: false }),
        supabase
          .from("buddy_invites")
          .select("id,code,created_at,accepted_by,accepted_at")
          .eq("from_user", user.id)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("buddy_nudges")
          .select("id,from_user,message,created_at")
          .eq("to_user", user.id)
          .is("read_at", null)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      if (pairsResult.error) throw pairsResult.error;
      if (invitesResult.error) throw invitesResult.error;
      if (nudgesResult.error) throw nudgesResult.error;

      const pairs = pairsResult.data || [];
      const buddyIds = [...new Set(pairs.map((pair) => pair.user_a === user.id ? pair.user_b : pair.user_a))];
      let profiles: BuddyProfile[] = [];
      if (buddyIds.length) {
        const { data, error } = await getBuddyProfiles("get_buddy_profiles", { p_user_ids: buddyIds });
        if (error) throw error;
        profiles = data || [];
      }

      const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
      setBuddies(pairs.map((pair) => {
        const buddyId = pair.user_a === user.id ? pair.user_b : pair.user_a;
        const profile = profilesById.get(buddyId);
        return {
          id: pair.id,
          buddyId,
          handle: profile?.handle || `Learner ${buddyId.slice(0, 4)}`,
          schoolName: profile?.school_name || "",
          connectedAt: pair.created_at,
        };
      }));
      setInvites((invitesResult.data || []) as BuddyInviteRow[]);
      setNudges((nudgesResult.data || []) as BuddyNudge[]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load your buddy space");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) void loadBuddies();
  }, [user, loadBuddies]);

  const createInvite = async () => {
    if (!user || creatingInvite) return;
    setCreatingInvite(true);
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      const code = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      const { error } = await supabase.from("buddy_invites").insert({ from_user: user.id, code });
      if (error) throw error;
      toast.success("Invite link created");
      await loadBuddies(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create an invite");
    } finally {
      setCreatingInvite(false);
    }
  };

  const inviteUrl = (code: string) => `${window.location.origin}/buddy/${code}`;

  const copyInvite = async (code: string) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(code));
      toast.success("Invite link copied");
    } catch {
      toast.error("Could not copy the link. Try sharing it instead.");
    }
  };

  const shareInvite = async (code: string) => {
    const url = inviteUrl(code);
    if (!navigator.share) return copyInvite(code);
    try {
      await navigator.share({
        title: "Study with me on Z-Scribe",
        text: "Join my LGCSE study circle on Z-Scribe.",
        url,
      });
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") toast.error("Could not share this invite");
    }
  };

  const sendNudge = async (buddy: Buddy) => {
    if (!user || busyBuddy) return;
    setBusyBuddy(buddy.buddyId);
    try {
      const { error } = await supabase.from("buddy_nudges").insert({
        from_user: user.id,
        to_user: buddy.buddyId,
        message: "A quick study check-in. Want to do a short session together?",
      });
      if (error) throw error;
      toast.success(`Nudge sent to ${buddy.handle}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send nudge");
    } finally {
      setBusyBuddy(null);
    }
  };

  const removeBuddy = async (buddy: Buddy) => {
    if (!window.confirm(`Remove ${buddy.handle} from your study buddies?`)) return;
    setBusyBuddy(buddy.buddyId);
    try {
      const { error } = await supabase.from("buddies").delete().eq("id", buddy.id);
      if (error) throw error;
      setBuddies((current) => current.filter((item) => item.id !== buddy.id));
      toast.success("Buddy removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove buddy");
    } finally {
      setBusyBuddy(null);
    }
  };

  const markNudgeRead = async (nudge: BuddyNudge) => {
    setBusyNudge(nudge.id);
    try {
      const { error } = await supabase.from("buddy_nudges").update({ read_at: new Date().toISOString() }).eq("id", nudge.id);
      if (error) throw error;
      setNudges((current) => current.filter((item) => item.id !== nudge.id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not mark nudge as read");
    } finally {
      setBusyNudge(null);
    }
  };

  if (authLoading) {
    return <LivingLayout><div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your study circle</div></LivingLayout>;
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (loading) {
    return <LivingLayout><div className="flex min-h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading your study circle</div></LivingLayout>;
  }

  const activeInvites = invites.filter((invite) => !invite.accepted_at);
  const buddyById = new Map(buddies.map((buddy) => [buddy.buddyId, buddy]));

  return (
    <LivingLayout>
      <Seo title="Study Buddies — Z-Scribe" description="Invite study partners, keep up with check-ins, and manage your LGCSE study circle." path="/buddies" />
      <div className="mx-auto max-w-5xl space-y-7 py-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-y border-border bg-card/50 px-5 py-6 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase text-primary">Study together</p>
            <h1 className="mt-2 font-heading text-3xl font-bold text-foreground sm:text-4xl">Your study circle</h1>
            <p className="mt-2 text-sm text-muted-foreground">Bring your people in, check in on each other, and keep the momentum kind.</p>
          </div>
          <Button onClick={() => void createInvite()} disabled={creatingInvite}>
            {creatingInvite ? <Loader2 className="animate-spin" /> : <UserPlus />}
            Create invite
          </Button>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          <SummaryMetric label="Study buddies" value={String(buddies.length)} icon={Users} />
          <SummaryMetric label="Open invites" value={String(activeInvites.length)} icon={Link2} />
          <SummaryMetric label="Unread nudges" value={String(nudges.length)} icon={Bell} />
        </section>

        <section className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(17rem,0.8fr)]">
          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div><h2 className="font-heading text-lg font-bold">Connected buddies</h2><p className="mt-1 text-xs text-muted-foreground">People who have accepted your invite, or whose invite you accepted.</p></div>
              <Button variant="ghost" size="icon" onClick={() => void loadBuddies(true)} disabled={refreshing} aria-label="Refresh buddies">
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              </Button>
            </div>
            {buddies.length === 0 ? (
              <div className="border-b border-border py-8 text-center">
                <Users className="mx-auto h-6 w-6 text-primary" />
                <p className="mt-3 font-heading font-semibold">Your circle starts with one invite</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Create a link and send it to someone you study with. You’ll see them here after they accept.</p>
              </div>
            ) : buddies.map((buddy) => (
              <article key={buddy.id} className="flex flex-wrap items-center gap-3 border-b border-border py-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 font-heading font-bold text-primary">{buddy.handle.slice(0, 2).toUpperCase()}</div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold">{buddy.handle}</h3>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{buddy.schoolName || "Z-Scribe learner"} · connected {formatDate(buddy.connectedAt)}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void sendNudge(buddy)} disabled={busyBuddy === buddy.buddyId}>
                  {busyBuddy === buddy.buddyId ? <Loader2 className="animate-spin" /> : <Send />} Check in
                </Button>
                <Button size="icon" variant="ghost" onClick={() => void removeBuddy(buddy)} disabled={busyBuddy === buddy.buddyId} aria-label={`Remove ${buddy.handle}`} title="Remove buddy">
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </article>
            ))}
          </div>

          <aside className="space-y-7 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <section>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div><h2 className="font-heading text-lg font-bold">Your invites</h2><p className="mt-1 text-xs text-muted-foreground">Share a link to connect.</p></div>
                <Badge variant="secondary">{invites.length}</Badge>
              </div>
              {invites.length === 0 ? (
                <p className="py-5 text-sm text-muted-foreground">No invites created yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {invites.slice(0, 5).map((invite) => (
                    <div key={invite.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium">{invite.accepted_at ? "Connected" : "Waiting to be accepted"}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">Created {formatDate(invite.created_at)}</p>
                      </div>
                      {invite.accepted_at ? <Badge variant="outline"><Check className="mr-1 h-3 w-3" /> Used</Badge> : (
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" onClick={() => void copyInvite(invite.code)} aria-label="Copy invite link" title="Copy link"><Copy className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" onClick={() => void shareInvite(invite.code)} aria-label="Share invite link" title="Share link"><Share2 className="h-4 w-4" /></Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-2 flex items-start gap-2 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> Your invite only connects accounts after the recipient signs in and accepts.
              </p>
            </section>

            <section>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div><h2 className="font-heading text-lg font-bold">Nudges</h2><p className="mt-1 text-xs text-muted-foreground">A small check-in from your circle.</p></div>
                {nudges.length > 0 && <Badge>{nudges.length}</Badge>}
              </div>
              {nudges.length === 0 ? <p className="py-5 text-sm text-muted-foreground">You’re all caught up.</p> : (
                <div className="divide-y divide-border">
                  {nudges.map((nudge) => {
                    const sender = buddyById.get(nudge.from_user);
                    return (
                      <div key={nudge.id} className="py-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-semibold">{sender?.handle || "Study buddy"}</p>
                          <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" />{formatDate(nudge.created_at)}</span>
                        </div>
                        <p className="mt-1 text-sm text-foreground">{nudge.message}</p>
                        <Button size="sm" variant="ghost" className="mt-1 h-7 px-2 text-xs" onClick={() => void markNudgeRead(nudge)} disabled={busyNudge === nudge.id}>
                          {busyNudge === nudge.id ? <Loader2 className="animate-spin" /> : <Check />} Mark read
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </aside>
        </section>
      </div>
    </LivingLayout>
  );
};

function SummaryMetric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Users }) {
  return (
    <div className="flex items-center gap-3 border-b border-border pb-3 sm:border-b-0 sm:border-r sm:pb-0">
      <Icon className="h-4 w-4 text-primary" />
      <div><p className="text-[11px] font-medium text-muted-foreground">{label}</p><p className="mt-0.5 font-heading text-lg font-bold tabular-nums">{value}</p></div>
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

export default Buddies;
