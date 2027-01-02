import { useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { UserPreferences } from '../types';
import {
  runAll20ApiHealthChecks,
  type ApiHealthCheckResult,
} from '../utils/apiHealthCheck';

interface AdminApiHealthMonitorProps {
  preferences: UserPreferences;
}

export function AdminApiHealthMonitor({ preferences }: AdminApiHealthMonitorProps) {
  const [results, setResults] = useState<ApiHealthCheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<number | null>(null);

  const handleRunDiagnostics = async () => {
    setRunning(true);
    setResults([]);
    const map = new Map<string, ApiHealthCheckResult>();
    try {
      const finalResults = await runAll20ApiHealthChecks(
        {
          youtubeApiKey: preferences.youtubeApiKey,
          tmdbApiKey: preferences.tmdbApiKey,
          omdbApiKey: preferences.omdbApiKey,
          vimeoToken: preferences.vimeoToken,
          traktClientId: preferences.traktClientId,
          watchmodeApiKey: preferences.watchmodeApiKey,
          jamendoClientId: preferences.jamendoClientId,
          freesoundApiKey: preferences.freesoundApiKey,
          pixabayApiKey: preferences.pixabayApiKey,
          sjDownloaderUrl: preferences.sjDownloaderUrl,
        },
        (single) => {
          map.set(single.id, single);
          setResults(Array.from(map.values()));
        }
      );
      setResults(finalResults);
      setLastRunAt(Date.now());
    } finally {
      setRunning(false);
    }
  };

  const activeCount = results.filter((r) => r.status === 'active').length;
  const errorCount = results.filter((r) => r.status === 'error').length;
  const unconfiguredCount = results.filter((r) => r.status === 'unconfigured').length;
  const keyedResults = results.filter((r) => r.group === 'keyed');
  const keylessResults = results.filter((r) => r.group === 'keyless');

  const renderCard = (item: ApiHealthCheckResult) => {
    const isActive = item.status === 'active';
    const isError = item.status === 'error';
    return (
      <div
        key={item.id}
        className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
          isActive
            ? 'border-emerald-500/30 bg-emerald-950/20'
            : isError
              ? 'border-red-500/35 bg-red-950/25'
              : 'border-amber-500/25 bg-amber-950/15'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-white">{item.name}</span>
            {item.keyHint ? (
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                {item.keyHint}
              </span>
            ) : null}
          </div>
          <p
            className={`truncate text-[11px] ${
              isActive
                ? 'text-emerald-200/90'
                : isError
                  ? 'text-red-200'
                  : 'text-amber-200/90'
            }`}
            title={item.detail}
          >
            {item.detail}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
              isActive
                ? 'bg-emerald-500/20 text-emerald-300'
                : isError
                  ? 'bg-red-500/25 text-red-300'
                  : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {isActive ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{isActive ? 'Active' : isError ? 'Error' : 'Not Set'}</span>
          </span>
          {item.latencyMs > 0 ? (
            <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
              {item.latencyMs}ms
            </span>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-500/25 bg-[#0e1114] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-white">
              Live 20-API Health Monitor
            </h3>
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Admin Only
            </span>
          </div>
          <p className="text-xs text-zinc-400">
            Pings all 12 keyed APIs and 8 keyless public APIs in parallel with a 3.5s timeout to verify every key and endpoint without modifying any saved settings.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={() => void handleRunDiagnostics()}
          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{running ? 'Testing All 20 APIs...' : 'Test All 20 APIs'}</span>
        </button>
      </div>

      {results.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1 font-semibold text-emerald-300 tabular-nums">
              {activeCount} Active
            </span>
            {errorCount > 0 ? (
              <span className="rounded-lg border border-red-500/35 bg-red-950/30 px-2.5 py-1 font-semibold text-red-300 tabular-nums">
                {errorCount} Error
              </span>
            ) : null}
            {unconfiguredCount > 0 ? (
              <span className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-2.5 py-1 font-semibold text-amber-300 tabular-nums">
                {unconfiguredCount} Not Configured
              </span>
            ) : null}
            {lastRunAt ? (
              <span className="font-mono text-[11px] text-zinc-500">
                Checked {new Date(lastRunAt).toLocaleTimeString()}
              </span>
            ) : null}
          </div>

          {keyedResults.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
                Keyed &amp; Configured Integrations ({keyedResults.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {keyedResults.map(renderCard)}
              </div>
            </div>
          ) : null}

          {keylessResults.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
                Keyless Public APIs ({keylessResults.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {keylessResults.map(renderCard)}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="rounded-xl border border-white/10 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
          Click <strong className="text-zinc-200">Test All 20 APIs</strong> above to run a live parallel health check with status badges and response times.
        </p>
      )}
    </div>
  );
}
