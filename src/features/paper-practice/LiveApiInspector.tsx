import { useState, useSyncExternalStore } from 'react';
import { Activity, CheckCircle2, ChevronDown, CircleAlert, Eye, EyeOff, Loader2, RefreshCw, Settings2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { fetchLiveQuestions, getPaperPracticeApiKey, hasCustomApiKey, setPaperPracticeApiKey } from './engine';
import { getActivitySnapshot, getConnectionSnapshot, subscribeActivity } from './ActivityReporter';

function formatTime(timestamp: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp));
}

export default function LiveApiInspector() {
  const entries = useSyncExternalStore(subscribeActivity, getActivitySnapshot, getActivitySnapshot);
  const connection = useSyncExternalStore(subscribeActivity, getConnectionSnapshot, getConnectionSnapshot);
  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [configError, setConfigError] = useState('');
  const configured = hasCustomApiKey();
  const statusText = connection.state === 'connected'
    ? `Connected to zscribe-s (HTTP ${connection.status})`
    : connection.state === 'error' ? 'Error / Disconnected' : 'Not tested';

  const testConnection = async () => {
    setTesting(true);
    setTestError('');
    try {
      await fetchLiveQuestions();
    } catch (error) {
      setTestError(error instanceof Error ? error.message : 'The connection test failed. See the activity log for details.');
    } finally {
      setTesting(false);
    }
  };

  const openKeyConfig = () => {
    try {
      setKeyDraft(getPaperPracticeApiKey());
      setConfigError('');
      setConfigOpen(true);
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : 'Could not read the configured key.');
      setConfigOpen(true);
    }
  };

  const saveKey = () => {
    try {
      setPaperPracticeApiKey(keyDraft);
      setConfigError('');
      setConfigOpen(false);
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : 'Could not save the key.');
    }
  };

  const resetKey = () => {
    try {
      setPaperPracticeApiKey('');
      setKeyDraft(getPaperPracticeApiKey());
      setConfigError('');
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : 'Could not reset the saved key.');
    }
  };

  return <>
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border bg-card/70">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="h-auto justify-start gap-2 p-0 text-left hover:bg-transparent">
            <Activity className="h-4 w-4 text-primary" />
            <span className="font-semibold">Live API &amp; Activity Inspector</span>
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </Button>
        </CollapsibleTrigger>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={connection.state === 'connected' ? 'default' : connection.state === 'error' ? 'destructive' : 'secondary'}>
            {connection.state === 'connected' && <CheckCircle2 className="mr-1 h-3 w-3" />}
            {connection.state === 'error' && <CircleAlert className="mr-1 h-3 w-3" />}
            {statusText}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => void testConnection()} disabled={testing}>
            {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Test Connection
          </Button>
          <Button size="sm" variant="outline" onClick={openKeyConfig}>
            <Settings2 className="mr-2 h-4 w-4" />API key{configured ? '' : ' not set'}
          </Button>
        </div>
      </div>
      {testError && <p role="alert" className="px-4 pb-3 text-sm text-destructive">{testError}</p>}
      <CollapsibleContent className="border-t px-4 pb-4">
        <p className="py-3 text-xs text-muted-foreground">
          Requests are sent to <code>zscribe-s.lovable.app</code>. Authorization values and answer text are never written to this log.
        </p>
        <ScrollArea className="h-72 rounded-lg border">
          <div className="min-w-[760px] divide-y">
            {!entries.length && <p className="p-4 text-sm text-muted-foreground">No API activity yet. Test the connection or open Live questions.</p>}
            {[...entries].reverse().map((entry, index) => (
              <div key={`${entry.requestId}-${entry.kind}-${index}`} className="grid grid-cols-[82px_82px_minmax(130px,1fr)_112px_64px_minmax(180px,1.3fr)] items-start gap-2 px-3 py-2 text-xs">
                <time dateTime={entry.timestamp} className="text-muted-foreground">{formatTime(entry.timestamp)}</time>
                <span className={`inline-flex items-center gap-1 font-semibold ${
                  entry.kind === 'success' ? 'text-stat-green' : entry.kind === 'error' ? 'text-destructive' : 'text-muted-foreground'
                }`}>
                  {entry.kind === 'pending' && <Loader2 className="h-3 w-3 animate-spin" />}
                  {entry.kind === 'success' && <CheckCircle2 className="h-3 w-3" />}
                  {entry.kind === 'error' && <CircleAlert className="h-3 w-3" />}
                  {entry.kind}
                </span>
                <code className="truncate" title={entry.requestId}>{entry.requestId}</code>
                <span className="font-medium">{entry.method} {entry.endpoint}</span>
                <span>{entry.status ?? '—'}</span>
                <span className="break-words text-muted-foreground">
                  {entry.summary}{entry.latencyMs !== undefined ? ` · ${entry.latencyMs} ms` : ''}
                </span>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CollapsibleContent>
    </Collapsible>

    <Dialog open={configOpen} onOpenChange={setConfigOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Paper Practice API key</DialogTitle>
          <DialogDescription>
            The build environment key takes precedence. A saved browser key is used only when no build-time key is configured.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="paper-practice-api-key">API key</Label>
          <div className="flex gap-2">
            <Input id="paper-practice-api-key" type={showKey ? 'text' : 'password'} autoComplete="off" value={keyDraft} onChange={event => setKeyDraft(event.target.value)} />
            <Button type="button" variant="outline" size="icon" aria-label={showKey ? 'Hide API key' : 'Show API key'} onClick={() => setShowKey(value => !value)}>
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
          {configError && <p role="alert" className="text-sm text-destructive">{configError}</p>}
          <p className="text-xs text-muted-foreground">Browser-saved keys are stored on this device. Use only a key intended for client-side use.</p>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={resetKey}>Reset saved key</Button>
          <Button type="button" onClick={saveKey}>Save key</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
