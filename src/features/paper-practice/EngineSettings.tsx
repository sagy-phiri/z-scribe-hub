import { useState } from 'react';
import { Loader2, PlugZap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { runEngine, type Engine } from './engine';
export default function EngineSettings({ engine, onChange }: { engine: Engine; onChange: (engine: Engine) => void }) {
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState('Not checked');
  const probe = async () => { setBusy(true); setStatus('Checking…'); try { await runEngine(engine, 'probe', '', []); setStatus('Connected — model responded'); } catch (e) { setStatus(e instanceof Error ? e.message : 'Connection failed'); } finally { setBusy(false); } };
  return <Card className="bg-card/80 backdrop-blur-xl"><CardHeader><CardTitle className="text-lg">AI Engine Settings</CardTitle></CardHeader><CardContent className="space-y-5">
    <Tabs value={engine.mode} onValueChange={v => { onChange({ ...engine, mode: v === 'self' ? 'self' : 'cloud' }); setStatus('Not checked'); }}><TabsList><TabsTrigger value="cloud">Ollama Cloud</TabsTrigger><TabsTrigger value="self">Self-hosted / tunnel</TabsTrigger></TabsList></Tabs>
    {engine.mode === 'self' ? <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="ollama-host">Ollama host</Label><Input id="ollama-host" placeholder="https://your-tunnel.example" value={engine.endpoint} onChange={e => onChange({ ...engine, endpoint: e.target.value })} /></div><div className="space-y-2"><Label htmlFor="ollama-key">API key (optional)</Label><Input id="ollama-key" type="password" autoComplete="off" value={engine.key} onChange={e => onChange({ ...engine, key: e.target.value })} /></div><p className="text-sm text-muted-foreground sm:col-span-2">Your key stays in this tab and is sent only to your chosen Ollama host.</p></div> : <p className="text-sm text-muted-foreground">Uses Z-Scribe’s securely configured Ollama keys. Answer checking uses its dedicated marking key.</p>}
    <div className="max-w-md space-y-2"><Label htmlFor="ollama-model">Model</Label><Input id="ollama-model" list="paper-models" value={engine.model} onChange={e => { onChange({ ...engine, model: e.target.value }); setStatus('Not checked'); }} /><datalist id="paper-models"><option value="gpt-oss:120b" /><option value="gpt-oss:20b" /><option value="qwen3:8b" /></datalist></div>
    <div className="flex flex-wrap items-center gap-3"><Button disabled={busy} onClick={probe}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlugZap className="mr-2 h-4 w-4" />}Test key & model</Button><Badge variant="secondary" className="max-w-full whitespace-normal">{status}</Badge></div>
  </CardContent></Card>;
}
