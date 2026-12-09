import {
  BarChart3,
  Building2,
  Compass,
  Plane,
  Radar,
  Route,
  Settings,
  User,
} from 'lucide-react';

export type AppTab = 'map' | 'flights' | 'airports' | 'airlines' | 'aircraft' | 'analytics';

interface TopNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
  userDisplayName: string | null;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Radar }> = [
  { id: 'map', label: 'Live Map', icon: Radar },
  { id: 'flights', label: 'Flights', icon: Route },
  { id: 'airports', label: 'Airports', icon: Compass },
  { id: 'airlines', label: 'Airlines', icon: Building2 },
  { id: 'aircraft', label: 'Aircraft', icon: Plane },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export function TopNav({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenAccount,
  userDisplayName,
}: TopNavProps) {
  return (
    <>
      <header className="h-12 shrink-0 bg-[#0A0F1A] border-b border-slate-800/90 px-4 lg:px-6 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('map')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-sky-400 shrink-0"
          >
            <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.45" />
            <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.7" />
            <path d="M12 2.5V12L18.5 7.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          </svg>
          <span className="font-display text-base font-bold tracking-wider text-slate-50">
            SKYTRACE
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  active ? 'text-sky-300' : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings & User account action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <User className="w-3.5 h-3.5" />
            <span className="truncate max-w-[120px]">
              {userDisplayName ? userDisplayName : 'Sign In'}
            </span>
          </button>
        </div>
      </header>

      {/* Mobile compact bottom bar (keeps total sticky height < 15% of viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-13 bg-[#0A0F1A]/95 border-t border-slate-800 flex items-center justify-around px-1 z-30"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[48px] min-h-[44px] px-1.5 text-[11px] font-medium transition-colors ${
                active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="whitespace-nowrap">{item.label === 'Live Map' ? 'Map' : item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
