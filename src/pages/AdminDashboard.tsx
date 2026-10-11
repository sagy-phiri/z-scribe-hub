import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Users, ClipboardList, Quote, LayoutDashboard, Search, Trash2, Star, Plus, CheckCircle2, Archive, Shield, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import LivingLayout from "@/components/LivingLayout";
import StudentText from "@/components/StudentText";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { subjects } from "@/data/subjects";

type Tab = "overview" | "accounts" | "questions" | "quotes";
const db = supabase as any;
const today = () => new Date().toISOString().slice(0, 10);

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "accounts", label: "Accounts", icon: Users },
  { id: "questions", label: "Question sets", icon: ClipboardList },
  { id: "quotes", label: "Quotes", icon: Quote },
];

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-border/50 bg-card/70 backdrop-blur-md shadow-sm p-4 ${className}`}>{children}</div>
);

/* ---------------- Overview ---------------- */
const Overview = ({ go }: { go: (t: Tab) => void }) => {
  const [stats, setStats] = useState<Record<string, number>>({});
  useEffect(() => {
    (async () => {
      const count = async (t: string, f?: (q: any) => any) => {
        let q = db.from(t).select("id", { count: "exact", head: true });
        if (f) q = f(q);
        return (await q).count ?? 0;
      };
      const [students, admins, approved, review, quotes] = await Promise.all([
        count("profiles"),
        count("user_roles"),
        count("assessment_objects", (q) => q.in("status", ["approved", "published"]).is("retired_at", null)),
        count("assessment_objects", (q) => q.not("status", "in", "(approved,published)").is("retired_at", null)),
        count("daily_quotes"),
      ]);
      setStats({ students, admins, approved, review, quotes });
    })();
  }, []);
  const tiles = [
    { label: "Accounts", value: stats.students, tab: "accounts" as Tab, icon: Users },
    { label: "Live question sets", value: stats.approved, tab: "questions" as Tab, icon: CheckCircle2 },
    { label: "Waiting for review", value: stats.review, tab: "questions" as Tab, icon: ClipboardList },
    { label: "Quotes", value: stats.quotes, tab: "quotes" as Tab, icon: Quote },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => go(t.tab)} className="text-left">
            <Card className="hover:border-primary/40 transition-colors">
              <t.icon className="h-5 w-5 text-primary" strokeWidth={1.75} />
              <p className="mt-3 text-2xl font-heading font-bold text-foreground">{t.value ?? "–"}</p>
              <p className="text-xs text-muted-foreground">{t.label}</p>
            </Card>
          </button>
        ))}
      </div>
      <Card>
        <p className="text-sm font-semibold text-foreground mb-3">Studios</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {[
            ["Examiner", "/admin/examiner"], ["Summary Studio", "/admin/summary-studio"],
            ["Questions Studio", "/admin/questions-studio"], ["Visuals Studio", "/admin/visuals-studio"],
            ["Subject Builder", "/admin/subject-builder"], ["Videos", "/admin/videos"],
            ["Users & Roles", "/admin/users-roles"], ["AI Settings", "/admin/ai"],
          ].map(([l, p]) => (
            <Link key={p} to={p} className="flex items-center justify-between rounded-xl border border-border/50 px-3 py-2 text-xs font-medium text-foreground hover:bg-secondary/50">
              {l} <ExternalLink className="h-3 w-3 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
};

/* ---------------- Accounts ---------------- */
const Accounts = () => {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [roles, setRoles] = useState<Record<string, string[]>>({});

  const load = async () => {
    let q = db.from("profiles").select("id, full_name, email, school_name, selected_subjects, created_at").order("created_at", { ascending: false }).limit(100);
    const s = search.trim().replace(/[%,()]/g, "");
    if (s) q = q.or(`email.ilike.%${s}%,full_name.ilike.%${s}%,school_name.ilike.%${s}%`);
    const { data } = await q;
    setRows(data ?? []);
    const ids = (data ?? []).map((r: any) => r.id);
    if (ids.length) {
      const { data: r } = await db.from("user_roles").select("user_id, role").in("user_id", ids);
      const m: Record<string, string[]> = {};
      (r ?? []).forEach((x: any) => (m[x.user_id] ||= []).push(x.role));
      setRoles(m);
    }
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [search]);

  const setAdmin = async (id: string, on: boolean) => {
    const { error } = on
      ? await db.from("user_roles").upsert({ user_id: id, role: "admin" }, { onConflict: "user_id,role" })
      : await db.from("user_roles").delete().eq("user_id", id).eq("role", "admin");
    if (error) return toast.error("Couldn't change this role.");
    toast.success(on ? "Made admin" : "Admin removed");
    load();
  };

  return (
    <Card>
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9 rounded-xl" placeholder="Search name, email or school" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Link to="/admin/users-roles"><Button variant="outline" size="sm" className="gap-1.5"><Shield className="h-4 w-4" /> Detailed permissions</Button></Link>
      </div>
      <div className="divide-y divide-border/50">
        {rows.map((u) => {
          const r = roles[u.id] || [];
          const isAdmin = r.includes("admin") || r.includes("super_admin");
          return (
            <div key={u.id} className="flex items-center gap-3 py-2.5">
              <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold">
                {(u.full_name || u.email || "?").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">{u.full_name || "No name"}</p>
                <p className="text-[11px] text-muted-foreground truncate">{u.email} {u.school_name ? `· ${u.school_name}` : ""}</p>
              </div>
              <div className="hidden sm:flex gap-1">
                {r.map((x) => <Badge key={x} variant="secondary" className="text-[10px]">{x.replace("_", " ")}</Badge>)}
              </div>
              {!r.includes("super_admin") && (
                <Button size="sm" variant={isAdmin ? "outline" : "secondary"} onClick={() => setAdmin(u.id, !isAdmin)}>
                  {isAdmin ? "Remove admin" : "Make admin"}
                </Button>
              )}
            </div>
          );
        })}
        {rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No accounts found.</p>}
      </div>
    </Card>
  );
};

/* ---------------- Question sets ---------------- */
const QuestionSets = () => {
  const [subject, setSubject] = useState("all");
  const [status, setStatus] = useState<"live" | "review" | "retired">("review");
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [parts, setParts] = useState<Record<string, any[]>>({});

  const load = async () => {
    let q = db.from("assessment_objects").select("id, title, subject, topic, subtopic, status, difficulty, total_marks, qa_score, created_at, scenario, retired_at")
      .order("created_at", { ascending: false }).limit(60);
    if (subject !== "all") q = q.ilike("subject", subject);
    if (status === "retired") q = q.not("retired_at", "is", null);
    else {
      q = q.is("retired_at", null);
      q = status === "live" ? q.in("status", ["approved", "published"]) : q.not("status", "in", "(approved,published)");
    }
    const { data } = await q;
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, [subject, status]);

  const toggle = async (id: string) => {
    if (open === id) return setOpen(null);
    setOpen(id);
    if (!parts[id]) {
      const { data } = await db.from("assessment_questions").select("id, part_label, question_text, marks").eq("assessment_id", id).order("order_index");
      setParts((p) => ({ ...p, [id]: data ?? [] }));
    }
  };

  const update = async (id: string, patch: any, msg: string) => {
    const { error } = await db.from("assessment_objects").update(patch).eq("id", id);
    if (error) return toast.error("Couldn't update this set.");
    toast.success(msg);
    setRows((r) => r.filter((x) => x.id !== id));
  };

  return (
    <Card>
      <div className="flex flex-wrap gap-2 mb-3">
        <select value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 rounded-xl border border-border bg-background px-3 text-sm text-foreground">
          <option value="all">All subjects</option>
          {Object.entries(subjects).map(([k, s]: any) => <option key={k} value={k}>{s.name}</option>)}
        </select>
        {(["review", "live", "retired"] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)}
            className={`h-9 rounded-xl px-3 text-xs font-semibold ${status === s ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
            {s === "review" ? "Waiting for review" : s === "live" ? "Live" : "Retired"}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {rows.map((a) => (
          <div key={a.id} className="rounded-xl border border-border/50">
            <button onClick={() => toggle(a.id)} className="w-full text-left p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{a.title || a.subtopic}</p>
                <Badge variant="outline" className="text-[10px] shrink-0">{a.total_marks ?? "?"} marks</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {subjects[a.subject]?.name || a.subject} · {a.subtopic} · {a.difficulty}{a.qa_score != null ? ` · quality ${Math.round(Number(a.qa_score) * (Number(a.qa_score) <= 1 ? 100 : 1))}%` : ""}
              </p>
            </button>
            {open === a.id && (
              <div className="border-t border-border/50 p-3 space-y-3">
                {a.scenario && <StudentText className="text-sm text-foreground/90">{a.scenario}</StudentText>}
                {(parts[a.id] || []).map((p) => (
                  <div key={p.id} className="text-sm">
                    <span className="font-semibold text-primary mr-1">{p.part_label}</span>
                    <StudentText className="inline text-foreground">{p.question_text}</StudentText>
                    <span className="text-[11px] text-muted-foreground"> [{p.marks}]</span>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {status !== "live" && (
                    <Button size="sm" className="gap-1" onClick={() => update(a.id, { status: "approved", retired_at: null, retire_reason: null }, "Set is live for students")}>
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </Button>
                  )}
                  {status !== "retired" && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => update(a.id, { retired_at: new Date().toISOString(), retire_reason: "Removed by admin" }, "Set hidden from students")}>
                      <Archive className="h-4 w-4" /> Retire
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
        {rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Nothing here.</p>}
      </div>
    </Card>
  );
};

/* ---------------- Quotes ---------------- */
const Quotes = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const load = async () => {
    const { data } = await db.from("daily_quotes").select("id, quote, author, featured_on, created_at").order("created_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);
  const todays = useMemo(() => rows.find((r) => r.featured_on === today()), [rows]);

  const add = async () => {
    if (!text.trim()) return toast.error("Write the quote first.");
    const { error } = await db.from("daily_quotes").insert({ quote: text.trim(), author: author.trim() || "Unknown" });
    if (error) return toast.error("Couldn't add this quote.");
    setText(""); setAuthor(""); toast.success("Quote added"); load();
  };
  const remove = async (id: string) => {
    if (!confirm("Delete this quote?")) return;
    const { error } = await db.from("daily_quotes").delete().eq("id", id);
    if (error) return toast.error("Couldn't delete this quote.");
    toast.success("Quote deleted"); load();
  };
  const feature = async (id: string) => {
    await db.from("daily_quotes").update({ featured_on: null }).eq("featured_on", today());
    const { error } = await db.from("daily_quotes").update({ featured_on: today() }).eq("id", id);
    if (error) return toast.error("Couldn't set today's quote.");
    toast.success("This is today's quote"); load();
  };

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm font-semibold text-foreground mb-2">Add a quote</p>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="The secret of getting ahead is getting started." className="rounded-xl" />
        <div className="flex gap-2 mt-2">
          <Input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" className="rounded-xl" />
          <Button onClick={add} className="gap-1"><Plus className="h-4 w-4" /> Add</Button>
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          {todays ? "You picked today's quote. Tomorrow the app goes back to rotating through the list." : "No quote picked for today, so students see the next one in the rotation."}
        </p>
      </Card>
      <Card>
        <div className="divide-y divide-border/50">
          {rows.map((q) => {
            const isToday = q.featured_on === today();
            return (
              <div key={q.id} className={`flex items-start gap-3 py-3 ${isToday ? "bg-primary/5 -mx-4 px-4" : ""}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">“{q.quote}”</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">— {q.author}{isToday && <span className="ml-2 font-semibold text-primary">Today's quote</span>}</p>
                </div>
                <button onClick={() => feature(q.id)} aria-label="Use as today's quote" className={`p-1.5 rounded-lg ${isToday ? "text-primary" : "text-muted-foreground hover:text-primary"}`}>
                  <Star className="h-4 w-4" fill={isToday ? "currentColor" : "none"} />
                </button>
                <button onClick={() => remove(q.id)} aria-label="Delete quote" className="p-1.5 rounded-lg text-destructive/80 hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
          {rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No quotes yet.</p>}
        </div>
      </Card>
    </div>
  );
};

const AdminDashboard = () => {
  const { isSuperAdmin, loading } = useAdminAccess();
  const [tab, setTab] = useState<Tab>("overview");
  if (loading) return null;
  if (!isSuperAdmin) return <Navigate to="/dashboard" replace />;
  return (
    <LivingLayout>
      <div className="max-w-5xl mx-auto space-y-4 px-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-heading font-bold text-foreground">Admin dashboard</h1>
          <p className="text-sm text-muted-foreground">Accounts, question sets and daily quotes in one place.</p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${tab === t.id ? "bg-primary text-primary-foreground shadow" : "bg-card/70 border border-border/50 text-muted-foreground"}`}>
              <t.icon className="h-4 w-4" strokeWidth={1.75} /> {t.label}
            </button>
          ))}
        </div>
        {tab === "overview" && <Overview go={setTab} />}
        {tab === "accounts" && <Accounts />}
        {tab === "questions" && <QuestionSets />}
        {tab === "quotes" && <Quotes />}
      </div>
    </LivingLayout>
  );
};

export default AdminDashboard;
