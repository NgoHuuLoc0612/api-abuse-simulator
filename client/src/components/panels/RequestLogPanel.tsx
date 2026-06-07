import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, RefreshCw, Trash2, Filter } from 'lucide-react';
import { scenariosApi } from '../../lib/api';
import type { RequestRecord } from '@api-abuse/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';

function statusColor(status?: number): string {
  if (!status) return 'text-text-dim';
  if (status < 300) return 'text-accent-green';
  if (status < 400) return 'text-accent-cyan';
  if (status < 500) return 'text-accent-orange';
  return 'text-accent-red';
}

function methodColor(method: string): string {
  switch (method) {
    case 'GET': return 'text-accent-cyan';
    case 'POST': return 'text-accent-green';
    case 'PUT': return 'text-accent-yellow';
    case 'PATCH': return 'text-accent-purple';
    case 'DELETE': return 'text-accent-red';
    default: return 'text-text-secondary';
  }
}

function ExpandedRow({ record }: { record: RequestRecord }) {
  return (
    <tr>
      <td colSpan={8} className="bg-surface-0 px-6 py-3 border-b border-border-dim">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-terminal text-xs">
          <div>
            <div className="text-text-secondary uppercase tracking-wider mb-2">Request Headers</div>
            <pre className="text-text-primary bg-surface-2 rounded p-2 overflow-x-auto max-h-32 text-[10px]">
              {JSON.stringify(record.requestHeaders, null, 2)}
            </pre>
            {record.requestBody && (
              <>
                <div className="text-text-secondary uppercase tracking-wider mb-2 mt-3">Request Body</div>
                <pre className="text-accent-cyan bg-surface-2 rounded p-2 overflow-x-auto max-h-32 text-[10px]">
                  {(() => {
                    try { return JSON.stringify(JSON.parse(record.requestBody!), null, 2); }
                    catch { return record.requestBody; }
                  })()}
                </pre>
              </>
            )}
          </div>
          <div>
            <div className="text-text-secondary uppercase tracking-wider mb-2">Response Headers</div>
            <pre className="text-text-primary bg-surface-2 rounded p-2 overflow-x-auto max-h-32 text-[10px]">
              {record.responseHeaders ? JSON.stringify(record.responseHeaders, null, 2) : '—'}
            </pre>
            {record.responseBody && (
              <>
                <div className="text-text-secondary uppercase tracking-wider mb-2 mt-3">Response Body (truncated)</div>
                <pre className={`${statusColor(record.responseStatus)} bg-surface-2 rounded p-2 overflow-x-auto max-h-32 text-[10px]`}>
                  {record.responseBody.substring(0, 500)}
                </pre>
              </>
            )}
            {record.error && (
              <>
                <div className="text-accent-red uppercase tracking-wider mb-2 mt-3">Error</div>
                <pre className="text-accent-red bg-surface-2 rounded p-2 text-[10px]">{record.error}</pre>
              </>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}

interface RequestLogPanelProps {
  scenarioId: string;
}

export function RequestLogPanel({ scenarioId }: RequestLogPanelProps) {
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'success' | 'error' | 'blocked' | 'rate-limited'>('all');
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['scenario-requests', scenarioId, page],
    queryFn: () => scenariosApi.getRequests(scenarioId, page, 50),
    refetchInterval: 3000,
  });

  const purgeMutation = useMutation({
    mutationFn: () => scenariosApi.purgeRequests(scenarioId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scenario-requests', scenarioId] });
    },
  });

  const records = data?.data ?? [];
  const meta = data?.meta;

  const filtered = records.filter((r) => {
    switch (filterStatus) {
      case 'success': return r.responseStatus && r.responseStatus < 400;
      case 'error': return !r.responseStatus || r.responseStatus >= 400;
      case 'blocked': return r.blocked;
      case 'rate-limited': return r.rateLimited;
      default: return true;
    }
  });

  return (
    <div className="panel flex flex-col h-full">
      <div className="panel-header shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Request Log</span>
          {meta && (
            <span className="font-terminal text-xs text-text-dim">
              {meta.total.toLocaleString()} total
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Filter buttons */}
          <div className="flex gap-1">
            {(['all', 'success', 'error', 'blocked', 'rate-limited'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilterStatus(f)}
                className={`font-terminal text-[10px] px-2 py-1 rounded border transition-colors ${
                  filterStatus === f
                    ? 'border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                    : 'border-border-dim text-text-dim hover:border-border-base hover:text-text-secondary'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <button
            onClick={() => refetch()}
            className="p-1.5 rounded border border-border-dim text-text-dim hover:text-accent-cyan hover:border-accent-cyan/30 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={12} />
          </button>
          <button
            onClick={() => purgeMutation.mutate()}
            className="p-1.5 rounded border border-border-dim text-text-dim hover:text-accent-red hover:border-accent-red/30 transition-colors"
            title="Purge logs"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="overflow-auto flex-1">
        {isLoading ? (
          <div className="flex items-center justify-center h-24 text-text-dim font-terminal text-xs">
            <RefreshCw size={12} className="animate-spin mr-2" /> Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center h-24 text-text-dim font-terminal text-xs">
            No requests yet
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-6"></th>
                <th>Timestamp</th>
                <th>Worker</th>
                <th>Method</th>
                <th>URL</th>
                <th>Status</th>
                <th>Time</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <React.Fragment key={r.id}>
                  <tr
                    className="cursor-pointer"
                    onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                  >
                    <td>
                      {expandedId === r.id
                        ? <ChevronDown size={10} className="text-accent-cyan" />
                        : <ChevronRight size={10} className="text-text-dim" />}
                    </td>
                    <td className="text-text-dim text-[10px]">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="text-text-secondary">W{r.workerIndex}</td>
                    <td className={`font-bold ${methodColor(r.method)}`}>{r.method}</td>
                    <td className="text-text-primary max-w-[200px] truncate" title={r.url}>
                      {r.url.replace(/^https?:\/\/[^/]+/, '')}
                    </td>
                    <td className={`font-bold ${statusColor(r.responseStatus)}`}>
                      {r.responseStatus ?? 'ERR'}
                    </td>
                    <td className={`${(r.responseTimeMs ?? 0) > 2000 ? 'text-accent-red' : (r.responseTimeMs ?? 0) > 500 ? 'text-accent-orange' : 'text-text-secondary'}`}>
                      {r.responseTimeMs ?? 0}ms
                    </td>
                    <td>
                      <div className="flex gap-1">
                        {r.blocked && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-accent-red/10 text-accent-red border border-accent-red/20">BLK</span>
                        )}
                        {r.rateLimited && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-accent-orange/10 text-accent-orange border border-accent-orange/20">RL</span>
                        )}
                        {r.error && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-accent-red/10 text-accent-red border border-accent-red/20">ERR</span>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandedId === r.id && <ExpandedRow record={r} />}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-t border-border-dim">
          <span className="font-terminal text-xs text-text-dim">
            Page {meta.page} / {meta.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn-ghost text-xs px-2 py-1 disabled:opacity-30"
            >
              Prev
            </button>
            <button
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn-ghost text-xs px-2 py-1 disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
