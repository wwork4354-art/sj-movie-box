import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
  Play,
  Radio,
  RefreshCw,
  Search,
  Tv,
  X,
} from 'lucide-react';
import type { LiveNewsChannel, NewsArticle } from '../types';
import {
  LIVE_NEWS_CHANNELS,
  fetchAllNewsHeadlines,
  formatNewsTimestamp,
} from '../utils/news';

interface LiveNewsSectionProps {
  onPlayChannel: (channel: LiveNewsChannel) => void;
  onNotify?: (msg: string) => void;
}

const REGION_FILTERS: { id: 'all' | 'pakistan' | 'world'; label: string }[] = [
  { id: 'all', label: 'All Headlines' },
  { id: 'pakistan', label: 'Pakistan' },
  { id: 'world', label: 'World' },
];

const TONE_FALLBACK: Record<string, string> = {
  emerald: 'from-emerald-950 via-zinc-900 to-zinc-950',
  indigo: 'from-indigo-950 via-zinc-900 to-zinc-950',
  amber: 'from-amber-950 via-zinc-900 to-zinc-950',
  crimson: 'from-red-950 via-zinc-900 to-zinc-950',
  teal: 'from-teal-950 via-zinc-900 to-zinc-950',
  rose: 'from-rose-950 via-zinc-900 to-zinc-950',
  slate: 'from-slate-800 via-zinc-900 to-zinc-950',
};

function NewsThumbnail({ article }: { article: NewsArticle }) {
  const [failed, setFailed] = useState(false);

  if (article.thumbnailUrl && !failed) {
    return (
      <img
        src={article.thumbnailUrl}
        alt={article.title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    );
  }

  const grad = TONE_FALLBACK[article.accentTone || 'slate'] ?? TONE_FALLBACK.slate;
  return (
    <div
      className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${grad} p-4 select-none`}
    >
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-zinc-300">
        <span>{article.source}</span>
        <Newspaper className="h-4 w-4 text-zinc-400" aria-hidden="true" />
      </div>
      <p className="font-display line-clamp-2 text-sm font-bold leading-snug text-white">
        {article.title}
      </p>
    </div>
  );
}

export function LiveNewsSection({ onPlayChannel, onNotify }: LiveNewsSectionProps) {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [region, setRegion] = useState<'all' | 'pakistan' | 'world'>('all');
  const [query, setQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);

  const loadHeadlines = async (force = false, signal?: AbortSignal) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    const items = await fetchAllNewsHeadlines(force, signal);
    if (signal?.aborted) return;
    setArticles(items);
    setLoading(false);
    setRefreshing(false);
    if (force) {
      onNotify?.(
        items.length > 0
          ? `Loaded ${items.length} latest Pakistani & world headlines.`
          : 'Headlines are temporarily busy. Please try again shortly.'
      );
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadHeadlines(false, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeArticle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeArticle]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (region !== 'all' && a.region !== region) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.source.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q)
      );
    });
  }, [articles, region, query]);

  const articleParagraphs = useMemo(() => {
    if (!activeArticle) return [];
    const blocks = activeArticle.contentText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    return blocks.length > 0 ? blocks : [activeArticle.summary];
  }, [activeArticle]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-8 sm:px-6 lg:px-10">
      {/* Top Row: Live Pakistani & World News TV Channels */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#e50914]">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>24/7 Live Broadcasts · Plays Inside SJ Movie Box</span>
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Live Pakistani &amp; World News TV
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Watch Geo News, ARY News, Samaa TV, Express News, and Al Jazeera directly inside the built-in SJ Movie Box video player.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {LIVE_NEWS_CHANNELS.map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => onPlayChannel(channel)}
              className={`group relative flex min-h-[144px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${channel.accentClass} p-4 text-left transition-all hover:scale-[1.02] hover:border-white/35`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#e50914]" aria-hidden="true" />
                  <span>LIVE</span>
                </span>
                <span className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                  {channel.language}
                </span>
              </div>

              <div className="space-y-1">
                <p className="font-display text-xl font-extrabold tracking-tight text-white">
                  {channel.shortName}
                </p>
                <p className="text-xs font-semibold text-white/95">{channel.name}</p>
                <p className="line-clamp-1 text-[11px] text-white/75">{channel.tagline}</p>
              </div>

              <span className="absolute bottom-3.5 right-3.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-950 shadow-lg transition-transform group-hover:scale-110">
                <Play className="h-3.5 w-3.5 fill-zinc-950 pl-0.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Latest Pakistani & World News Headlines (RSS-to-JSON) */}
      <section className="space-y-5 border-t border-white/10 pt-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Free Keyless RSS-to-JSON · Dawn, Geo, Tribune, BBC &amp; Al Jazeera</span>
            </p>
            <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              Latest News &amp; Headlines
            </h2>
            <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
              Fresh Pakistani and global headlines updated automatically. Click any headline to open the clean article reader.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1 sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter headlines..."
                className="min-h-[40px] w-full rounded-lg border border-white/15 bg-zinc-950 pl-9 pr-3 text-xs text-white placeholder-zinc-500 focus:border-[#e50914] focus:outline-none sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadHeadlines(true)}
              disabled={refreshing}
              className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Region Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {REGION_FILTERS.map((f) => {
            const active = region === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setRegion(f.id)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#e50914] bg-[#e50914] text-white'
                    : 'border-white/10 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {f.label}
              </button>
            );
          })}
          {!loading ? (
            <span className="ml-auto text-xs text-zinc-500">
              {filtered.length} headline{filtered.length === 1 ? '' : 's'}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-72 animate-pulse rounded-2xl border border-white/5 bg-zinc-900"
              />
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((article) => (
              <article
                key={article.id}
                onClick={() => setActiveArticle(article)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveArticle(article);
                  }
                }}
                tabIndex={0}
                role="button"
                className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121216] transition-colors hover:border-white/25"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
                  <NewsThumbnail article={article} />
                  <span className="absolute left-3 top-3 rounded-md border border-white/15 bg-black/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-100 backdrop-blur-sm">
                    {article.source}
                  </span>
                  <span className="absolute right-3 top-3 rounded-md border border-white/10 bg-black/75 px-2 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
                    {article.category}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 p-4">
                  <h3 className="font-display line-clamp-2 text-base font-semibold leading-snug text-white group-hover:text-rose-200">
                    {article.title}
                  </h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {article.summary}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-2.5 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatNewsTimestamp(article.pubDate, article.timestampMs)}</span>
                    </span>
                    <span className="font-semibold text-[#e50914] group-hover:underline">
                      Read article
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#121216] px-6 py-12 text-center">
            <Tv className="h-8 w-8 text-zinc-500" aria-hidden="true" />
            <p className="text-sm font-medium text-zinc-200">
              {query.trim()
                ? `No headlines matched "${query.trim()}".`
                : 'Unable to load news headlines right now.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                void loadHeadlines(true);
              }}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white hover:bg-[#c80711]"
            >
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              <span>Try Again</span>
            </button>
          </div>
        )}
      </section>

      {/* Full Article Reader Modal */}
      {activeArticle ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeArticle.title}
          onClick={() => setActiveArticle(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#121216] text-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-[#e50914] px-2 py-0.5 font-semibold uppercase tracking-wide text-white">
                    {activeArticle.source}
                  </span>
                  <span className="rounded border border-white/10 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                    {activeArticle.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatNewsTimestamp(activeArticle.pubDate, activeArticle.timestampMs)}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold leading-snug text-white sm:text-xl">
                  {activeArticle.title}
                </h2>
                {activeArticle.author ? (
                  <p className="text-xs text-zinc-400">By {activeArticle.author}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article reader"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {activeArticle.thumbnailUrl ? (
                <div className="aspect-video w-full overflow-hidden rounded-xl bg-zinc-950">
                  <img
                    src={activeArticle.thumbnailUrl}
                    alt={activeArticle.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}

              <div className="space-y-3 text-sm leading-relaxed text-zinc-200">
                {articleParagraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0d0d11] px-5 py-3.5">
              <p className="text-[11px] text-zinc-500">
                Source: {activeArticle.source}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="min-h-[38px] cursor-pointer rounded-lg border border-white/15 bg-zinc-900 px-4 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  Close
                </button>
                <a
                  href={activeArticle.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#e50914] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#c80711]"
                >
                  <span>Read Full Article</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
