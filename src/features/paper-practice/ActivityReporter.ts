export type ActivityKind = 'pending' | 'success' | 'error' | 'info';

export interface ActivityEntry {
  timestamp: string;
  kind: ActivityKind;
  requestId: string;
  method: string;
  endpoint: string;
  status?: number;
  latencyMs?: number;
  summary: string;
}

export interface LiveConnectionStatus {
  state: 'idle' | 'connected' | 'error';
  status?: number;
  message: string;
}

const MAX_ENTRIES = 200;
const listeners = new Set<() => void>();
let entries: ActivityEntry[] = [];
let connection: LiveConnectionStatus = { state: 'idle', message: 'Not tested yet' };

function notify() {
  listeners.forEach(listener => listener());
}

export function reportActivity(entry: Omit<ActivityEntry, 'timestamp'>): ActivityEntry {
  const logged = { ...entry, timestamp: new Date().toISOString() };
  entries = [...entries, logged].slice(-MAX_ENTRIES);
  const details = {
    requestId: logged.requestId,
    method: logged.method,
    endpoint: logged.endpoint,
    status: logged.status,
    latencyMs: logged.latencyMs,
    summary: logged.summary,
  };
  if (logged.kind === 'error') console.error('[PaperPractice]', logged.kind, details);
  else console.log('[PaperPractice]', logged.kind, details);
  notify();
  return logged;
}

export function setLiveConnectionStatus(next: LiveConnectionStatus) {
  connection = next;
  notify();
}

export function getActivitySnapshot(): ActivityEntry[] {
  return entries;
}

export function getConnectionSnapshot(): LiveConnectionStatus {
  return connection;
}

export function clearActivity() {
  entries = [];
  notify();
}

export function subscribeActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
