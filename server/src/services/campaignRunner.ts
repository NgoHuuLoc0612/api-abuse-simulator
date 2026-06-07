import pino from 'pino';
import { CampaignRepo, ScenarioRepo } from '../db/repositories';
import { scenarioRunner } from './engine';
import { eventBus } from '../events/eventBus';
import type { Campaign } from '@api-abuse/shared';

const logger = pino({ name: 'campaign-runner' });

export class CampaignRunner {
  private activeCampaigns: Set<string> = new Set();

  async start(campaignId: string): Promise<void> {
    const campaign = CampaignRepo.getById(campaignId);
    if (!campaign) throw new Error(`Campaign ${campaignId} not found`);
    if (this.activeCampaigns.has(campaignId)) throw new Error(`Campaign ${campaignId} already running`);

    this.activeCampaigns.add(campaignId);
    CampaignRepo.update(campaignId, { status: 'running', startTime: new Date().toISOString() });

    eventBus.emitEvent('campaign_started', {
      campaignId,
      data: { name: campaign.name, scenarioCount: campaign.scenarios.length },
    });

    logger.info({ campaignId, name: campaign.name }, 'Campaign started');

    const scenarioPromises: Promise<void>[] = [];

    for (const scenarioId of campaign.scenarios) {
      const scenario = ScenarioRepo.getById(scenarioId);
      if (!scenario) {
        logger.warn({ scenarioId }, 'Scenario not found in campaign, skipping');
        continue;
      }

      scenarioPromises.push(
        scenarioRunner.start(scenario).catch((err) => {
          logger.error({ err, scenarioId, campaignId }, 'Scenario failed in campaign');
        })
      );
    }

    try {
      await Promise.all(scenarioPromises);
    } finally {
      // Aggregate final stats before removing from active set
      let totalRequests = 0;
      let successfulRequests = 0;
      let failedRequests = 0;
      let blockedRequests = 0;

      for (const scenarioId of campaign.scenarios) {
        const state = scenarioRunner.getState(scenarioId);
        if (state) {
          totalRequests += state.metrics.totalRequests;
          successfulRequests += Math.floor(state.metrics.totalRequests * state.metrics.successRate);
          failedRequests += Math.floor(state.metrics.totalRequests * state.metrics.errorRate);
          blockedRequests += Math.floor(state.metrics.totalRequests * state.metrics.blockedRate);
        }
      }

      CampaignRepo.update(campaignId, {
        status: 'completed',
        endTime: new Date().toISOString(),
        totalRequests,
        successfulRequests,
        failedRequests,
        blockedRequests,
      });

      // Only remove from active set AFTER the DB has been updated
      this.activeCampaigns.delete(campaignId);

      eventBus.emitEvent('campaign_completed', {
        campaignId,
        data: { totalRequests, successfulRequests, failedRequests, blockedRequests },
      });

      logger.info({ campaignId }, 'Campaign completed');
    }
  }

  stop(campaignId: string): void {
    const campaign = CampaignRepo.getById(campaignId);
    if (!campaign) return;

    for (const scenarioId of campaign.scenarios) {
      scenarioRunner.stop(scenarioId);
    }

    this.activeCampaigns.delete(campaignId);
    CampaignRepo.update(campaignId, { status: 'aborted', endTime: new Date().toISOString() });
    logger.info({ campaignId }, 'Campaign stopped');
  }

  isActive(campaignId: string): boolean {
    return this.activeCampaigns.has(campaignId);
  }

  getActiveCampaigns(): string[] {
    return Array.from(this.activeCampaigns);
  }
}

export const campaignRunner = new CampaignRunner();
