import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { Users, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

const BuddyInvite = () => {
  const { code } = useParams<{ code: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [accepting, setAccepting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      // store code & redirect to auth
      sessionStorage.setItem("pending_buddy_code", code || "");
      navigate("/auth");
    }
  }, [user, authLoading, code, navigate]);

  const accept = async () => {
    if (!user || !code) return;
    setAccepting(true);
    try {
      const { data: invite, error } = await (supabase as any)
        .from("buddy_invites").select("*").eq("code", code).maybeSingle();
      if (error || !invite) throw new Error("Invalid invite link");
      if (invite.from_user === user.id) throw new Error("Can't add yourself");
      if (invite.accepted_by) throw new Error("Invite already used");

      const [a, b] = [invite.from_user, user.id].sort();
      await (supabase as any).from("buddies").insert({ user_a: a, user_b: b });
      await (supabase as any)
        .from("buddy_invites")
        .update({ accepted_by: user.id, accepted_at: new Date().toISOString() })
        .eq("id", invite.id);
      setDone(true);
      toast.success("You're now study buddies 🤝");
      setTimeout(() => navigate("/buddies"), 1200);
    } catch (e: any) {
      toast.error(e.message || "Could not accept invite");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <LivingLayout>
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-5">
        <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-primary/15 text-primary">
          {done ? <CheckCircle2 className="h-8 w-8" /> : <Users className="h-8 w-8" />}
        </div>
        <h1 className="text-2xl font-heading font-bold">
          {done ? "Connected!" : "Become study buddies"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {done ? "Heading to your buddies page..." : "Accept the invite to keep each other accountable on Z-scribe."}
        </p>
        {!done && (
          <Button onClick={accept} disabled={accepting} className="w-full" size="lg">
            {accepting ? "Linking..." : "Accept invite"}
          </Button>
        )}
      </div>
    </LivingLayout>
  );
};

export default BuddyInvite;
