import { useState, useSyncExternalStore } from 'react';
import { Activity, CheckCircle2, ChevronDown, CircleAlert, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ScrollArea } from '@/components/ui/scroll-area';
import { fetchLiveQuestions } from './engine';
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
  const statusText = connection.state === 'connected'
    ? `Connected (HTTP ${connection.status})`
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
          <Badge variant="outline">Key stays server-side</Badge>
        </div>
      </div>
      {testError && <p role="alert" className="px-4 pb-3 text-sm text-destructive">{testError}</p>}
      <CollapsibleContent className="border-t px-4 pb-4">
        <p className="py-3 text-xs text-muted-foreground">
          Requests use the configured live question service. Its API key stays server-side and is never exposed in this browser or written to this log.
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

  </>;
}
