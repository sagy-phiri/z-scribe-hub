import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { subjects } from '@/data/subjects';
import type { PipelineData } from '@/components/StudioAutonomy';

export default function QuestionsAutopilot({ pipeline: p, onCoverage }: { pipeline: PipelineData; onCoverage: () => void }) {
  const active = Boolean(p.state?.running && p.state?.continuous_generation);
  const reached = p.points.filter(point => point.questions >= point.target).length;
  const composing = active && ['preparing_prompt', 'waiting_for_ollama', 'waiting_for_gemini', 'gemini_backup', 'evaluating', 'saving'].includes(p.state?.current_stage ?? '');
  return <Card className="border-border/80 bg-card/85 shadow-sm">
    <CardContent className="space-y-3 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><h2 className="text-sm font-heading font-semibold">Autopilot</h2><Badge variant={active ? 'secondary' : 'outline'}>{composing ? 'Generating' : active ? 'Enabled' : 'Paused'}</Badge></div>
        <Switch aria-label="Toggle Autopilot" checked={active} disabled={!p.state || p.changing} onCheckedChange={on => p.configure(on, p.state?.generation_target_subject ?? null)} />
      </div>
      <Select value={p.state?.generation_target_subject ?? '__ALL__'} disabled={!p.state || p.changing} onValueChange={value => p.configure(active, value === '__ALL__' ? null : value)}>
        <SelectTrigger aria-label="Autopilot subjects"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="__ALL__">All subjects</SelectItem>{Object.entries(subjects).map(([key, item]) => <SelectItem key={key} value={key}>{item.name}</SelectItem>)}</SelectContent>
      </Select>
      {composing && <p className="text-xs text-muted-foreground" aria-live="polite">Generating: {subjects[p.state?.current_subject ?? '']?.name ?? p.state?.current_subject} · {p.state?.current_subtopic}</p>}
      <Progress value={p.points.length ? reached / p.points.length * 100 : 0} aria-label="Mathematics coverage" className="h-2" />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Mathematics · {reached} / {p.points.length} objectives at target</span><Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onCoverage}>View coverage</Button></div>
      {p.error && <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive"><span>{p.error}</span><Button variant="outline" size="sm" onClick={p.load}>Retry</Button></div>}
    </CardContent>
  </Card>;
}