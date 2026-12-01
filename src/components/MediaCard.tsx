import React, { useState } from 'react';
import { Film, Play, Star, X } from 'lucide-react';
import { formatRemainingLabel, type WatchProgressRecord } from '@/src/hooks/useWatchProgress';
import type { MediaItem } from '@/src/types/media';

interface MediaCardProps {
  item: MediaItem;
  onSelect: (item: MediaItem) => void;
  rank?: number;
  showEpisodeMeta?: boolean;
  fluid?: boolean;
  progressRecord?: WatchProgressRecord | null;
  resumeMode?: boolean;
  onRemoveProgress?: (key: string) => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  onSelect,
  rank,
  showEpisodeMeta = false,
  fluid = false,
  progressRecord = null,
  resumeMode = false,
  onRemoveProgress,
}) => {
  const [portraitFailed, setPortraitFailed] = useState(false);
  const [landscapeFailed, setLandscapeFailed] = useState(false);

  const typeLabel =
    item.mediaType === 'tv' ? 'Series' : item.mediaType === 'anime' ? 'Anime' : 'Movie';

  const landscapeSrc = item.backdropUrl || item.posterUrl;

  const episodeBadgeText =
    resumeMode && progressRecord?.episodeNumber
      ? item.mediaType === 'anime'
        ? `E${progressRecord.episodeNumber}`
        : `S${progressRecord.seasonNumber ?? 1} · E${progressRecord.episodeNumber}`
      : showEpisodeMeta && item.episodeCode
        ? item.episodeCode
        : null;

  const progressWidthPct =
    progressRecord && progressRecord.currentTime > 3
      ? Math.max(
          5,
          Math.min(
            100,
            Math.round((progressRecord.progressRatio > 0 ? progressRecord.progressRatio : 0.08) * 100),
          ),
        )
      : 0;

  return (
    <article
      className={`mv-card-item group relative flex flex-col shrink-0 ${
        fluid ? 'w-full' : 'w-[136px] sm:w-[152px] md:w-[264px] lg:w-[292px] xl:w-[308px]'
      }`}
    >
      {resumeMode && progressRecord && onRemoveProgress && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemoveProgress(progressRecord.key);
          }}
          aria-label={`Remove ${item.title} from Continue Watching`}
          title="Remove from Continue Watching"
          className="absolute right-2 top-2 z-[8] h-7 w-7 rounded-full bg-black/75 border border-white/15 text-white/80 hover:text-white hover:bg-black/95 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={() => onSelect(item)}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-[10px]"
        aria-label={
          resumeMode && progressRecord
            ? `Resume ${item.title}`
            : rank
              ? `#${rank}: ${item.title}`
              : item.title
        }
      >
        <div className="relative aspect-[9/16] md:aspect-video w-full overflow-hidden rounded-[10px] bg-[#181818] border border-white/[0.06] transition-[border-color,transform] duration-200 group-hover:border-white/[0.22] active:scale-[0.97]">
          {/* Mobile 9:16 Portrait */}
          {!portraitFailed && item.posterUrl ? (
            <img
              src={item.posterUrl}
              alt={item.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setPortraitFailed(true)}
              className="md:hidden h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
            />
          ) : (
            <div className="md:hidden flex h-full w-full flex-col items-center justify-center gap-2 bg-[#181818] p-4 text-center">
              <Film className="w-7 h-7 text-[#6d7787]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#f2f2f2] line-clamp-3">
                {item.title}
              </span>
            </div>
          )}

          {/* Desktop 16:9 Landscape Banner */}
          {!landscapeFailed && landscapeSrc ? (
            <img
              src={landscapeSrc}
              alt={item.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setLandscapeFailed(true)}
              className="hidden md:block h-full w-full object-cover object-[50%_25%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
            />
          ) : (
            <div className="hidden md:flex h-full w-full flex-col items-center justify-center gap-2 bg-[#181818] p-4 text-center">
              <Film className="w-7 h-7 text-[#6d7787]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#f2f2f2] line-clamp-2">
                {item.title}
              </span>
            </div>
          )}

          {/* Crimson TOP Rank Badge (when in Top 10) */}
          {typeof rank === 'number' && (
            <div
              aria-hidden="true"
              className="absolute left-0 top-0 z-[5] flex flex-col items-center justify-center text-white font-extrabold rounded-br-[6px] w-[30px] h-[36px] pt-[5px] pb-[4px] px-[2px] bg-[#e50914]"
            >
              <span className="text-[8px] leading-none uppercase tracking-[0.08em]">Top</span>
              <span className="text-[13px] leading-none tabular-nums mt-0.5">{rank}</span>
            </div>
          )}

          {/* Episode Badge for Continue Watching or Current/Upcoming TV */}
          {episodeBadgeText && (
            <div
              className={`absolute left-2 top-2 z-[5] px-2 py-1 rounded-[4px] text-[10px] font-bold tabular-nums text-white leading-none ${
                resumeMode ? 'bg-black/75 border border-white/15 backdrop-blur-sm' : 'bg-[#e50914]'
              }`}
            >
              {episodeBadgeText}
            </div>
          )}

          {/* Subtle Resume Play Center Overlay on Hover */}
          {resumeMode && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[4] flex items-center justify-center bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            >
              <div className="h-11 w-11 rounded-full bg-white text-[#0f0f0f] shadow-xl flex items-center justify-center">
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </div>
            </div>
          )}

          {/* Automatic Playback Progress Bar */}
          {progressWidthPct > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-[6]"
            >
              <div className="h-7 bg-gradient-to-t from-black/85 to-transparent" />
              <div className="h-[3px] w-full bg-white/25">
                <div
                  className="h-full bg-[#e50914]"
                  style={{ width: `${progressWidthPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Exact Clean Footer Below Poster */}
        <div className="mt-2.5 px-0.5">
          <h3 className="text-[13px] font-medium leading-snug text-[#f2f2f2] line-clamp-1 transition-colors duration-200 group-hover:text-[#ff4651]">
            {item.title}
          </h3>
          <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#8c8c8c] leading-none truncate tabular-nums">
            {resumeMode && progressRecord ? (
              <>
                <span className="text-white/85 font-medium">
                  {formatRemainingLabel(progressRecord.currentTime, progressRecord.duration)}
                </span>
                <span className="text-white/20" aria-hidden="true">
                  ·
                </span>
                <span className="truncate">{typeLabel}</span>
              </>
            ) : (
              <>
                {item.rating > 0 && (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-[10px] h-[10px] fill-white text-white" aria-hidden="true" />
                      <span>{item.rating.toFixed(1)}</span>
                    </span>
                    <span className="text-white/20" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span>{item.year}</span>
                <span className="text-white/20" aria-hidden="true">
                  ·
                </span>
                <span className="truncate">{typeLabel}</span>
              </>
            )}
          </div>
        </div>
      </button>
    </article>
  );
};
