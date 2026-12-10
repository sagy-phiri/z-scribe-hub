import { useState } from 'react';
import outcomes from '@/data/cambridgeMathsOutcomes.json';
import { MATHS_DOMAINS, getPaper, type ExamCommission } from '@/lib/examStudio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import StudentText from '@/components/StudentText';

export default function StudioSyllabus({ commission:c, onChange }: { commission:ExamCommission; onChange:(c:ExamCommission)=>void }) {
  const [query,setQuery] = useState('');
  const tier=getPaper(c)?.tier ?? 'Extended';
  const available=outcomes.filter(o => o.tier === tier && o.domain === c.domain && `${o.code} ${o.title}`.toLowerCase().includes(query.toLowerCase()));
  const selected=outcomes.find(o => o.code===c.outcome);
  return <section className="space-y-4 border-y py-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Official outcome catalogue</h2><Badge variant="outline">{c.syllabus === '0580' ? `${outcomes.filter(o=>o.tier===tier).length} ${tier} outcomes` : 'Edition needs verification'}</Badge></div>
    {c.syllabus === '0580' ? <><p className="text-xs text-muted-foreground">Cambridge 0580 · 2025–2027 · <a className="text-accent-ink underline" href="https://www.cambridgeinternational.org/Images/662466-2025-2027-syllabus.pdf" target="_blank" rel="noreferrer">Official source</a></p><div className="flex flex-wrap gap-1">{MATHS_DOMAINS.map(d=><Button variant={c.domain===d?'default':'outline'} size="sm" key={d} onClick={()=>onChange({...c,domain:d})} className="h-7 rounded-sm px-2 text-[10px]">{d}</Button>)}</div><Input aria-label="Search official outcomes" placeholder="Search code or outcome…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="grid max-h-44 gap-1 overflow-y-auto sm:grid-cols-2">{available.map(o=><Button key={o.code} variant={c.outcome===o.code?'secondary':'ghost'} onClick={()=>onChange({...c,outcome:o.code,domain:o.domain,edition:'2025–2027'})} className="h-auto justify-start gap-3 whitespace-normal rounded-sm p-2 text-left"><span className="shrink-0 font-mono text-xs text-accent-ink">{o.code}</span><span className="text-xs">{o.title}</span></Button>)}</div>{selected && <div className="border-l-2 border-accent pl-4"><p className="text-sm font-medium">{selected.code} · {selected.title}</p><p className="mt-2 text-xs text-muted-foreground">Official source page {selected.page}; confirm mathematical examples in the PDF before commissioning. Existing generated assessments are not yet mapped to these official codes.</p></div>}</> : <div role="status" className="border-l-2 border-destructive pl-4 text-sm"><p>The supplied LGCSE document is dated November 2020 and contains inconsistent examination years and paper references.</p><p className="mt-2 text-xs text-muted-foreground">Its internal database identifiers are not official C/E codes. Existing ingested objectives remain accessible in the coverage checklist; a current official LGCSE syllabus is required to verify the full coded catalogue.</p></div>}
  </section>;
}