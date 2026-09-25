import Seo from "@/components/Seo";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { Users, Send, Copy, UserPlus, Bell } from "lucide-react";
import { toast } from "sonner";

interface Buddy {
  buddy_id: string;
  handle: string;
  school_name: string;
}

const Buddies = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [inviteUrl, setInviteUrl] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (!authLoading && !user) navigate("/auth"); }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!user) return;
    loadBuddies();
  }, [user]);

  const loadBuddies = async () => {
    if (!user) return;
    setLoading(true);
    const { data: pairs } = await (supabase as any)
      .from("buddies")
      .select("user_a, user_b")
      .or(`user_a.eq.${user.id},user_b.eq.${user.id}`);

    const ids = (pairs || []).map((p: any) => (p.user_a === user.id ? p.user_b : p.user_a));
    if (ids.length === 0) { setBuddies([]); setLoading(false); return; }

    const { data: profs } = await (supabase as any)
      .from("profiles")
      .select("id, handle, school_name")
      .in("id", ids);

    setBuddies(
      (profs || []).map((p: any) => ({
        buddy_id: p.id,
        handle: p.handle || `Anon_${p.id.slice(0, 4)}`,
        school_name: p.school_name || "",
      }))
    );
    setLoading(false);
  };

  const createInvite = async () => {
    if (!user) return;
    const code = Math.random().toString(36).slice(2, 10);
    const { error } = await (supabase as any)
      .from("buddy_invites")
      .insert({ from_user: user.id, code });
    if (error) { toast.error("Could not create invite"); return; }
    const url = `${window.location.origin}/buddy/${code}`;
    setInviteUrl(url);
  };

  const copyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    toast.success("Invite link copied — send it on WhatsApp!");
  };

  const shareInvite = async () => {
    if (!inviteUrl) return;
    if ((navigator as any).share) {
      try {
        await (navigator as any).share({
          title: "Be my Z-scribe study buddy",
          text: "I'm grinding LGCSE on Z-scribe — let's keep each other accountable 🔥",
          url: inviteUrl,
        });
      } catch {}
    } else {
      copyInvite();
    }
  };

  const sendNudge = async (buddyId: string) => {
    if (!user) return;
    const { error } = await (supabase as any).from("buddy_nudges").insert({
      from_user: user.id, to_user: buddyId, message: "👋 Time to study! Don't break that streak.",
    });
    if (error) toast.error("Could not send nudge");
    else toast.success("Nudge sent ✊");
  };

  return (
    <LivingLayout>
      <Seo title="Study Buddies — Z-Scribe" description="Connect with study buddies, share streaks and keep each other motivated." path="/buddies" />
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
            <Users className="h-3 w-3" /> ACCOUNTABILITY CREW
          </div>
          <h1 className="text-3xl font-heading font-bold">Study Buddies</h1>
          <p className="text-sm text-muted-foreground">
            Invite a friend. See their streak. Send nudges when they slack.
          </p>
        </div>

        <div className="bg-card/80 backdrop-blur-xl rounded-2xl p-5 border border-border/30 space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            <span className="text-sm font-bold">Invite a friend</span>
          </div>
          {!inviteUrl ? (
            <Button onClick={createInvite} className="w-full" size="sm">
              Generate invite link
            </Button>
          ) : (
            <>
              <div className="bg-background/60 border border-border/30 rounded-lg p-2 text-[11px] break-all font-mono">{inviteUrl}</div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={copyInvite}><Copy className="h-3 w-3 mr-1" /> Copy</Button>
                <Button size="sm" onClick={shareInvite}><Send className="h-3 w-3 mr-1" /> Share</Button>
              </div>
            </>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Your buddies</h2>
          {loading && <p className="text-sm text-muted-foreground text-center py-6">Loading...</p>}
          {!loading && buddies.length === 0 && (
            <div className="bg-card/60 backdrop-blur-xl rounded-2xl p-6 text-center border border-border/30">
              <p className="text-sm text-muted-foreground">No buddies yet. Send the invite above to get started.</p>
            </div>
          )}
          {buddies.map((b, i) => (
            <motion.div
              key={b.buddy_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3 p-3 rounded-xl bg-card/60 border border-border/30"
            >
              <div className="h-10 w-10 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold">
                {b.handle.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{b.handle}</div>
                <div className="text-[10px] text-muted-foreground truncate">{b.school_name || "—"}</div>
              </div>
              <Button size="sm" variant="outline" onClick={() => sendNudge(b.buddy_id)}>
                <Bell className="h-3 w-3 mr-1" /> Nudge
              </Button>
            </motion.div>
          ))}
        </div>
      </div>
    </LivingLayout>
  );
};

export default Buddies;
