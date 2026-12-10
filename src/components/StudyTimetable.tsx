import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { BookOpen, CalendarCheck2, CalendarDays, Clock3, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useProfile } from "@/hooks/useProfile";
import { useNavigate } from "react-router-dom";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface TimetableEntry {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_key: string;
  topic_id: string | null;
  notes: string | null;
  color: string;
}

const StudyTimetable = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newEntry, setNewEntry] = useState({
    day_of_week: 1,
    start_time: "16:00",
    end_time: "17:00",
    subject_key: "mathematics",
    notes: "",
  });

  const loadEntries = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("study_timetable")
      .select("*")
      .eq("user_id", user.id)
      .order("day_of_week")
      .order("start_time");
    if (error) {
      toast.error("Could not load your timetable");
      return;
    }
    setEntries(data || []);
  }, [user]);

  useEffect(() => {
    if (user) void loadEntries();
  }, [user, loadEntries]);

  const addEntry = async () => {
    if (!user) return;
    if (newEntry.start_time >= newEntry.end_time) {
      toast.error("End time must be after start time");
      return;
    }
    const overlap = entries.some((entry) =>
      entry.day_of_week === newEntry.day_of_week &&
      newEntry.start_time < entry.end_time &&
      newEntry.end_time > entry.start_time
    );
    if (overlap) {
      toast.error("That time overlaps another study block.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from("study_timetable").insert({ user_id: user.id, ...newEntry, color: "theme" });
      if (error) throw error;
      toast.success("Study block added");
      setShowAdd(false);
      await loadEntries();
    } catch {
      toast.error("Failed to add study block");
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (id: string) => {
    const removed = entries.find((entry) => entry.id === id);
    const { error } = await supabase.from("study_timetable").delete().eq("id", id);
    if (error) {
      toast.error("Could not remove that study block");
      return;
    }
    setEntries((current) => current.filter((entry) => entry.id !== id));
    toast.success("Study block removed", {
      action: removed ? {
        label: "Undo",
        onClick: async () => {
          const { error: restoreError } = await supabase.from("study_timetable").insert({
            user_id: user?.id,
            day_of_week: removed.day_of_week,
            start_time: removed.start_time,
            end_time: removed.end_time,
            subject_key: removed.subject_key,
            notes: removed.notes,
            color: "theme",
          });
          if (restoreError) toast.error("Couldn't restore the study block.");
          else await loadEntries();
        },
      } : undefined,
    });
  };

  const generateAiTimetable = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-timetable", {
        body: {
          subjects: profile?.selected_subjects?.length ? profile.selected_subjects : Object.keys(subjects),
          weekday: { start: "15:00", end: "20:00" },
          weekend: { start: "08:00", end: "17:00" },
          session_length: 45,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(data?.source === "ai" ? "Your week was planned" : "Your week was planned");
      await loadEntries();
    } catch {
      toast.error("Failed to generate timetable");
    } finally {
      setGenerating(false);
    }
  };

  const today = new Date().getDay();
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const totalMinutes = entries.reduce((total, entry) => {
    const [startHour, startMinute] = entry.start_time.split(":").map(Number);
    const [endHour, endMinute] = entry.end_time.split(":").map(Number);
    return total + Math.max(0, endHour * 60 + endMinute - startHour * 60 - startMinute);
  }, 0);
  const studyDays = new Set(entries.map((entry) => entry.day_of_week)).size;
  const upcomingEntries = entries
    .map((entry) => ({ ...entry, dayOffset: (entry.day_of_week - today + 7) % 7, startMinutes: Number(entry.start_time.slice(0, 2)) * 60 + Number(entry.start_time.slice(3, 5)) }))
    .filter((entry) => entry.dayOffset > 0 || entry.startMinutes > currentMinutes)
    .sort((a, b) => a.dayOffset - b.dayOffset || a.startMinutes - b.startMinutes);
  const scheduledEntries = [...entries].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time));
  const nextEntry = upcomingEntries[0] || scheduledEntries[0] || null;
  const nextSubject = nextEntry ? subjects[nextEntry.subject_key] : null;
  const formatTime = (time: string) => {
    const [hourText, minuteText] = time.split(":");
    const hour = Number(hourText);
    return `${hour % 12 || 12}:${minuteText} ${hour >= 12 ? "PM" : "AM"}`;
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-0 py-6 sm:px-2 xl:max-w-5xl">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="shrink-0 rounded-xl bg-primary/10 p-2.5">
            <CalendarDays className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading text-2xl font-bold text-foreground">Study timetable</h1>
            <p className="text-xs text-muted-foreground">Plan and manage your weekly study sessions</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 min-[420px]:flex-row sm:shrink-0">
          <Button variant="outline" onClick={generateAiTimetable} disabled={generating}>
            {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {generating ? "Building your week" : "Build with AI"}
          </Button>
          <Button onClick={() => setShowAdd(true)}><Plus /> Add study block</Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryMetric icon={Clock3} label="Planned study" value={`${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`} />
        <SummaryMetric icon={CalendarCheck2} label="Days in rhythm" value={`${studyDays} of 7`} />
        <SummaryMetric icon={BookOpen} label="Study blocks" value={String(entries.length)} />
      </div>

      <div className="grid gap-7 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <section className="min-w-0" aria-label="Weekly study timetable">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Week view</p>
              <h2 className="mt-1 font-heading text-lg font-bold">Seven days, one plan</h2>
            </div>
            <span className="text-xs text-muted-foreground">{entries.length} {entries.length === 1 ? "session" : "sessions"}</span>
          </div>
          <div className="rounded-2xl border border-border bg-card/70 p-3 sm:p-4">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {DAYS.map((day, dayIndex) => {
                const dayEntries = entries.filter((entry) => entry.day_of_week === dayIndex);
                return (
                  <section key={day} className={`min-w-0 rounded-xl border p-3 ${dayIndex === today ? "border-primary/40 bg-primary/[0.04]" : "border-border/70 bg-background/40"}`}>
                    <div className="mb-3 flex min-h-12 items-start justify-between gap-1">
                      <div>
                        <p className={`text-xs font-bold ${dayIndex === today ? "text-primary" : "text-foreground"}`}>{day.slice(0, 3)}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">{dayEntries.length ? `${dayEntries.length} ${dayEntries.length === 1 ? "block" : "blocks"}` : "Open day"}</p>
                      </div>
                      {dayIndex === today && <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-foreground">Today</span>}
                    </div>
                    <div className="space-y-2">
                      {dayEntries.map((entry) => {
                        const subject = subjects[entry.subject_key];
                        return (
                          <article key={entry.id} className="min-w-0 rounded-lg border border-primary/20 border-l-2 border-l-primary bg-primary/5 p-2.5">
                            <div className="flex items-start justify-between gap-1">
                              <p className="min-w-0 pt-1 text-[10px] font-semibold tabular-nums text-muted-foreground">{formatTime(entry.start_time)}–{formatTime(entry.end_time)}</p>
                              <Button variant="ghost" size="icon" onClick={() => void deleteEntry(entry.id)} aria-label={`Remove ${subject?.name || entry.subject_key} block`} title="Remove block" className="h-7 w-7 shrink-0 rounded-lg text-muted-foreground hover:text-destructive">
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                            <p className="break-words text-xs font-semibold leading-snug text-foreground">{subject?.name || entry.subject_key}</p>
                            {entry.notes && <p className="mt-1 line-clamp-3 text-[10px] leading-snug text-muted-foreground">{entry.notes}</p>}
                          </article>
                        );
                      })}
                      <button
                        onClick={() => { setNewEntry((current) => ({ ...current, day_of_week: dayIndex })); setShowAdd(true); }}
                        className="flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border text-[10px] text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Add study block on ${day}`}
                      >
                        <Plus className="h-3 w-3" /> Add
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="space-y-3">
          <div className="rounded-2xl border border-border bg-card/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">Coming up</p>
            {nextEntry && nextSubject ? (
              <div className="mt-3 border-l-2 border-primary pl-3">
                <p className="text-xs font-semibold text-primary">{DAYS[nextEntry.day_of_week]} · {formatTime(nextEntry.start_time)}</p>
                <h3 className="mt-1 font-heading text-lg font-bold">{nextSubject.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">Until {formatTime(nextEntry.end_time)}</p>
                {nextEntry.notes && <p className="mt-3 text-sm text-muted-foreground">{nextEntry.notes}</p>}
                <Button size="sm" className="mt-4" onClick={() => navigate(`/subjects?subject=${encodeURIComponent(nextEntry.subject_key)}`)}>
                  Start
                </Button>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">No sessions planned yet. Add a block or build a week with AI.</p>
            )}
          </div>
          <div className="rounded-2xl border border-border bg-card/70 p-4">
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">A good rhythm</p>
            <p className="mt-2 text-sm leading-relaxed text-foreground">Short, regular sessions leave more room to revisit the topics that need another pass.</p>
          </div>
        </aside>
      </div>

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a study block</DialogTitle>
            <DialogDescription>Choose a day, subject and time for this session.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="timetable-day">Day</Label>
              <Select value={String(newEntry.day_of_week)} onValueChange={(value) => setNewEntry((current) => ({ ...current, day_of_week: Number(value) }))}>
                <SelectTrigger id="timetable-day"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DAYS.map((day, index) => <SelectItem key={day} value={String(index)}>{day}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timetable-subject">Subject</Label>
              <Select value={newEntry.subject_key} onValueChange={(value) => setNewEntry((current) => ({ ...current, subject_key: value }))}>
                <SelectTrigger id="timetable-subject"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(subjects).map(([key, subject]) => <SelectItem key={key} value={key}>{subject.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timetable-start">Starts</Label>
              <Input id="timetable-start" type="time" value={newEntry.start_time} onChange={(event) => setNewEntry({ ...newEntry, start_time: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timetable-end">Ends</Label>
              <Input id="timetable-end" type="time" value={newEntry.end_time} onChange={(event) => setNewEntry({ ...newEntry, end_time: event.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="timetable-notes">Focus note <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Textarea id="timetable-notes" rows={3} value={newEntry.notes} onChange={(event) => setNewEntry({ ...newEntry, notes: event.target.value })} placeholder="What will you work on?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button onClick={() => void addEntry()} disabled={saving}>{saving && <Loader2 className="animate-spin" />}Add block</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

function formatTime(time: string) {
  const [hourText, minuteText] = time.split(":");
  const hour = Number(hourText);
  return `${hour % 12 || 12}:${minuteText} ${hour >= 12 ? "PM" : "AM"}`;
}

function SummaryMetric({ icon: Icon, label, value }: { icon: typeof Clock3; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card/70 p-4">
      <div className="rounded-lg bg-primary/10 p-2">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-0.5 font-heading text-lg font-bold tabular-nums text-foreground">{value}</p></div>
    </div>
  );
}

export default StudyTimetable;
