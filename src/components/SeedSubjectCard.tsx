import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Upload } from "lucide-react";

export default function SeedSubjectCard() {
  const [subject, setSubject] = useState("Chemistry");
  const [code, setCode] = useState("");
  const [year, setYear] = useState("2020");
  const [markdown, setMarkdown] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!subject || markdown.trim().length < 500) {
      toast.error("Paste at least a topic of syllabus markdown (500+ chars).");
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("ingest-syllabus-chunked", {
        body: {
          action: "seed",
          subject,
          subject_code: code || null,
          exam_year: year,
          source_filename: `${subject}-${year}.md`,
          raw_markdown: markdown,
        },
      });
      if (error) throw error;
      toast.success(`Seeded ${data?.topic_chunks ?? 0} topic chunks for ${subject}`);
      setMarkdown("");
    } catch (e: any) {
      toast.error(e.message ?? "Seed failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base"><Upload className="w-4 h-4" /> Seed new subject syllabus</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Chemistry">Chemistry</SelectItem>
              <SelectItem value="Physics">Physics</SelectItem>
              <SelectItem value="Mathematics">Mathematics</SelectItem>
              <SelectItem value="Biology">Biology</SelectItem>
              <SelectItem value="Physical Science">Physical Science</SelectItem>
            </SelectContent>
          </Select>
          <Input placeholder="Subject code (optional)" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input placeholder="Exam year" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <Textarea
          placeholder="Paste raw syllabus markdown here (topics as ## headings)…"
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          rows={8}
          className="font-mono text-xs"
        />
        <div className="flex items-center justify-between">
          <div className="text-xs text-muted-foreground">{markdown.length.toLocaleString()} chars</div>
          <Button size="sm" onClick={submit} disabled={busy}>
            {busy ? "Seeding…" : "Seed & queue ingestion"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
