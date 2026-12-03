import { useEffect, useState } from 'react';
import { Cloud, Database, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DATABASE_CONFIGS, getActiveDatabase, setActiveDatabase } from '@/integrations/supabase/client';
import type { DatabaseTarget } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { canSwitchDatabase } from '@/services/databaseSwitchAccess';

export default function DatabaseSwitcher() {
  const { user, loading } = useAuth();
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [activeTarget] = useState<DatabaseTarget>(getActiveDatabase);
  const nextTarget: DatabaseTarget = activeTarget === 'lovable' ? 'external' : 'lovable';
  const activeConfig = DATABASE_CONFIGS[activeTarget];
  const NextIcon = nextTarget === 'lovable' ? Cloud : Database;
  const ActiveIcon = activeTarget === 'lovable' ? Cloud : Database;

  useEffect(() => {
    let alive = true;
    setAuthorizedUserId(null);
    if (!loading && user) {
      canSwitchDatabase(user.id).then(allowed => {
        if (alive && allowed) setAuthorizedUserId(user.id);
      });
    }
    return () => { alive = false; };
  }, [user?.id, loading]);

  const switchDatabase = async () => {
    if (!user || loading || authorizedUserId !== user.id || switching) return;
    setSwitching(true);
    try {
      if (!await canSwitchDatabase(user.id)) {
        setAuthorizedUserId(null);
        toast.error('Only administrators can switch databases.');
        return;
      }
      if (!DATABASE_CONFIGS[nextTarget].anonKey.trim()) {
        toast.error('This connection is unavailable. Your current connection is unchanged.');
        return;
      }
      setActiveDatabase(nextTarget);
    } catch {
      toast.error('Could not save the selected database in browser storage.');
    } finally {
      setSwitching(false);
    }
  };

  if (loading || !user || authorizedUserId !== user.id) return null;

  return (
    <Button
      type="button"
      variant="outline"
      onClick={switchDatabase}
      disabled={switching}
      className="h-auto w-full flex-wrap justify-between gap-3 rounded-lg border-border bg-background px-3 py-2.5 text-left hover:bg-muted"
      aria-label={`Current database: ${activeConfig.name}. Switch to ${DATABASE_CONFIGS[nextTarget].name}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <ActiveIcon className="h-4 w-4 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-foreground">{activeTarget === 'external' ? 'Personal database' : activeConfig.name}</span>
          <span className="block text-[10px] text-muted-foreground">Current connection</span>
        </span>
      </span>
      <Badge variant="secondary" className="shrink-0 gap-1">
        {switching ? <Loader2 className="h-3 w-3 animate-spin" /> : <NextIcon className="h-3 w-3" />}
        {switching ? 'Switching…' : `Switch to ${nextTarget === 'external' ? 'Personal database' : 'Lovable Cloud'}`}
      </Badge>
    </Button>
  );
}
