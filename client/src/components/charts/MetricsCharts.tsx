import React, { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { AggregatedMetrics } from '@api-abuse/shared';

const THEME = {
  bg: 'transparent',
  text: '#8892a4',
  textBright: '#e2e8f0',
  grid: '#1e2535',
  cyan: '#00d4ff',
  green: '#00ff88',
  red: '#ff3860',
  orange: '#ff8c42',
  purple: '#a855f7',
  yellow: '#ffd700',
};

// Safe number helper — converts null/undefined/NaN to 0
function n(v: any, decimals?: number): number {
  const num = Number(v);
  if (!isFinite(num)) return 0;
  return decimals !== undefined ? parseFloat(num.toFixed(decimals)) : num;
}

// Safe object — returns {} when null/undefined
function safeObj(v: any): Record<string, number> {
  if (v == null || typeof v !== 'object' || Array.isArray(v)) return {};
  return v;
}

const BASE_TOOLTIP = {
  backgroundColor: '#1c2030',
  borderColor: '#2a3045',
  borderWidth: 1,
  textStyle: { color: '#e2e8f0', fontFamily: 'JetBrains Mono, monospace', fontSize: 11 },
};

const GRID = { left: 50, right: 20, top: 30, bottom: 40 };

// ── RPS + Response Time dual-axis ─────────────────────────────
export function RpsLatencyChart({ metrics }: { metrics: AggregatedMetrics[] }) {
  const safe = useMemo(() => (metrics ?? []).map((m) => ({
    ...m,
    requestsPerSecond: n(m.requestsPerSecond),
    p50ResponseTimeMs: n(m.p50ResponseTimeMs),
    p95ResponseTimeMs: n(m.p95ResponseTimeMs),
    p99ResponseTimeMs: n(m.p99ResponseTimeMs),
  })), [metrics]);

  const option = useMemo(() => {
    if (safe.length === 0) return null;
    const times = safe.map((m) => {
      const d = new Date(m.windowStart);
      return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
    });
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'JetBrains Mono, monospace', color: THEME.text },
      legend: { data: ['RPS','P50','P95','P99'], textStyle: { color: THEME.text, fontSize: 11 }, top: 4 },
      tooltip: { ...BASE_TOOLTIP, trigger: 'axis' },
      grid: GRID,
      xAxis: { type: 'category', data: times, axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { show: false } },
      yAxis: [
        { type: 'value', name: 'RPS', nameTextStyle: { color: THEME.text, fontSize: 10 }, axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { lineStyle: { color: THEME.grid, type: 'dashed' } } },
        { type: 'value', name: 'ms', nameTextStyle: { color: THEME.text, fontSize: 10 }, axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { show: false } },
      ],
      series: [
        { name: 'RPS', type: 'bar', yAxisIndex: 0, data: safe.map((m) => m.requestsPerSecond.toFixed(1)), itemStyle: { color: `${THEME.cyan}88` }, emphasis: { itemStyle: { color: THEME.cyan } } },
        { name: 'P50', type: 'line', yAxisIndex: 1, data: safe.map((m) => m.p50ResponseTimeMs.toFixed(0)), smooth: true, lineStyle: { color: THEME.green, width: 1.5 }, itemStyle: { color: THEME.green }, showSymbol: false },
        { name: 'P95', type: 'line', yAxisIndex: 1, data: safe.map((m) => m.p95ResponseTimeMs.toFixed(0)), smooth: true, lineStyle: { color: THEME.orange, width: 1.5 }, itemStyle: { color: THEME.orange }, showSymbol: false },
        { name: 'P99', type: 'line', yAxisIndex: 1, data: safe.map((m) => m.p99ResponseTimeMs.toFixed(0)), smooth: true, lineStyle: { color: THEME.red, width: 1.5, type: 'dashed' }, itemStyle: { color: THEME.red }, showSymbol: false },
      ],
    };
  }, [safe]);

  if (!option) return <div className="flex items-center justify-center h-48 text-text-dim font-terminal text-xs">No data yet</div>;
  return <ReactECharts option={option} style={{ height: '220px' }} opts={{ renderer: 'svg' }} notMerge />;
}

// ── Status code distribution donut ────────────────────────────
export function StatusCodeDonut({ distribution }: { distribution: Record<string, number> | null | undefined }) {
  const safe = safeObj(distribution);

  const option = useMemo(() => {
    const colorMap: Record<string, string> = { '2': THEME.green, '3': THEME.cyan, '4': THEME.orange, '5': THEME.red, 'e': '#666' };
    const grouped: Record<string, number> = {};
    for (const [code, count] of Object.entries(safe)) {
      const cnt = n(count);
      if (cnt === 0) continue;
      const group = code === 'error' || code === 'null' ? 'error' : (code[0] + 'xx');
      grouped[group] = (grouped[group] ?? 0) + cnt;
    }
    if (Object.keys(grouped).length === 0) return null;
    const data = Object.entries(grouped).map(([name, value]) => ({
      name,
      value,
      itemStyle: { color: colorMap[name === 'error' ? 'e' : name[0]] ?? '#888' },
    }));
    return {
      backgroundColor: 'transparent',
      tooltip: { ...BASE_TOOLTIP },
      series: [{
        type: 'pie',
        radius: ['50%','80%'],
        center: ['50%','50%'],
        data,
        label: { show: true, formatter: '{b}: {d}%', color: THEME.text, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
        emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0,212,255,0.3)' } },
      }],
    };
  }, [safe]);

  if (!option) return <div className="flex items-center justify-center h-36 text-text-dim font-terminal text-xs">No status data</div>;
  return <ReactECharts option={option} style={{ height: '200px' }} opts={{ renderer: 'svg' }} notMerge />;
}

// ── Success vs Error vs Blocked area chart ────────────────────
export function OutcomeAreaChart({ metrics }: { metrics: AggregatedMetrics[] }) {
  const safe = useMemo(() => (metrics ?? []).map((m) => ({
    ...m,
    successCount: n(m.successCount),
    errorCount: n(m.errorCount),
    blockedCount: n(m.blockedCount),
    rateLimitedCount: n(m.rateLimitedCount),
  })), [metrics]);

  const option = useMemo(() => {
    if (safe.length === 0) return null;
    const times = safe.map((m) => {
      const d = new Date(m.windowStart);
      return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    });
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'JetBrains Mono, monospace', color: THEME.text },
      legend: { data: ['Success','Error','Blocked','Rate Limited'], textStyle: { color: THEME.text, fontSize: 11 }, top: 4 },
      tooltip: { ...BASE_TOOLTIP, trigger: 'axis' },
      grid: GRID,
      xAxis: { type: 'category', data: times, axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { show: false } },
      yAxis: { type: 'value', axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { lineStyle: { color: THEME.grid, type: 'dashed' } } },
      series: [
        { name: 'Success', type: 'line', stack: 'total', areaStyle: { color: `${THEME.green}22` }, lineStyle: { color: THEME.green, width: 1 }, data: safe.map((m) => m.successCount), showSymbol: false, smooth: true },
        { name: 'Error', type: 'line', stack: 'total', areaStyle: { color: `${THEME.red}22` }, lineStyle: { color: THEME.red, width: 1 }, data: safe.map((m) => m.errorCount), showSymbol: false, smooth: true },
        { name: 'Blocked', type: 'line', stack: 'total', areaStyle: { color: `${THEME.orange}22` }, lineStyle: { color: THEME.orange, width: 1 }, data: safe.map((m) => m.blockedCount), showSymbol: false, smooth: true },
        { name: 'Rate Limited', type: 'line', stack: 'total', areaStyle: { color: `${THEME.yellow}22` }, lineStyle: { color: THEME.yellow, width: 1 }, data: safe.map((m) => m.rateLimitedCount), showSymbol: false, smooth: true },
      ],
    };
  }, [safe]);

  if (!option) return <div className="flex items-center justify-center h-36 text-text-dim font-terminal text-xs">No data yet</div>;
  return <ReactECharts option={option} style={{ height: '200px' }} opts={{ renderer: 'svg' }} notMerge />;
}

// ── Live RPS sparkline ─────────────────────────────────────────
export function RpsSparkline({ data, color = THEME.cyan }: { data: number[]; color?: string }) {
  const safeData = (data ?? []).map((v) => n(v));
  const option = useMemo(() => ({
    backgroundColor: 'transparent',
    grid: { left: 0, right: 0, top: 0, bottom: 0 },
    xAxis: { type: 'category', show: false, data: safeData.map((_, i) => i) },
    yAxis: { type: 'value', show: false },
    series: [{ type: 'line', data: safeData, smooth: true, showSymbol: false, lineStyle: { color, width: 1.5 }, areaStyle: { color: `${color}22` } }],
    tooltip: { show: false },
  }), [safeData, color]);

  return <ReactECharts option={option} style={{ height: '40px', width: '100px' }} opts={{ renderer: 'svg' }} notMerge />;
}

// ── Worker activity heatmap ────────────────────────────────────
export function WorkerHeatmap({ workerData }: { workerData: { index: number; rps: number; errors: number; status: string }[] }) {
  const safe = (workerData ?? []).map((w) => ({ ...w, rps: n(w.rps), errors: n(w.errors) }));

  const option = useMemo(() => {
    if (safe.length === 0) return null;
    const maxRps = Math.max(...safe.map((w) => w.rps), 1);
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'JetBrains Mono, monospace', color: THEME.text },
      tooltip: { ...BASE_TOOLTIP },
      grid: { left: 40, right: 10, top: 20, bottom: 30 },
      xAxis: { type: 'category', data: ['RPS', 'Errors'], axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } } },
      yAxis: { type: 'category', data: safe.map((w) => `W${w.index}`), axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } } },
      visualMap: { min: 0, max: maxRps, calculable: true, orient: 'horizontal', left: 'center', bottom: 0, inRange: { color: [THEME.grid, THEME.cyan] }, textStyle: { color: THEME.text, fontSize: 10 } },
      series: [{
        type: 'heatmap',
        data: safe.flatMap((w) => [
          [0, w.index, w.rps.toFixed(1)],
          [1, w.index, w.errors],
        ]),
        label: { show: true, color: THEME.textBright, fontSize: 9 },
        emphasis: { itemStyle: { shadowBlur: 10 } },
      }],
    };
  }, [safe]);

  if (!option) return <div className="flex items-center justify-center h-20 text-text-dim font-terminal text-xs">No workers</div>;
  return <ReactECharts option={option} style={{ height: `${Math.max(safe.length * 28 + 60, 120)}px` }} opts={{ renderer: 'svg' }} notMerge />;
}

// ── Bytes transferred bar chart ───────────────────────────────
export function BytesChart({ metrics }: { metrics: AggregatedMetrics[] }) {
  const safe = useMemo(() => (metrics ?? []).map((m) => ({ ...m, bytesTransferred: n(m.bytesTransferred) })), [metrics]);

  const option = useMemo(() => {
    if (safe.length === 0) return null;
    const times = safe.map((m) => {
      const d = new Date(m.windowStart);
      return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    });
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'JetBrains Mono, monospace', color: THEME.text },
      tooltip: {
        ...BASE_TOOLTIP, trigger: 'axis',
        formatter: (params: any) => {
          const v = n(params?.[0]?.value);
          return v > 1_048_576 ? `${(v/1_048_576).toFixed(2)} MB` : v > 1024 ? `${(v/1024).toFixed(2)} KB` : `${v} B`;
        },
      },
      grid: GRID,
      xAxis: { type: 'category', data: times, axisLabel: { color: THEME.text, fontSize: 10 }, axisLine: { lineStyle: { color: THEME.grid } }, splitLine: { show: false } },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: THEME.text, fontSize: 10,
          formatter: (v: number) => v > 1_048_576 ? `${(v/1_048_576).toFixed(1)}MB` : v > 1024 ? `${(v/1024).toFixed(1)}KB` : `${v}B`,
        },
        axisLine: { lineStyle: { color: THEME.grid } },
        splitLine: { lineStyle: { color: THEME.grid, type: 'dashed' } },
      },
      series: [{ type: 'bar', data: safe.map((m) => m.bytesTransferred), itemStyle: { color: `${THEME.purple}88`, borderRadius: [2,2,0,0] }, emphasis: { itemStyle: { color: THEME.purple } } }],
    };
  }, [safe]);

  if (!option) return <div className="flex items-center justify-center h-36 text-text-dim font-terminal text-xs">No data yet</div>;
  return <ReactECharts option={option} style={{ height: '180px' }} opts={{ renderer: 'svg' }} notMerge />;
}
