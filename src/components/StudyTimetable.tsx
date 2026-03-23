import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { subjects } from "@/data/subjects";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const COLORS = ["#f97316", "#3b82f6", "#8b5cf6", "#10b981", "#ef4444", "#ec4899", "#06b6d4", "#eab308"];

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
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [newEntry, setNewEntry] = useState({
    day_of_week: 1,
    start_time: "16:00",
    end_time: "17:00",
    subject_key: "mathematics",
    notes: "",
  });

  useEffect(() => {
    if (user) loadEntries();
  }, [user]);

  const loadEntries = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("study_timetable")
      .select("*")
      .eq("user_id", user.id)
      .order("day_of_week")
      .order("start_time");
    if (data) setEntries(data);
  };

  const addEntry = async () => {
    if (!user) return;
    const color = COLORS[Object.keys(subjects).indexOf(newEntry.subject_key) % COLORS.length];
    const { error } = await supabase.from("study_timetable").insert({
      user_id: user.id,
      ...newEntry,
      color,
    });
    if (error) {
      toast.error("Failed to add entry");
      return;
    }
    toast.success("Study block added!");
    setShowAdd(false);
    loadEntries();
  };

  const deleteEntry = async (id: string) => {
    await supabase.from("study_timetable").delete().eq("id", id);
    loadEntries();
  };

  const generateAiTimetable = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-timetable", {
        body: { userId: user.id },
      });
      if (error) throw error;
      toast.success("AI timetable generated!");
      loadEntries();
    } catch {
      toast.error("Failed to generate timetable");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-heading font-semibold text-card-foreground flex items-center gap-2">
          📅 Study Timetable
        </h3>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={generateAiTimetable} disabled={generating}>
            {generating ? "Generating..." : "🤖 AI Generate"}
          </Button>
          <Button size="sm" onClick={() => setShowAdd(!showAdd)}>+ Add</Button>
        </div>
      </div>

      {showAdd && (
        <div className="bg-secondary/50 p-4 rounded-lg mb-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newEntry.day_of_week}
              onChange={(e) => setNewEntry({ ...newEntry, day_of_week: Number(e.target.value) })}
              className="p-2 rounded-lg border border-input bg-background text-foreground text-sm"
            >
              {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select>
            <select
              value={newEntry.subject_key}
              onChange={(e) => setNewEntry({ ...newEntry, subject_key: e.target.value })}
              className="p-2 rounded-lg border border-input bg-background text-foreground text-sm"
            >
              {Object.entries(subjects).map(([key, s]) => (
                <option key={key} value={key}>{s.icon} {s.name}</option>
              ))}
            </select>
            <input
              type="time"
              value={newEntry.start_time}
              onChange={(e) => setNewEntry({ ...newEntry, start_time: e.target.value })}
              className="p-2 rounded-lg border border-input bg-background text-foreground text-sm"
            />
            <input
              type="time"
              value={newEntry.end_time}
              onChange={(e) => setNewEntry({ ...newEntry, end_time: e.target.value })}
              className="p-2 rounded-lg border border-input bg-background text-foreground text-sm"
            />
          </div>
          <input
            type="text"
            value={newEntry.notes || ""}
            onChange={(e) => setNewEntry({ ...newEntry, notes: e.target.value })}
            placeholder="Notes (optional)"
            className="w-full p-2 rounded-lg border border-input bg-background text-foreground text-sm"
          />
          <Button size="sm" onClick={addEntry} className="w-full">Add Study Block</Button>
        </div>
      )}

      <div className="space-y-1">
        {DAYS.map((day, dayIdx) => {
          const dayEntries = entries.filter((e) => e.day_of_week === dayIdx);
          if (dayEntries.length === 0) return null;
          return (
            <div key={dayIdx}>
              <p className="text-xs font-heading font-semibold text-muted-foreground uppercase tracking-wide mb-1">{day}</p>
              <div className="space-y-1 mb-3">
                {dayEntries.map((entry) => {
                  const subj = subjects[entry.subject_key];
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between p-2 rounded-lg text-sm"
                      style={{ backgroundColor: entry.color + "15", borderLeft: `3px solid ${entry.color}` }}
                    >
                      <div>
                        <span className="font-medium text-card-foreground">
                          {subj?.icon} {subj?.name || entry.subject_key}
                        </span>
                        <span className="text-muted-foreground ml-2">
                          {entry.start_time.slice(0, 5)} - {entry.end_time.slice(0, 5)}
                        </span>
                        {entry.notes && <span className="text-muted-foreground ml-2 italic">• {entry.notes}</span>}
                      </div>
                      <button onClick={() => deleteEntry(entry.id)} className="text-muted-foreground hover:text-destructive text-xs">✕</button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {entries.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            No study blocks yet. Add manually or let AI generate one!
          </p>
        )}
      </div>
    </div>
  );
};

export default StudyTimetable;
