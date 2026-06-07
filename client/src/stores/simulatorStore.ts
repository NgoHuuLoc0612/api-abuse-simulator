import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { ScenarioRunState, SimulatorEvent, Alert, DashboardStats } from '@api-abuse/shared';

interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

interface SimulatorStore {
  // Live run states indexed by scenarioId
  runStates: Record<string, ScenarioRunState>;
  updateRunState: (state: ScenarioRunState) => void;

  // Recent events feed
  events: SimulatorEvent[];
  addEvent: (event: SimulatorEvent) => void;
  clearEvents: () => void;

  // Active alerts count
  activeAlertCount: number;
  setActiveAlertCount: (n: number) => void;

  // Dashboard stats (live)
  dashboardStats: DashboardStats | null;
  setDashboardStats: (stats: DashboardStats) => void;

  // Toast notifications
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;

  // SSE connection status
  sseConnected: boolean;
  setSseConnected: (v: boolean) => void;

  // Selected scenario for detail view
  selectedScenarioId: string | null;
  setSelectedScenarioId: (id: string | null) => void;

  // UI preferences
  uiPrefs: {
    sidebarCollapsed: boolean;
    eventsVisible: boolean;
    chartInterval: '1m' | '5m' | '15m' | '1h';
  };
  setUiPref: <K extends keyof SimulatorStore['uiPrefs']>(key: K, value: SimulatorStore['uiPrefs'][K]) => void;
}

let toastIdCounter = 0;

export const useSimulatorStore = create<SimulatorStore>()(
  subscribeWithSelector((set, get) => ({
    runStates: {},
    updateRunState: (state) =>
      set((s) => ({ runStates: { ...s.runStates, [state.scenarioId]: state } })),

    events: [],
    addEvent: (event) =>
      set((s) => ({
        events: [event, ...s.events].slice(0, 500), // Keep last 500 events
      })),
    clearEvents: () => set({ events: [] }),

    activeAlertCount: 0,
    setActiveAlertCount: (n) => set({ activeAlertCount: n }),

    dashboardStats: null,
    setDashboardStats: (stats) => set({ dashboardStats: stats }),

    toasts: [],
    addToast: (toast) => {
      const id = String(++toastIdCounter);
      set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
      // Auto-remove after 5s
      setTimeout(() => get().removeToast(id), 5000);
    },
    removeToast: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    sseConnected: false,
    setSseConnected: (v) => set({ sseConnected: v }),

    selectedScenarioId: null,
    setSelectedScenarioId: (id) => set({ selectedScenarioId: id }),

    uiPrefs: {
      sidebarCollapsed: false,
      eventsVisible: true,
      chartInterval: '5m',
    },
    setUiPref: (key, value) =>
      set((s) => ({ uiPrefs: { ...s.uiPrefs, [key]: value } })),
  }))
);
