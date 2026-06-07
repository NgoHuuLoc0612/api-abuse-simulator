import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { render } from 'ink';
import React from 'react';
import { api } from '../lib/apiClient.js';
import {
  buildScenariosTable, buildMetricsTable, printBanner,
  renderLiveStats, renderSparkline, severityColor,
} from '../lib/display.js';
import { Monitor } from '../ui/Monitor.js';

export function registerScenarioCommands(program: Command): void {
  const scenarioCmd = program
    .command('scenario')
    .alias('sc')
    .description('Manage attack scenarios');

  // ── list ─────────────────────────────────────────────────
  scenarioCmd
    .command('list')
    .alias('ls')
    .description('List all scenarios')
    .option('-s, --search <term>', 'Search by name/description')
    .option('-p, --page <n>', 'Page number', '1')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const spinner = ora('Fetching scenarios…').start();
      try {
        const { data, meta } = await api.scenarios.list(
          parseInt(opts.page), 50, opts.search
        );
        spinner.stop();

        if (opts.json) {
          console.log(JSON.stringify(data, null, 2));
          return;
        }

        if (data.length === 0) {
          console.log(chalk.dim('\n  No scenarios found. Create one with: aas scenario create\n'));
          return;
        }

        // Fetch live states
        const liveStates = await api.live().catch(() => []);
        const statesMap = Object.fromEntries(liveStates.map((s) => [s.scenarioId, s]));

        console.log(chalk.bold.cyan(`\n  Scenarios (${meta.total} total)\n`));
        console.log(buildScenariosTable(data, statesMap).toString());
        console.log(chalk.dim(`\n  Page ${meta.page}/${meta.totalPages} — use --page <n> for more\n`));
      } catch (err: any) {
        spinner.fail(chalk.red('Failed: ' + err.message));
      }
    });

  // ── get ──────────────────────────────────────────────────
  scenarioCmd
    .command('get <id>')
    .description('Get scenario details')
    .option('--json', 'Output as JSON')
    .action(async (id, opts) => {
      const spinner = ora('Fetching…').start();
      try {
        const scenario = await api.scenarios.get(id);
        spinner.stop();

        if (opts.json) {
          console.log(JSON.stringify(scenario, null, 2));
          return;
        }

        console.log(chalk.bold.cyan(`\n  Scenario: ${scenario.name}\n`));
        console.log(`  ID:          ${chalk.dim(scenario.id)}`);
        console.log(`  Attack Type: ${chalk.magenta(scenario.attackType.replace(/_/g, ' '))}`);
        console.log(`  Severity:    ${severityColor(scenario.severity)(scenario.severity)}`);
        console.log(`  Target:      ${chalk.cyan(scenario.targetConfig.method)} ${chalk.white(scenario.targetConfig.baseUrl + scenario.targetConfig.path)}`);
        console.log(`  Workers:     ${chalk.yellow(String(scenario.attackConfig.concurrentWorkers))}`);
        console.log(`  Rate:        ${chalk.yellow(String(scenario.attackConfig.requestsPerSecond ?? '∞'))} req/s`);
        console.log(`  Duration:    ${scenario.attackConfig.duration ? chalk.yellow(scenario.attackConfig.duration + 's') : chalk.dim('unlimited')}`);
        console.log(`  Tags:        ${scenario.tags.join(', ') || chalk.dim('none')}`);
        if (scenario.schedule?.enabled) {
          console.log(`  Schedule:    ${chalk.yellow(scenario.schedule.cronExpression ?? '—')} (${scenario.schedule.timezone ?? 'UTC'})`);
        }
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red('Not found: ' + err.message));
      }
    });

  // ── create ───────────────────────────────────────────────
  scenarioCmd
    .command('create')
    .description('Create a new scenario')
    .requiredOption('-n, --name <name>', 'Scenario name')
    .requiredOption('-u, --url <url>', 'Target base URL')
    .option('-p, --path <path>', 'Target path', '/')
    .option('-m, --method <method>', 'HTTP method', 'GET')
    .option('-t, --type <type>', 'Attack type', 'rate_limit_exhaustion')
    .option('-w, --workers <n>', 'Concurrent workers', '5')
    .option('-r, --rate <n>', 'Requests per second', '10')
    .option('-d, --duration <s>', 'Duration in seconds', '60')
    .option('--severity <s>', 'Severity level', 'medium')
    .option('--bearer <token>', 'Bearer auth token')
    .option('--tags <tags>', 'Comma-separated tags')
    .action(async (opts) => {
      const spinner = ora('Creating scenario…').start();
      try {
        const scenario = await api.scenarios.create({
          name: opts.name,
          description: '',
          attackType: opts.type as any,
          severity: opts.severity as any,
          targetConfig: {
            baseUrl: opts.url,
            path: opts.path,
            method: opts.method as any,
            headers: {},
            auth: opts.bearer
              ? { type: 'bearer', token: opts.bearer }
              : { type: 'none' },
            timeout: 10000,
            followRedirects: true,
            verifySsl: true,
          },
          attackConfig: {
            concurrentWorkers: parseInt(opts.workers),
            requestsPerSecond: parseFloat(opts.rate),
            duration: parseInt(opts.duration),
            payloadStrategy: 'random',
            jitter: 0.1,
          },
          tags: opts.tags ? opts.tags.split(',').map((t: string) => t.trim()) : [],
        });
        spinner.succeed(chalk.green('Scenario created!'));
        console.log(chalk.dim(`  ID: ${scenario.id}`));
        console.log(chalk.dim(`  Run with: aas scenario start ${scenario.id}`));
      } catch (err: any) {
        spinner.fail(chalk.red('Failed: ' + err.message));
      }
    });

  // ── start ────────────────────────────────────────────────
  scenarioCmd
    .command('start <id>')
    .description('Start a scenario')
    .option('--watch', 'Watch live metrics after starting')
    .action(async (id, opts) => {
      const spinner = ora('Starting scenario…').start();
      try {
        await api.scenarios.start(id);
        spinner.succeed(chalk.green(`Scenario ${chalk.bold(id.substring(0, 8))} started`));

        if (opts.watch) {
          console.log(chalk.dim('\n  Starting live monitor (press q to quit)…\n'));
          await new Promise((resolve) => setTimeout(resolve, 500));
          const { waitUntilExit } = render(
            React.createElement(Monitor, { scenarioIds: [id], refreshMs: 1000 })
          );
          await waitUntilExit();
        }
      } catch (err: any) {
        spinner.fail(chalk.red('Failed: ' + err.message));
      }
    });

  // ── pause ────────────────────────────────────────────────
  scenarioCmd
    .command('pause <id>')
    .description('Pause a running scenario')
    .action(async (id) => {
      const spinner = ora('Pausing…').start();
      try {
        await api.scenarios.pause(id);
        spinner.succeed(chalk.yellow('Scenario paused'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── resume ───────────────────────────────────────────────
  scenarioCmd
    .command('resume <id>')
    .description('Resume a paused scenario')
    .action(async (id) => {
      const spinner = ora('Resuming…').start();
      try {
        await api.scenarios.resume(id);
        spinner.succeed(chalk.green('Scenario resumed'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── stop ─────────────────────────────────────────────────
  scenarioCmd
    .command('stop <id>')
    .description('Stop a scenario')
    .action(async (id) => {
      const spinner = ora('Stopping…').start();
      try {
        await api.scenarios.stop(id);
        spinner.succeed(chalk.red('Scenario stopped'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── status ───────────────────────────────────────────────
  scenarioCmd
    .command('status <id>')
    .description('Get current run state')
    .option('--json', 'Output as JSON')
    .action(async (id, opts) => {
      const spinner = ora('Fetching state…').start();
      try {
        const state = await api.scenarios.state(id);
        spinner.stop();

        if (opts.json) {
          console.log(JSON.stringify(state, null, 2));
          return;
        }

        if (!state) {
          console.log(chalk.dim('\n  Scenario is not running\n'));
          return;
        }

        console.log(renderLiveStats(state));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── metrics ──────────────────────────────────────────────
  scenarioCmd
    .command('metrics <id>')
    .description('Show metrics time series')
    .option('-l, --limit <n>', 'Number of buckets', '20')
    .option('--json', 'Output as JSON')
    .action(async (id, opts) => {
      const spinner = ora('Fetching metrics…').start();
      try {
        const metrics = await api.scenarios.metrics(id, parseInt(opts.limit));
        spinner.stop();

        if (opts.json) {
          console.log(JSON.stringify(metrics, null, 2));
          return;
        }

        if (metrics.length === 0) {
          console.log(chalk.dim('\n  No metrics data available yet\n'));
          return;
        }

        // Sparkline overview
        const rpsValues = metrics.map((m) => m.requestsPerSecond);
        const latValues = metrics.map((m) => m.p95ResponseTimeMs);
        console.log(chalk.bold.cyan(`\n  Metrics for ${id.substring(0, 8)}\n`));
        console.log(`  RPS sparkline:     ${renderSparkline(rpsValues)}`);
        console.log(`  P95ms sparkline:   ${renderSparkline(latValues)}`);
        console.log();
        console.log(buildMetricsTable(metrics).toString());
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── delete ───────────────────────────────────────────────
  scenarioCmd
    .command('delete <id>')
    .alias('rm')
    .description('Delete a scenario')
    .option('--force', 'Skip confirmation')
    .action(async (id, opts) => {
      const spinner = ora('Deleting…').start();
      try {
        await api.scenarios.delete(id);
        spinner.succeed(chalk.green(`Scenario ${id.substring(0, 8)} deleted`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // ── watch (real-time monitor for a single scenario) ──────
  scenarioCmd
    .command('watch [id]')
    .description('Live monitor (all or specific scenario)')
    .option('-r, --refresh <ms>', 'Refresh interval in ms', '1500')
    .action(async (id, opts) => {
      console.log(chalk.dim('\n  Starting live monitor (press q to quit)…\n'));
      const { waitUntilExit } = render(
        React.createElement(Monitor, {
          scenarioIds: id ? [id] : undefined,
          refreshMs: parseInt(opts.refresh),
        })
      );
      await waitUntilExit();
    });

  // ── tail requests ────────────────────────────────────────
  scenarioCmd
    .command('tail <id>')
    .description('Tail recent requests')
    .option('-n, --count <n>', 'Number of requests', '20')
    .option('-f, --follow', 'Continuously poll')
    .action(async (id, opts) => {
      const count = parseInt(opts.count);
      const printRequests = async () => {
        const { data } = await api.scenarios.requests(id, 1, count);
        process.stdout.write('\x1b[2J\x1b[0f'); // Clear screen
        console.log(chalk.bold.cyan(`  Request Tail — ${id.substring(0, 8)} (${count} most recent)\n`));
        for (const req of data) {
          const sc = req.responseStatus ?? 0;
          const statusColor = sc < 300 ? 'green' : sc < 400 ? 'cyan' : sc < 500 ? 'yellow' : 'red';
          const flags = [
            req.blocked ? chalk.red('[BLK]') : '',
            req.rateLimited ? chalk.yellow('[RL]') : '',
            req.error ? chalk.red('[ERR]') : '',
          ].filter(Boolean).join(' ');
          console.log(
            chalk.dim(new Date(req.timestamp).toLocaleTimeString()) + '  ' +
            chalk[statusColor as keyof typeof chalk](String(sc).padStart(3)) + '  ' +
            chalk.blue(req.method.padEnd(7)) + '  ' +
            chalk.white(req.url.replace(/^https?:\/\/[^/]+/, '').substring(0, 50).padEnd(50)) + '  ' +
            chalk.cyan(`${req.responseTimeMs}ms`.padStart(8)) + '  ' +
            flags
          );
        }
      };

      await printRequests();

      if (opts.follow) {
        const interval = setInterval(printRequests, 2000);
        process.on('SIGINT', () => { clearInterval(interval); process.exit(0); });
        await new Promise(() => {}); // Keep alive
      }
    });
}
