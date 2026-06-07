import chalk from 'chalk';
import Table from 'cli-table3';
import type { AttackScenario, Campaign, Alert, AlertRule, AggregatedMetrics, ScenarioRunState } from '@api-abuse/shared';

// ── Color helpers ────────────────────────────────────────────
export function severityColor(s: string): chalk.Chalk {
  switch (s) {
    case 'critical': return chalk.red.bold;
    case 'high': return chalk.redBright;
    case 'medium': return chalk.yellow;
    case 'low': return chalk.green;
    default: return chalk.gray;
  }
}

export function statusColor(s: string): chalk.Chalk {
  switch (s) {
    case 'running': return chalk.greenBright.bold;
    case 'paused': return chalk.yellow;
    case 'completed': return chalk.cyan;
    case 'aborted': return chalk.gray;
    case 'error': return chalk.red;
    default: return chalk.dim;
  }
}

export function httpStatusColor(code?: number): chalk.Chalk {
  if (!code) return chalk.red;
  if (code < 300) return chalk.green;
  if (code < 400) return chalk.cyan;
  if (code < 500) return chalk.yellow;
  return chalk.red;
}

// ── Table builders ───────────────────────────────────────────
export function buildScenariosTable(scenarios: AttackScenario[], states: Record<string, ScenarioRunState> = {}): Table.Table {
  const table = new Table({
    head: [
      chalk.cyan('Status'),
      chalk.cyan('ID'),
      chalk.cyan('Name'),
      chalk.cyan('Attack Type'),
      chalk.cyan('Target'),
      chalk.cyan('Workers'),
      chalk.cyan('Rate'),
      chalk.cyan('Severity'),
    ],
    style: { head: [], border: ['dim'] },
    chars: {
      top: '─', 'top-mid': '┬', 'top-left': '┌', 'top-right': '┐',
      bottom: '─', 'bottom-mid': '┴', 'bottom-left': '└', 'bottom-right': '┘',
      left: '│', 'left-mid': '├', mid: '─', 'mid-mid': '┼',
      right: '│', 'right-mid': '┤', middle: '│',
    },
  });

  for (const s of scenarios) {
    const state = states[s.id];
    const status = state?.status ?? 'idle';
    table.push([
      statusColor(status)(status === 'running' ? '● ' + status : status),
      chalk.dim(s.id.substring(0, 8)),
      chalk.white(s.name),
      chalk.magenta(s.attackType.replace(/_/g, ' ')),
      chalk.dim(s.targetConfig.baseUrl.replace(/^https?:\/\//, '') + s.targetConfig.path),
      chalk.cyan(String(s.attackConfig.concurrentWorkers)),
      chalk.yellow(s.attackConfig.requestsPerSecond ? `${s.attackConfig.requestsPerSecond}/s` : '∞'),
      severityColor(s.severity)(s.severity),
    ]);
  }

  return table;
}

export function buildCampaignsTable(campaigns: Campaign[]): Table.Table {
  const table = new Table({
    head: [
      chalk.cyan('Status'), chalk.cyan('ID'), chalk.cyan('Name'),
      chalk.cyan('Scenarios'), chalk.cyan('Total Reqs'),
      chalk.cyan('Success'), chalk.cyan('Blocked'),
    ],
    style: { head: [], border: ['dim'] },
  });

  for (const c of campaigns) {
    const successRate = c.totalRequests > 0
      ? ((c.successfulRequests / c.totalRequests) * 100).toFixed(1) + '%'
      : '—';
    const blockedRate = c.totalRequests > 0
      ? ((c.blockedRequests / c.totalRequests) * 100).toFixed(1) + '%'
      : '—';
    table.push([
      statusColor(c.status)(c.status),
      chalk.dim(c.id.substring(0, 8)),
      chalk.white(c.name),
      chalk.magenta(String(c.scenarios.length)),
      chalk.cyan(c.totalRequests.toLocaleString()),
      chalk.green(successRate),
      chalk.yellow(blockedRate),
    ]);
  }

  return table;
}

export function buildAlertsTable(alerts: Alert[]): Table.Table {
  const table = new Table({
    head: [
      chalk.cyan('Severity'), chalk.cyan('Rule'),
      chalk.cyan('Message'), chalk.cyan('Value'),
      chalk.cyan('Fired At'), chalk.cyan('State'),
    ],
    style: { head: [], border: ['dim'] },
  });

  for (const a of alerts) {
    const state = a.resolvedAt ? chalk.green('resolved')
      : a.acknowledged ? chalk.yellow('ack\'d')
      : chalk.red.bold('ACTIVE');
    const val = a.currentValue > 1
      ? a.currentValue.toFixed(1)
      : `${(a.currentValue * 100).toFixed(1)}%`;

    table.push([
      severityColor(a.severity)(a.severity),
      chalk.white(a.ruleName),
      chalk.dim(a.message.substring(0, 50)),
      chalk.yellow(val),
      chalk.dim(new Date(a.triggeredAt).toLocaleString()),
      state,
    ]);
  }

  return table;
}

export function buildMetricsTable(metrics: AggregatedMetrics[]): Table.Table {
  const table = new Table({
    head: [
      chalk.cyan('Time'), chalk.cyan('RPS'), chalk.cyan('Total'),
      chalk.cyan('Success'), chalk.cyan('Errors'), chalk.cyan('Blocked'),
      chalk.cyan('P50'), chalk.cyan('P95'), chalk.cyan('P99'),
    ],
    style: { head: [], border: ['dim'] },
  });

  for (const m of metrics) {
    const time = new Date(m.windowStart).toLocaleTimeString();
    const successRate = m.totalRequests > 0 ? (m.successCount / m.totalRequests * 100).toFixed(1) + '%' : '—';
    const errorRate = m.totalRequests > 0 ? (m.errorCount / m.totalRequests * 100).toFixed(1) + '%' : '—';
    const blockedRate = m.totalRequests > 0 ? (m.blockedCount / m.totalRequests * 100).toFixed(1) + '%' : '—';
    table.push([
      chalk.dim(time),
      chalk.yellow(m.requestsPerSecond.toFixed(1)),
      chalk.white(String(m.totalRequests)),
      chalk.green(successRate),
      chalk.red(errorRate),
      chalk.yellow(blockedRate),
      chalk.cyan(`${m.p50ResponseTimeMs.toFixed(0)}ms`),
      chalk.yellow(`${m.p95ResponseTimeMs.toFixed(0)}ms`),
      chalk.red(`${m.p99ResponseTimeMs.toFixed(0)}ms`),
    ]);
  }

  return table;
}

export function renderLiveStats(state: ScenarioRunState): string {
  const m = state.metrics;
  const lines = [
    chalk.bold.cyan(`\n  ┌─ Scenario: ${state.scenarioId.substring(0, 8)} ─────────────────────────`),
    `  │ Status:   ${statusColor(state.status)(state.status.padEnd(12))} Workers: ${chalk.cyan(String(m.activeWorkers))}`,
    `  │ Total:    ${chalk.white(m.totalRequests.toLocaleString().padEnd(10))} RPS:     ${chalk.yellow(m.requestsPerSecond.toFixed(1))}`,
    `  │ Success:  ${chalk.green(`${(m.successRate * 100).toFixed(1)}%`.padEnd(10))} Errors:  ${chalk.red(`${(m.errorRate * 100).toFixed(1)}%`)}`,
    `  │ Blocked:  ${chalk.yellow(`${(m.blockedRate * 100).toFixed(1)}%`.padEnd(10))} P99:     ${chalk.cyan(`${m.p99LatencyMs.toFixed(0)}ms`)}`,
    `  │ Avg Lat:  ${chalk.cyan(`${m.avgResponseTimeMs.toFixed(0)}ms`.padEnd(10))} Bytes:   ${chalk.dim(formatBytes(m.bytesTransferred))}`,
    chalk.dim('  └────────────────────────────────────────────────'),
  ];
  return lines.join('\n');
}

export function formatBytes(bytes: number): string {
  if (bytes > 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes > 1_048_576) return `${(bytes / 1_048_576).toFixed(2)} MB`;
  if (bytes > 1_024) return `${(bytes / 1_024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function renderAsciiBar(value: number, max: number, width = 20, color: chalk.Chalk = chalk.cyan): string {
  const filled = Math.round((value / Math.max(max, 1)) * width);
  const bar = '█'.repeat(Math.min(filled, width)) + '░'.repeat(Math.max(0, width - filled));
  return color(bar);
}

export function renderSparkline(values: number[], width = 30): string {
  const chars = '▁▂▃▄▅▆▇█';
  if (values.length === 0) return '─'.repeat(width);
  const recent = values.slice(-width);
  const max = Math.max(...recent, 1);
  return recent
    .map((v) => {
      const idx = Math.min(Math.floor((v / max) * (chars.length - 1)), chars.length - 1);
      return chalk.cyan(chars[idx]);
    })
    .join('');
}

export function printBanner(): void {
  console.log(chalk.cyan.bold(`
  ░█████╗░██████╗░██╗    ░█████╗░██████╗░██╗░░░██╗░██████╗███████╗
  ██╔══██╗██╔══██╗██║    ██╔══██╗██╔══██╗██║░░░██║██╔════╝██╔════╝
  ███████║██████╔╝██║    ███████║██████╔╝██║░░░██║╚█████╗░█████╗░░
  ██╔══██║██╔═══╝░██║    ██╔══██║██╔══██╗██║░░░██║░╚═══██╗██╔══╝░░
  ██║░░██║██║░░░░░██║    ██║░░██║██████╔╝╚██████╔╝██████╔╝███████╗
  ╚═╝░░╚═╝╚═╝░░░░░╚═╝    ╚═╝░░╚═╝╚═════╝░░╚═════╝░╚═════╝░╚══════╝`));
  console.log(chalk.dim('  SIMULATOR CLI v1.0.0 — Use responsibly. For authorized testing only.\n'));
}
