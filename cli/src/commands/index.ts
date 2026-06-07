import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { api } from '../lib/apiClient.js';
import { buildCampaignsTable, buildAlertsTable } from '../lib/display.js';

// ── Campaign commands ────────────────────────────────────────
export function registerCampaignCommands(program: Command): void {
  const cmd = program.command('campaign').alias('camp').description('Manage campaigns');

  cmd
    .command('list')
    .alias('ls')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const spinner = ora('Fetching campaigns…').start();
      try {
        const { data } = await api.campaigns.list();
        spinner.stop();
        if (opts.json) { console.log(JSON.stringify(data, null, 2)); return; }
        if (data.length === 0) { console.log(chalk.dim('\n  No campaigns\n')); return; }
        console.log(chalk.bold.cyan('\n  Campaigns\n'));
        console.log(buildCampaignsTable(data).toString());
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('create')
    .requiredOption('-n, --name <name>', 'Campaign name')
    .option('-d, --description <desc>', 'Description', '')
    .option('-s, --scenarios <ids>', 'Comma-separated scenario IDs')
    .action(async (opts) => {
      const spinner = ora('Creating…').start();
      try {
        const scenarioIds = opts.scenarios ? opts.scenarios.split(',').map((s: string) => s.trim()) : [];
        const campaign = await api.campaigns.create({
          name: opts.name,
          description: opts.description,
          scenarios: scenarioIds,
        });
        spinner.succeed(chalk.green(`Campaign created: ${campaign.id}`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('start <id>')
    .action(async (id) => {
      const spinner = ora('Starting campaign…').start();
      try {
        await api.campaigns.start(id);
        spinner.succeed(chalk.green('Campaign started'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('stop <id>')
    .action(async (id) => {
      const spinner = ora('Stopping…').start();
      try {
        await api.campaigns.stop(id);
        spinner.succeed(chalk.yellow('Campaign stopped'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('delete <id>')
    .alias('rm')
    .action(async (id) => {
      const spinner = ora('Deleting…').start();
      try {
        await api.campaigns.delete(id);
        spinner.succeed(chalk.green('Campaign deleted'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });
}

// ── Alert commands ───────────────────────────────────────────
export function registerAlertCommands(program: Command): void {
  const cmd = program.command('alert').alias('al').description('Manage alerts');

  cmd
    .command('list')
    .alias('ls')
    .option('--active', 'Show only active alerts')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const spinner = ora('Fetching alerts…').start();
      try {
        const { data } = await api.alerts.list(opts.active);
        spinner.stop();
        if (opts.json) { console.log(JSON.stringify(data, null, 2)); return; }
        const activeCount = data.filter((a) => !a.resolvedAt).length;
        if (activeCount > 0) {
          console.log(chalk.red.bold(`\n  ⚠  ${activeCount} active alert${activeCount !== 1 ? 's' : ''} require attention!\n`));
        }
        if (data.length === 0) { console.log(chalk.dim('\n  No alerts found\n')); return; }
        console.log(chalk.bold.cyan('\n  Alerts\n'));
        console.log(buildAlertsTable(data).toString());
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('acknowledge <id>')
    .alias('ack')
    .action(async (id) => {
      const spinner = ora('Acknowledging…').start();
      try {
        await api.alerts.acknowledge(id);
        spinner.succeed(chalk.yellow('Alert acknowledged'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  cmd
    .command('resolve <id>')
    .action(async (id) => {
      const spinner = ora('Resolving…').start();
      try {
        await api.alerts.resolve(id);
        spinner.succeed(chalk.green('Alert resolved'));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  // Alert rules
  const ruleCmd = cmd.command('rule').description('Manage alert rules');

  ruleCmd
    .command('list')
    .alias('ls')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const spinner = ora('Fetching rules…').start();
      try {
        const rules = await api.alertRules.list();
        spinner.stop();
        if (opts.json) { console.log(JSON.stringify(rules, null, 2)); return; }
        console.log(chalk.bold.cyan('\n  Alert Rules\n'));
        for (const r of rules) {
          const status = r.enabled ? chalk.green('● enabled') : chalk.dim('○ disabled');
          console.log(
            `  ${status}  ${chalk.white(r.name.padEnd(30))}  ` +
            `${chalk.magenta(r.metric.padEnd(20))} ${chalk.dim(r.operator)} ${chalk.yellow(String(r.threshold))}  ` +
            `${chalk.dim('fires: ' + r.triggerCount)}`
          );
        }
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });

  ruleCmd
    .command('toggle <id>')
    .description('Toggle rule enabled/disabled')
    .action(async (id) => {
      const spinner = ora('Toggling…').start();
      try {
        const rule = await api.alertRules.list().then((rules) => rules.find((r) => r.id === id));
        if (!rule) throw new Error('Rule not found');
        await api.alertRules.update(id, { enabled: !rule.enabled });
        spinner.succeed(chalk.green(`Rule ${!rule.enabled ? 'enabled' : 'disabled'}`));
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });
}

// ── Status / dashboard commands ──────────────────────────────
export function registerStatusCommands(program: Command): void {
  program
    .command('status')
    .alias('st')
    .description('Show system status and live dashboard')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      const spinner = ora('Fetching status…').start();
      try {
        const [stats, liveStates, alerts] = await Promise.all([
          api.stats(),
          api.live(),
          api.alerts.list(true).then((r) => r.data),
        ]);
        spinner.stop();

        if (opts.json) {
          console.log(JSON.stringify({ stats, liveStates, alerts }, null, 2));
          return;
        }

        console.log(chalk.bold.cyan('\n  System Status\n'));
        console.log(`  Active scenarios:  ${chalk.greenBright.bold(String(stats.activeScenarios))}`);
        console.log(`  Active campaigns:  ${chalk.cyan(String(stats.activeCampaigns))}`);
        console.log(`  Requests/sec:      ${chalk.yellow(stats.requestsPerSecond.toFixed(1))}`);
        console.log(`  Total (session):   ${chalk.white(stats.totalRequestsToday.toLocaleString())}`);
        console.log(`  Avg response:      ${chalk.cyan(stats.avgResponseTime.toFixed(0) + 'ms')}`);
        console.log(`  Success rate:      ${chalk[stats.successRate > 0.7 ? 'green' : 'red'](((stats.successRate) * 100).toFixed(1) + '%')}`);
        console.log(`  Blocked rate:      ${chalk.yellow(((stats.blockedRate) * 100).toFixed(1) + '%')}`);
        console.log(`  Active alerts:     ${chalk[stats.activeAlerts > 0 ? 'red' : 'green'](String(stats.activeAlerts))}`);

        if (liveStates.length > 0) {
          console.log(chalk.bold.cyan('\n  Running Scenarios\n'));
          for (const state of liveStates) {
            const m = state.metrics;
            const statusIcon = state.status === 'running' ? chalk.green('●') : chalk.yellow('◐');
            console.log(
              `  ${statusIcon} ${chalk.dim(state.scenarioId.substring(0, 8))}  ` +
              `rps: ${chalk.yellow(m.requestsPerSecond.toFixed(1)).padEnd(12)}  ` +
              `success: ${chalk.green(((m.successRate) * 100).toFixed(1) + '%').padEnd(10)}  ` +
              `lat: ${chalk.cyan(m.avgResponseTimeMs.toFixed(0) + 'ms')}`
            );
          }
        }

        if (alerts.length > 0) {
          console.log(chalk.bold.red(`\n  ⚠  ${alerts.length} Active Alert${alerts.length !== 1 ? 's' : ''}\n`));
          for (const alert of alerts.slice(0, 5)) {
            console.log(`  ${chalk.red('►')} [${chalk.bold(alert.severity.toUpperCase())}] ${chalk.white(alert.ruleName)}: ${chalk.dim(alert.message)}`);
          }
        }

        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red('Cannot connect to server: ' + err.message));
        console.log(chalk.dim('\n  Start server with: cd server && npm run dev\n'));
        process.exit(1);
      }
    });

  program
    .command('health')
    .description('Check server health')
    .action(async () => {
      const spinner = ora('Checking health…').start();
      try {
        const { fetch } = await import('undici');
        const { getBaseUrl } = await import('../lib/apiClient.js');
        const res = await (fetch as any)(`${getBaseUrl()}/health`);
        const data = await res.json() as { status: string; version: string; db: string; uptime: number };
        spinner.stop();

        const icon = data.status === 'ok' ? chalk.green('✓') : chalk.red('✗');
        console.log(`\n  ${icon} Server: ${data.status === 'ok' ? chalk.green('healthy') : chalk.red('unhealthy')}`);
        console.log(`  Version:  ${chalk.cyan(data.version)}`);
        console.log(`  Database: ${data.db === 'connected' ? chalk.green('connected') : chalk.red(data.db)}`);
        console.log(`  Uptime:   ${chalk.yellow(Math.floor(data.uptime) + 's')}\n`);
      } catch {
        spinner.fail(chalk.red('Server is not reachable'));
        process.exit(1);
      }
    });
}

// ── Wordlists commands ───────────────────────────────────────
export function registerWordlistCommands(program: Command): void {
  const cmd = program.command('wordlist').alias('wl').description('Manage wordlists');

  cmd
    .command('list')
    .alias('ls')
    .action(async () => {
      const spinner = ora('Fetching wordlists…').start();
      try {
        const wordlists = await api.wordlists.list();
        spinner.stop();
        console.log(chalk.bold.cyan('\n  Wordlists\n'));
        for (const wl of wordlists) {
          console.log(
            `  ${chalk.cyan(wl.id.padEnd(25))}  ` +
            `${chalk.white(wl.name.padEnd(35))}  ` +
            `${chalk.yellow(wl.itemCount.toLocaleString().padStart(6))} entries  ` +
            `${chalk.magenta('[' + wl.category + ']')}`
          );
        }
        console.log();
      } catch (err: any) {
        spinner.fail(chalk.red(err.message));
      }
    });
}
