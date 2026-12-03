import { useEffect, useState } from 'react';
import { Activity, Check, CircleAlert, Loader2 } from 'lucide-react';
import type { PaperActivity } from './activity';

export default function ActivityLog({ events }: { events: PaperActivity[] }) {
  const [now, setNow] = useState(Date.now());
  const last = events[events.length - 1];
  const waiting = last?.kind === 'pending';

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  if (!events.length) return null;
  return <section aria-label="Paper activity" className="mt-4 space-y-3 border-y border-border py-4">
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity className="h-4 w-4 text-primary" />Paper activity</h2>
      {waiting && <span role="status" className="text-xs text-muted-foreground">Waiting for response · {Math.max(0, Math.floor((now - last.time) / 1000))}s</span>}
    </div>
    <ol aria-live="polite" aria-relevant="additions" className="max-h-64 space-y-3 overflow-y-auto pr-2">
      {[...events].reverse().map(event => <li key={event.id} className="flex items-start gap-2 text-xs">
        {event.kind === 'pending' ? <Loader2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-primary ${event.id === last?.id ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          : event.kind === 'error' ? <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
          : event.kind === 'success' ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stat-green" /> : <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        <div className="min-w-0 flex-1"><p className={event.kind === 'error' ? 'break-words text-destructive' : 'break-words text-foreground'}>{event.message}</p>
          <p className="mt-1 break-all text-muted-foreground">{new Date(event.time).toLocaleTimeString()}{event.requestId && ` · Request ${event.requestId}`}</p>
        </div>
      </li>)}
    </ol>
  </section>;
}
