import { useEffect, useRef } from 'react';
import type { SimulatorEvent } from '@api-abuse/shared';
import { useSimulatorStore } from '../stores/simulatorStore';

export function useSSE(options?: { scenarioId?: string; campaignId?: string }) {
  const { addEvent, updateRunState, setSseConnected, addToast, setActiveAlertCount } =
    useSimulatorStore();
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number>();

  useEffect(() => {
    const params = new URLSearchParams();
    if (options?.scenarioId) params.set('scenarioId', options.scenarioId);
    if (options?.campaignId) params.set('campaignId', options.campaignId);

    function connect() {
      const url = `/api/sse/events${params.toString() ? '?' + params.toString() : ''}`;
      const es = new EventSource(url);
      esRef.current = es;

      es.onopen = () => {
        setSseConnected(true);
      };

      es.onmessage = (e) => {
        try {
          const event: SimulatorEvent = JSON.parse(e.data);
          if (!event.type) return; // Skip non-event messages like 'connected'

          addEvent(event);

          // Handle specific event types
          switch (event.type) {
            case 'metrics_update': {
              const metrics = event.data as any;
              if (event.scenarioId) {
                const existing = useSimulatorStore.getState().runStates[event.scenarioId];
                if (existing) {
                  updateRunState({ ...existing, metrics });
                }
              }
              break;
            }

            case 'scenario_started':
              addToast({
                type: 'info',
                title: 'Scenario Started',
                description: (event.data.scenarioName as string) ?? event.scenarioId,
              });
              break;

            case 'scenario_completed':
              addToast({
                type: 'success',
                title: 'Scenario Completed',
                description: event.scenarioId,
              });
              break;

            case 'scenario_aborted':
              addToast({
                type: 'warning',
                title: 'Scenario Aborted',
                description: event.scenarioId,
              });
              break;

            case 'alert_triggered': {
              const alert = event.data as any;
              addToast({
                type: alert.severity === 'critical' || alert.severity === 'high' ? 'error' : 'warning',
                title: `Alert: ${alert.ruleName ?? 'Unknown'}`,
                description: alert.message ?? '',
              });
              setActiveAlertCount(useSimulatorStore.getState().activeAlertCount + 1);
              break;
            }

            case 'rate_limit_detected':
              addToast({
                type: 'warning',
                title: 'Rate Limit Detected',
                description: `Status ${event.data.status} on ${event.data.url}`,
              });
              break;

            case 'block_detected':
              addToast({
                type: 'error',
                title: 'Request Blocked',
                description: `Status ${event.data.status}`,
              });
              break;
          }
        } catch (err) {
          // Ignore parse errors
        }
      };

      es.onerror = () => {
        setSseConnected(false);
        es.close();
        // Reconnect after 3s
        reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
      };
    }

    connect();

    return () => {
      esRef.current?.close();
      clearTimeout(reconnectTimeoutRef.current);
      setSseConnected(false);
    };
  }, [options?.scenarioId, options?.campaignId]);
}
