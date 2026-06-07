import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Database, RefreshCw } from 'lucide-react';
import { wordlistsApi } from '../lib/api';

const CATEGORY_COLORS: Record<string, string> = {
  sqli: 'text-accent-red border-accent-red/30 bg-accent-red/10',
  xss: 'text-accent-orange border-accent-orange/30 bg-accent-orange/10',
  paths: 'text-accent-purple border-accent-purple/30 bg-accent-purple/10',
  passwords: 'text-accent-yellow border-accent-yellow/30 bg-accent-yellow/10',
  usernames: 'text-accent-cyan border-accent-cyan/30 bg-accent-cyan/10',
  custom: 'text-text-secondary border-border-base bg-surface-3',
};

export default function WordlistsPage() {
  const { data: wordlists, isLoading } = useQuery({
    queryKey: ['wordlists'],
    queryFn: wordlistsApi.list,
  });

  const grouped = (wordlists ?? []).reduce((acc, wl) => {
    acc[wl.category] = acc[wl.category] ?? [];
    acc[wl.category].push(wl);
    return acc;
  }, {} as Record<string, import("@api-abuse/shared").Wordlist[]>);

  return (
    <div className="p-6 space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-terminal font-bold text-text-primary flex items-center gap-2">
            <BookOpen size={20} className="text-accent-purple" />
            Wordlists
          </h1>
          <p className="text-xs text-text-dim font-terminal mt-1">
            Attack payloads and dictionary files used by scenarios
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-text-dim font-terminal text-sm">
          <RefreshCw size={14} className="animate-spin mr-2" /> Loading...
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([category, wls]) => (
            <div key={category}>
              <div className="font-terminal text-xs text-text-secondary uppercase tracking-wider mb-3 flex items-center gap-2">
                <span className={`attack-badge ${CATEGORY_COLORS[category] ?? ''}`}>{category}</span>
                <span className="text-text-dim">{(wls ?? []).length} list{(wls ?? []).length !== 1 ? 's' : ''}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(wls ?? []).map((wl) => (
                  <div key={wl.id} className="panel p-4">
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded border ${CATEGORY_COLORS[wl.category]} shrink-0`}>
                        <Database size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-terminal text-sm text-text-primary truncate">{wl.name}</div>
                        <div className="font-terminal text-xs text-text-dim mt-0.5">{wl.description}</div>
                        <div className="flex items-center gap-3 mt-2 font-terminal text-xs text-text-secondary">
                          <span>{wl.itemCount.toLocaleString()} entries</span>
                          <span className="text-text-dim">{wl.filePath.replace('builtin:', '')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
