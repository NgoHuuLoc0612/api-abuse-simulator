import EventEmitter from 'eventemitter3';
import { v4 as uuidv4 } from 'uuid';
import type { SimulatorEvent, EventType } from '@api-abuse/shared';

class SimulatorEventBus extends EventEmitter {
  private sseClients: Map<string, { res: any; scenarioId?: string; campaignId?: string }> = new Map();

  emitEvent(
    event: EventType,
    data: {
      scenarioId?: string;
      campaignId?: string;
      data: Record<string, unknown>;
    }
  ): void {
    const envelope: SimulatorEvent = {
      id: uuidv4(),
      type: event,
      scenarioId: data.scenarioId,
      campaignId: data.campaignId,
      timestamp: new Date().toISOString(),
      data: data.data,
    };

    // Broadcast to internal listeners
    super.emit(event, envelope);
    super.emit('*', envelope);

    // Broadcast to SSE clients
    this.broadcastSSE(envelope);
  }

  addSSEClient(
    clientId: string,
    res: any,
    filters?: { scenarioId?: string; campaignId?: string }
  ): void {
    this.sseClients.set(clientId, { res, ...filters });
  }

  removeSSEClient(clientId: string): void {
    this.sseClients.delete(clientId);
  }

  private broadcastSSE(event: SimulatorEvent): void {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const [clientId, client] of this.sseClients) {
      try {
        const scenarioMatch =
          !client.scenarioId ||
          !event.scenarioId ||
          client.scenarioId === event.scenarioId;
        const campaignMatch =
          !client.campaignId ||
          !event.campaignId ||
          client.campaignId === event.campaignId;

        if (scenarioMatch && campaignMatch) {
          client.res.write(payload);
        }
      } catch {
        this.sseClients.delete(clientId);
      }
    }
  }

  getSSEClientCount(): number {
    return this.sseClients.size;
  }
}

export const eventBus = new SimulatorEventBus();
