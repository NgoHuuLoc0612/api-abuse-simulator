import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Activity, Target, Bell, BookOpen, Radio, ChevronLeft, ChevronRight,
  Zap, Shield,
} from 'lucide-react';
import { useSimulatorStore } from '../../stores/simulatorStore';

const NAV_ITEMS = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/scenarios', icon: Activity, label: 'Scenarios' },
  { to: '/campaigns', icon: Target, label: 'Campaigns' },
  { to: '/alerts', icon: Bell, label: 'Alerts' },
  { to: '/wordlists', icon: BookOpen, label: 'Wordlists' },
];

export function Sidebar() {
  const { uiPrefs, setUiPref, sseConnected, activeAlertCount } = useSimulatorStore();
  const collapsed = uiPrefs.sidebarCollapsed;

  return (
    <aside className={`shrink-0 bg-surface-1 border-r border-border-dim flex flex-col transition-all duration-200 ${collapsed ? 'w-14' : 'w-52'}`}>
      {/* Logo */}
      <div className={`flex items-center gap-3 px-3 py-4 border-b border-border-dim ${collapsed ? 'justify-center' : ''}`}>
        <div className="relative shrink-0">
          <Zap size={18} className="text-accent-cyan text-glow-cyan" />
          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent-green animate-pulse-slow" />
        </div>
        {!collapsed && (
          <div>
            <div className="font-terminal text-xs font-bold text-text-primary leading-tight">API ABUSE</div>
            <div className="font-terminal text-[10px] text-accent-cyan leading-tight">SIMULATOR</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-2">
        {NAV_ITEMS.map(({ to, icon: Icon, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 mx-2 rounded-lg transition-all duration-150 relative group
              ${isActive
                ? 'bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/20'
                : 'text-text-dim hover:text-text-primary hover:bg-surface-3 border border-transparent'
              }
              ${collapsed ? 'justify-center' : ''}`
            }
            title={collapsed ? label : undefined}
          >
            <Icon size={15} className="shrink-0" />
            {!collapsed && (
              <span className="font-terminal text-xs">{label}</span>
            )}
            {label === 'Alerts' && activeAlertCount > 0 && (
              <span className={`${collapsed ? 'absolute -top-1 -right-1' : 'ml-auto'} min-w-4 h-4 rounded-full bg-accent-red text-[9px] font-terminal text-white flex items-center justify-center px-1`}>
                {activeAlertCount > 99 ? '99+' : activeAlertCount}
              </span>
            )}
            {collapsed && (
              <div className="absolute left-full ml-2 px-2 py-1 bg-surface-3 border border-border-base rounded text-xs font-terminal text-text-primary whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
                {label}
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Status bar */}
      <div className={`border-t border-border-dim p-3 ${collapsed ? 'flex justify-center' : ''}`}>
        {!collapsed ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Radio size={11} className={sseConnected ? 'text-accent-green' : 'text-text-dim'} />
              <span className="font-terminal text-[10px] text-text-dim">
                {sseConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <button
              onClick={() => setUiPref('sidebarCollapsed', true)}
              className="p-1 rounded text-text-dim hover:text-text-primary transition-colors"
            >
              <ChevronLeft size={12} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setUiPref('sidebarCollapsed', false)}
            className="p-1 rounded text-text-dim hover:text-text-primary transition-colors"
          >
            <ChevronRight size={12} />
          </button>
        )}
      </div>
    </aside>
  );
}
