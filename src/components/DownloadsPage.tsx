import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Film,
  FolderOpen,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useDownloadManager } from '@/src/context/DownloadContext';
import { formatDownloadBytes } from '@/src/services/streamResolver';
import type { DownloadRecord } from '@/src/types/media';

interface DownloadsPageProps {
  onBrowseCatalog: () => void;
}

type DownloadFilter = 'all' | 'active' | 'completed' | 'failed';

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const DownloadsPage: React.FC<DownloadsPageProps> = ({ onBrowseCatalog }) => {
  const {
    downloads,
    activeDownloads,
    historyDownloads,
    overallProgress,
    isNativeDownload,
    saveDirectory,
    browseSaveDirectory,
    resetSaveDirectory,
    cancelDownload,
    retryDownload,
    removeDownload,
    clearHistory,
  } = useDownloadManager();

  const [filter, setFilter] = useState<DownloadFilter>('all');

  const completedCount = useMemo(
    () => downloads.filter((d) => d.status === 'completed').length,
    [downloads],
  );
  const failedCount = useMemo(
    () => downloads.filter((d) => d.status === 'failed' || d.status === 'cancelled').length,
    [downloads],
  );

  const visibleActive = useMemo(() => {
    if (filter === 'completed' || filter === 'failed') return [];
    return activeDownloads;
  }, [activeDownloads, filter]);

  const visibleHistory = useMemo(() => {
    if (filter === 'active') return [];
    if (filter === 'completed') {
      return historyDownloads.filter((d) => d.status === 'completed');
    }
    if (filter === 'failed') {
      return historyDownloads.filter((d) => d.status === 'failed' || d.status === 'cancelled');
    }
    return historyDownloads;
  }, [historyDownloads, filter]);

  const filterTabs: { id: DownloadFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: downloads.length },
    { id: 'active', label: 'Active', count: activeDownloads.length },
    { id: 'completed', label: 'Completed', count: completedCount },
    { id: 'failed', label: 'Failed', count: failedCount },
  ];

  const renderCard = (rec: DownloadRecord) => {
    const isDownloading = rec.status === 'downloading';
    const isCompleted = rec.status === 'completed';
    const isFailed = rec.status === 'failed' || rec.status === 'cancelled';
    const metaParts = [
      rec.episodeLabel,
      rec.quality,
      rec.kind === 'subtitle'
        ? 'Subtitle'
        : rec.downloadMode === 'file'
          ? 'Single File'
          : 'Segment',
    ].filter(Boolean);

    return (
      <article
        key={rec.id}
        className="rounded-[10px] bg-[#181818] border border-white/[0.08] p-4 flex items-start gap-3.5 transition-colors hover:border-white/[0.14]"
      >
        <div className="h-20 w-14 rounded-lg bg-[#0f0f0f] overflow-hidden shrink-0 flex items-center justify-center border border-white/[0.06]">
          {rec.posterUrl ? (
            <img
              src={rec.posterUrl}
              alt={rec.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : rec.kind === 'subtitle' ? (
            <FileText className="w-5 h-5 text-[#8c8c8c]" />
          ) : (
            <Film className="w-5 h-5 text-[#8c8c8c]" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate leading-snug">
                {rec.title}
              </h3>
              <p className="text-xs text-[#b3b3b3] truncate tabular-nums mt-0.5">
                {metaParts.join(' · ')}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isDownloading ? (
                <button
                  type="button"
                  onClick={() => cancelDownload(rec.id)}
                  className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white transition whitespace-nowrap"
                >
                  Cancel
                </button>
              ) : (
                <>
                  {isFailed && (
                    <button
                      type="button"
                      onClick={() => retryDownload(rec)}
                      title="Retry download"
                      aria-label={`Retry ${rec.title}`}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white transition whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeDownload(rec.id)}
                    title="Remove from downloads"
                    aria-label={`Remove ${rec.title}`}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-white/[0.04] hover:bg-white/[0.12] text-[#8c8c8c] hover:text-white transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {isDownloading ? (
            <div className="space-y-1.5 pt-0.5">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#e50914] transition-all duration-200"
                  style={{ width: `${Math.max(4, rec.progress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#b3b3b3] tabular-nums">
                <span className="truncate">{rec.statusText}</span>
                <span className="font-medium text-white shrink-0">
                  {rec.bytesDownloaded > 0
                    ? rec.totalBytes
                      ? `${formatDownloadBytes(rec.bytesDownloaded)} / ${formatDownloadBytes(rec.totalBytes)} · ${rec.progress}%`
                      : `${formatDownloadBytes(rec.bytesDownloaded)} · ${rec.progress}%`
                    : `${rec.progress}%`}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span
                  className={`inline-flex items-center gap-1.5 font-medium truncate ${
                    isCompleted ? 'text-emerald-400' : 'text-[#ff4651]'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{rec.statusText}</span>
                </span>
                <span className="text-[#8c8c8c] shrink-0">
                  {[
                    rec.bytesDownloaded > 0 ? formatDownloadBytes(rec.bytesDownloaded) : null,
                    formatTimeAgo(rec.completedAt ?? rec.createdAt),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              {rec.filename && (
                <p
                  className="font-mono text-[11px] text-[#8c8c8c] truncate"
                  title={rec.savePath || rec.filename}
                >
                  {rec.filename}
                </p>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  const hasVisibleItems = visibleActive.length > 0 || visibleHistory.length > 0;

  return (
    <div className="layout-container pt-24 md:pt-28 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            Downloads
          </h1>
          <p className="mt-1 text-sm text-[#b3b3b3] tabular-nums">
            {downloads.length > 0
              ? `${activeDownloads.length} active · ${completedCount} completed · ${downloads.length} total`
              : 'Saved locally on this device · Watch anytime offline'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {downloads.length > 0 && (
            <div
              className="inline-flex items-center rounded-[10px] bg-[#181818] border border-white/[0.08] p-1"
              role="tablist"
              aria-label="Filter downloads"
            >
              {filterTabs.map((tab) => {
                const selected = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilter(tab.id)}
                    className={`h-8 px-3 rounded-[7px] text-xs font-semibold transition whitespace-nowrap tabular-nums ${
                      selected
                        ? 'bg-[#353535] text-white'
                        : 'text-[#b3b3b3] hover:text-white'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>
          )}

          {historyDownloads.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="mv-btn mv-btn--secondary mv-btn--sm whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Native Download Location Bar */}
      {isNativeDownload && (
        <div className="rounded-[10px] bg-[#181818] border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]">
              Save Location
            </p>
            <p
              className="font-mono text-xs text-[#e5e5e5] truncate mt-0.5"
              title={saveDirectory || 'Resolving folder...'}
            >
              {saveDirectory || 'Resolving default Downloads/ShaniFlix folder...'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void browseSaveDirectory()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white transition whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Change Folder</span>
            </button>
            <button
              type="button"
              onClick={() => void resetSaveDirectory()}
              className="inline-flex items-center h-9 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-xs font-medium text-[#b3b3b3] hover:text-white transition whitespace-nowrap"
            >
              Reset Default
            </button>
          </div>
        </div>
      )}

      {/* Overall Multi-Transfer Banner */}
      {activeDownloads.length > 1 && filter !== 'completed' && filter !== 'failed' && (
        <div className="rounded-[10px] bg-[#181818] border border-white/[0.08] px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-white">
              Downloading {activeDownloads.length} files
            </span>
            <span className="font-semibold text-[#e5e5e5]">{overallProgress}% average</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#e50914] transition-all duration-200"
              style={{ width: `${Math.max(4, overallProgress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Empty or Populated Views */}
      {!hasVisibleItems ? (
        <div className="rounded-[10px] bg-[#181818] border border-white/[0.08] p-10 sm:p-14 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#212121] border border-white/10 text-[#e50914]">
            <Download className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white">
              {downloads.length === 0 ? 'No downloads yet' : `No ${filter} downloads`}
            </h2>
            <p className="text-sm text-[#b3b3b3] max-w-md mx-auto">
              {downloads.length === 0
                ? 'Open any movie, TV episode, or anime and tap Download to save video files or subtitles directly to your device.'
                : 'Switch filter tabs or browse the catalog to start a new download.'}
            </p>
          </div>
          {downloads.length === 0 ? (
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="mv-btn mv-btn--primary mv-btn--sm"
            >
              Browse Catalog
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mv-btn mv-btn--secondary mv-btn--sm"
            >
              Show All Downloads
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-10">
          {visibleActive.length > 0 && (
            <section aria-label="In Progress" className="space-y-4">
              <h2 className="font-display text-lg font-bold text-white tabular-nums">
                In Progress ({visibleActive.length})
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {visibleActive.map(renderCard)}
              </div>
            </section>
          )}

          {visibleHistory.length > 0 && (
            <section
              aria-label="Download History"
              className={`space-y-4 ${
                visibleActive.length > 0 ? 'pt-6 border-t border-white/[0.06]' : ''
              }`}
            >
              <h2 className="font-display text-lg font-bold text-white tabular-nums">
                {filter === 'completed'
                  ? `Completed (${visibleHistory.length})`
                  : filter === 'failed'
                    ? `Failed & Cancelled (${visibleHistory.length})`
                    : `History (${visibleHistory.length})`}
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {visibleHistory.map(renderCard)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
