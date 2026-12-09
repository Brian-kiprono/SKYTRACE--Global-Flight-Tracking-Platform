import { AlertTriangle, Radio, RefreshCw } from 'lucide-react';
import type { StreamConnectionState } from '../../hooks/useAviationData';
import type { AviationDataSource } from '../../types/aviation';
import { formatRelativeAge } from '../../utils/units';

interface StatusBannerProps {
  dataSource: AviationDataSource;
  isSimulated: boolean;
  connectionState: StreamConnectionState;
  lastUpdatedAt: number | null;
  aircraftCount: number;
  rateLimited: boolean;
  providerError: string | null;
  onOpenProviderSettings: () => void;
  onRefresh: () => void;
}

const PROVIDER_DISPLAY: Record<AviationDataSource, string> = {
  demo: 'DEMO DATA — NOT LIVE AVIATION INFORMATION',
  opensky: 'LIVE DATA — OPENSKY NETWORK',
  aviationstack: 'LIVE DATA — AVIATIONSTACK',
  flightaware: 'LIVE DATA — FLIGHTAWARE AEROAPI',
};

export function StatusBanner({
  dataSource,
  isSimulated,
  connectionState,
  lastUpdatedAt,
  aircraftCount,
  rateLimited,
  providerError,
  onOpenProviderSettings,
  onRefresh,
}: StatusBannerProps) {
  const showWarning = rateLimited || Boolean(providerError);

  return (
    <div
      className={`shrink-0 border-b px-4 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs z-20 ${
        isSimulated
          ? 'bg-amber-950/35 border-amber-800/50 text-amber-200'
          : showWarning
            ? 'bg-rose-950/35 border-rose-800/50 text-rose-200'
            : 'bg-[#0C1524] border-slate-800/80 text-slate-200'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {isSimulated ? (
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        ) : (
          <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        )}
        <span className="font-semibold tracking-wide truncate">
          {PROVIDER_DISPLAY[dataSource]}
        </span>
        <span className="hidden sm:inline text-slate-500" aria-hidden="true">
          ·
        </span>
        <span className="hidden sm:inline font-mono tabular-nums text-slate-300">
          {aircraftCount.toLocaleString()} aircraft in view
        </span>
        {lastUpdatedAt && (
          <>
            <span className="hidden md:inline text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline font-mono tabular-nums text-slate-400">
              Updated {formatRelativeAge(lastUpdatedAt)} ({connectionState})
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {providerError && (
          <span className="text-amber-300 truncate max-w-[260px] sm:max-w-[380px]">
            {providerError}
          </span>
        )}
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Refresh</span>
        </button>
        <button
          type="button"
          onClick={onOpenProviderSettings}
          className="text-sky-300 hover:text-sky-200 underline underline-offset-2 whitespace-nowrap"
        >
          Data Source
        </button>
      </div>
    </div>
  );
}
