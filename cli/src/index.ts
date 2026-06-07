#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { render } from 'ink';
import React from 'react';
import ora from 'ora';
import { api, setBaseUrl } from './lib/apiClient.js';
import { printBanner } from './lib/display.js';
import { registerScenarioCommands } from './commands/scenario.js';
import {
  registerCampaignCommands,
  registerAlertCommands,
  registerStatusCommands,
  registerWordlistCommands,
} from './commands/index.js';
import { Monitor } from './ui/Monitor.js';

const program = new Command();

program
  .name('aas')
  .description('API Abuse Simulator — CLI for controlling and monitoring attack scenarios')
  .version('1.0.0')
  .option('-H, --host <url>', 'Server URL', process.env.AAS_SERVER_URL ?? 'http://localhost:3001')
  .hook('preAction', (thisCommand) => {
    const opts = thisCommand.opts();
    if (opts.host) setBaseUrl(opts.host);
  });

// ── Global flags ─────────────────────────────────────────────
program
  .command('banner')
  .description('Print ASCII banner')
  .action(() => printBanner());

// ── Monitor (top-level shortcut) ─────────────────────────────
program
  .command('monitor')
  .alias('mon')
  .description('Open live TUI monitor for all active scenarios')
  .option('-s, --scenario <id>', 'Filter to specific scenario')
  .option('-r, --refresh <ms>', 'Refresh interval in ms', '1500')
  .action(async (opts) => {
    const { waitUntilExit } = render(
      React.createElement(Monitor, {
        scenarioIds: opts.scenario ? [opts.scenario] : undefined,
        refreshMs: parseInt(opts.refresh),
      })
    );
    await waitUntilExit();
  });

// ── Quick attack (shorthand for create + start + watch) ──────
program
  .command('attack')
  .description('Quick: create and start a scenario in one command')
  .requiredOption('-u, --url <url>', 'Target URL')
  .requiredOption('-t, --type <type>', 'Attack type', 'rate_limit_exhaustion')
  .option('-n, --name <name>', 'Scenario name', 'Quick Attack')
  .option('-p, --path <path>', 'URL path', '/')
  .option('-m, --method <method>', 'HTTP method', 'GET')
  .option('-w, --workers <n>', 'Workers', '10')
  .option('-r, --rate <n>', 'Requests/sec', '20')
  .option('-d, --duration <s>', 'Duration in seconds', '30')
  .option('--watch', 'Watch live after start', true)
  .action(async (opts) => {
    printBanner();
    const spinner = ora('Creating scenario…').start();
    try {
      const scenario = await api.scenarios.create({
        name: opts.name,
        description: 'Quick attack via CLI',
        attackType: opts.type as any,
        severity: 'medium',
        targetConfig: {
          baseUrl: opts.url,
          path: opts.path,
          method: opts.method as any,
          headers: {},
          auth: { type: 'none' },
          timeout: 10000,
          followRedirects: true,
          verifySsl: true,
        },
        attackConfig: {
          concurrentWorkers: parseInt(opts.workers),
          requestsPerSecond: parseFloat(opts.rate),
          duration: parseInt(opts.duration),
          payloadStrategy: 'random',
          jitter: 0.15,
        },
        tags: ['quick-attack', 'cli'],
      });
      spinner.text = 'Starting attack…';
      await api.scenarios.start(scenario.id);
      spinner.succeed(chalk.green(`Attack started! ID: ${scenario.id.substring(0, 8)}`));

      if (opts.watch) {
        console.log(chalk.dim('\n  Monitoring attack (press q to quit)…\n'));
        await new Promise((r) => setTimeout(r, 800));
        const { waitUntilExit } = render(
          React.createElement(Monitor, {
            scenarioIds: [scenario.id],
            refreshMs: 1000,
          })
        );
        await waitUntilExit();
      }
    } catch (err: any) {
      spinner.fail(chalk.red('Failed: ' + err.message));
    }
  });

// ── Register sub-commands ─────────────────────────────────────
registerScenarioCommands(program);
registerCampaignCommands(program);
registerAlertCommands(program);
registerStatusCommands(program);
registerWordlistCommands(program);

// ── Error handling ────────────────────────────────────────────
program.configureOutput({
  writeErr: (str) => process.stderr.write(chalk.red(str)),
});

program.parseAsync(process.argv).catch((err) => {
  console.error(chalk.red('\n  Fatal error: ' + err.message));
  process.exit(1);
});
