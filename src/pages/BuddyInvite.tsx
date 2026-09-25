import Seo from "@/components/Seo";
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
      const { data, error } = await (supabase.rpc as any)("accept_buddy_invite", { p_code: code });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Could not accept invite");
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
      <Seo title="Join a Study Buddy — Z-Scribe" description="You've been invited to study together on Z-Scribe, the LGCSE study hub." path="/buddies" />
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
