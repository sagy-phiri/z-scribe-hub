import { useState } from 'react';
import { Cloud, Database } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DATABASE_CONFIGS, getActiveDatabase, setActiveDatabase } from '@/integrations/supabase/client';
import type { DatabaseTarget } from '@/integrations/supabase/client';

export default function DatabaseSwitcher() {
  const [activeTarget] = useState<DatabaseTarget>(getActiveDatabase);
  const nextTarget: DatabaseTarget = activeTarget === 'lovable' ? 'external' : 'lovable';
  const activeConfig = DATABASE_CONFIGS[activeTarget];
  const NextIcon = nextTarget === 'lovable' ? Cloud : Database;
  const ActiveIcon = activeTarget === 'lovable' ? Cloud : Database;

  const switchDatabase = () => {
    toast.info(`Switching database to ${DATABASE_CONFIGS[nextTarget].name}...`);
    window.setTimeout(() => {
      try {
        setActiveDatabase(nextTarget);
      } catch {
        toast.error('Could not save the selected database in browser storage.');
      }
    }, 800);
  };

  return (
    <Button
      type="button"
      variant="outline"
      onClick={switchDatabase}
      className="h-auto w-full justify-between gap-3 rounded-xl border-slate-200 bg-white px-3 py-2.5 text-left hover:bg-slate-50"
      aria-label={`Current database: ${activeConfig.name}. Switch to ${DATABASE_CONFIGS[nextTarget].name}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <ActiveIcon className={`h-4 w-4 shrink-0 ${activeTarget === 'lovable' ? 'text-emerald-600' : 'text-blue-600'}`} />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-800">{activeConfig.name}</span>
          <span className="block text-[10px] text-slate-500">Database selected</span>
        </span>
      </span>
      <Badge variant="secondary" className="shrink-0 gap-1">
        <NextIcon className="h-3 w-3" />
        Switch
      </Badge>
    </Button>
  );
}
