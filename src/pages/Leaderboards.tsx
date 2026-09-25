import Seo from "@/components/Seo";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import LivingLayout from "@/components/LivingLayout";
import { Button } from "@/components/ui/button";
import { Trophy, Crown, Medal, Flame } from "lucide-react";
import { toast } from "sonner";

type Row = {
  user_id: string;
  handle: string;
  school_name: string;
  xp: number;
  questions: number;
  correct: number;
  accuracy: number;
};

type Scope = "school" | "national";
type Metric = "xp" | "accuracy";

const generateHandle = () => {
  const adjectives = ["Night", "Quiet", "Swift", "Bright", "Fierce", "Cosmic", "Iron", "Shadow", "Solar", "Lunar"];
  const nouns = ["Owl", "Falcon", "Tiger", "Wolf", "Mind", "Phoenix", "Comet", "Sage", "Storm", "Quill"];
  const a = adjectives[Math.floor(Math.random() * adjectives.length)];
  const n = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(Math.random() * 900 + 100);
  return `${a}${n}_${num}`;
};

const Leaderboards = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, refetch } = useProfile();
  const navigate = useNavigate();
  const [scope, setScope] = useState<Scope>("national");
  const [metric, setMetric] = useState<Metric>("xp");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (!authLoading && !user) navigate("/auth"); }, [user, authLoading, navigate]);

  // Auto-assign anonymous handle on first visit
  useEffect(() => {
    const assign = async () => {
      if (!user || !profile) return;
      if ((profile as any).handle) return;
      const handle = generateHandle();
      await supabase.from("profiles").update({ handle } as any).eq("id", user.id);
      refetch?.();
    };
    assign();
  }, [user, profile]);

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      setLoading(true);
      const { data, error } = await (supabase as any).rpc("get_weekly_leaderboard", {
        scope,
        school: scope === "school" ? (profile?.school_name || "") : null,
      });
      if (error) {
        toast.error("Could not load leaderboard");
        setRows([]);
      } else {
        const sorted = ([...((data as Row[]) || [])]).sort((a, b) =>
          metric === "xp" ? b.xp - a.xp : b.accuracy - a.accuracy
        );
        setRows(sorted.slice(0, 50));
      }
      setLoading(false);
    };
    load();
  }, [user, profile, scope, metric]);

  const myRank = rows.findIndex((r) => r.user_id === user?.id);

  return (
    <LivingLayout>
      <Seo title="LGCSE Study Leaderboards — Z-Scribe" description="See how your study streaks and mastery compare with other LGCSE students on Z-Scribe." path="/leaderboards" />
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
            <Trophy className="h-3 w-3" /> THIS WEEK
          </div>
          <h1 className="text-3xl font-heading font-bold">Leaderboards</h1>
          <p className="text-sm text-muted-foreground">
            Anonymous handles · resets every Monday · keep grinding 🔥
          </p>
          {(profile as any)?.handle && (
            <p className="text-xs text-muted-foreground/80">You appear as <span className="font-bold text-primary">{(profile as any).handle}</span></p>
          )}
        </div>

        <div className="bg-card/80 backdrop-blur-xl rounded-2xl p-2 border border-border/30 grid grid-cols-2 gap-2">
          <Button variant={scope === "school" ? "default" : "ghost"} size="sm" onClick={() => setScope("school")}>
            My School
          </Button>
          <Button variant={scope === "national" ? "default" : "ghost"} size="sm" onClick={() => setScope("national")}>
            National
          </Button>
        </div>

        <div className="flex gap-2">
          <Button variant={metric === "xp" ? "default" : "outline"} size="sm" className="flex-1" onClick={() => setMetric("xp")}>
            <Flame className="h-3 w-3 mr-1" /> XP
          </Button>
          <Button variant={metric === "accuracy" ? "default" : "outline"} size="sm" className="flex-1" onClick={() => setMetric("accuracy")}>
            🎯 Accuracy
          </Button>
        </div>

        <div className="space-y-2">
          {loading && <p className="text-center text-sm text-muted-foreground py-8">Loading...</p>}
          {!loading && rows.length === 0 && (
            <div className="bg-card/60 backdrop-blur-xl rounded-2xl p-8 text-center border border-border/30">
              <p className="text-sm text-muted-foreground">No activity this week yet. Be the first on the board.</p>
            </div>
          )}
          {!loading && rows.map((r, i) => {
            const isMe = r.user_id === user?.id;
            const RankIcon = i === 0 ? Crown : i < 3 ? Medal : null;
            return (
              <motion.div
                key={r.user_id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                className={`flex items-center gap-3 p-3 rounded-xl border ${
                  isMe ? "bg-primary/15 border-primary/50" : "bg-card/60 border-border/30"
                }`}
              >
                <div className={`shrink-0 h-10 w-10 rounded-full flex items-center justify-center font-bold ${
                  i === 0 ? "bg-stat-amber/20 text-stat-amber" :
                  i === 1 ? "bg-muted text-foreground" :
                  i === 2 ? "bg-stat-amber/10 text-stat-amber/80" :
                  "bg-secondary text-muted-foreground"
                }`}>
                  {RankIcon ? <RankIcon className="h-5 w-5" /> : i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{r.handle}{isMe && <span className="text-primary"> · you</span>}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{r.school_name || "—"}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-sm">
                    {metric === "xp" ? `${r.xp} XP` : `${r.accuracy}%`}
                  </div>
                  <div className="text-[10px] text-muted-foreground">{r.questions} Qs</div>
                </div>
              </motion.div>
            );
          })}
          {!loading && myRank === -1 && rows.length > 0 && (
            <p className="text-center text-xs text-muted-foreground pt-2">You're not on the board yet — answer a few questions this week to appear.</p>
          )}
        </div>
      </div>
    </LivingLayout>
  );
};

export default Leaderboards;
