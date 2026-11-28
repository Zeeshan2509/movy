import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Info, Pause, Play, Star } from 'lucide-react';
import type { MediaItem } from '@/src/types/media';

interface HeroBillboardProps {
  items: MediaItem[];
  onPlay: (item: MediaItem) => void;
  onMoreInfo: (item: MediaItem) => void;
  paused?: boolean;
}

const SLIDE_DURATION_MS = 8000;

const TAG_LABELS: Record<NonNullable<MediaItem['tag']>, string> = {
  new_season: 'New Season',
  recently_added: 'Recently Added',
  new_episode_now: 'New Episode',
};

export const HeroBillboard: React.FC<HeroBillboardProps> = ({
  items,
  onPlay,
  onMoreInfo,
  paused = false,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);
  const [imgErrorIds, setImgErrorIds] = useState<Record<string, boolean>>({});
  const [logoErrorIds, setLogoErrorIds] = useState<Record<string, boolean>>({});
  const [prefersReduced, setPrefersReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const remainingMsRef = useRef(SLIDE_DURATION_MS);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isCarouselPaused = paused || userPaused || prefersReduced;

  const goToSlide = useCallback(
    (nextIndex: number) => {
      if (items.length === 0) return;
      const wrapped = ((nextIndex % items.length) + items.length) % items.length;
      remainingMsRef.current = SLIDE_DURATION_MS;
      setActiveIndex(wrapped);
      setCycleKey((k) => k + 1);
    },
    [items.length],
  );

  useEffect(() => {
    if (isCarouselPaused || items.length <= 1) return;

    const startedAt = performance.now();
    const delay = Math.max(120, remainingMsRef.current);

    const timer = window.setTimeout(() => {
      remainingMsRef.current = SLIDE_DURATION_MS;
      setActiveIndex((prev) => (prev + 1) % items.length);
      setCycleKey((k) => k + 1);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      const elapsed = performance.now() - startedAt;
      remainingMsRef.current = Math.max(120, delay - elapsed);
    };
  }, [activeIndex, cycleKey, isCarouselPaused, items.length]);

  const current = items[activeIndex] ?? items[0];
  if (!current) return null;

  const safeIndex = items.findIndex((entry) => entry.id === current.id);
  const rankNum = (safeIndex >= 0 ? safeIndex : 0) + 1;
  const typeLabel =
    current.mediaType === 'tv' ? 'Series' : current.mediaType === 'anime' ? 'Anime' : 'Movie';
  const runtimeLabel = current.runtime
    ? `${Math.floor(current.runtime / 60)}h ${current.runtime % 60}m`
    : current.seasons
      ? `${current.seasons} ${current.seasons === 1 ? 'Season' : 'Seasons'}`
      : null;
  const tagLabel = current.tag ? TAG_LABELS[current.tag] : null;

  const handleTogglePause = () => {
    setUserPaused((prev) => !prev);
  };

  return (
    <div className="relative">
      <section
        className="relative w-full h-[70vh] min-h-[420px] md:h-[85vh] bg-[#0f0f0f] overflow-hidden select-none flex items-end"
        aria-label={`Featured: ${current.title}`}
        aria-roledescription="carousel"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          touchStartXRef.current = null;
          if (startX === null || items.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? startX;
          const dx = endX - startX;
          if (Math.abs(dx) >= 48) {
            goToSlide(activeIndex + (dx < 0 ? 1 : -1));
          }
        }}
      >
        {/* Full-Bleed Masked Backdrop with Smooth Crossfade */}
        <div className="hero-backdrop-wrap">
          <AnimatePresence mode="sync" initial={false}>
            {!imgErrorIds[current.id] && current.backdropUrl ? (
              <motion.img
                key={current.id}
                src={current.backdropUrl}
                alt={current.title}
                referrerPolicy="no-referrer"
                onError={() => setImgErrorIds((prev) => ({ ...prev, [current.id]: true }))}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 h-full w-full object-cover object-[50%_28%] md:object-center"
              />
            ) : (
              <motion.div
                key={`fallback-${current.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.45 }}
                className="absolute inset-0 h-full w-full bg-gradient-to-br from-[#181818] via-[#121212] to-[#0f0f0f]"
              />
            )}
          </AnimatePresence>
        </div>

        <div className="hero-vignette" aria-hidden="true" />
        <div className="hero-seam-fade" aria-hidden="true" />

        {/* Foreground Content Stack */}
        <div className="relative z-[5] w-full pb-[11vh] md:pb-[14vh] pt-20">
          <div className="layout-container w-full">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: prefersReduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="min-w-0 max-w-[560px] text-left"
                >
                  {/* Logo or Title */}
                  <div className="min-h-[40px] md:min-h-[56px]">
                    {current.logoUrl && !logoErrorIds[current.id] ? (
                      <div className="w-[min(340px,70vw)] md:w-[min(420px,36vw)] h-[90px] md:h-[128px] relative">
                        <img
                          src={current.logoUrl}
                          alt={current.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setLogoErrorIds((prev) => ({ ...prev, [current.id]: true }))
                          }
                          className="h-full w-full object-contain object-left-bottom drop-shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
                        />
                      </div>
                    ) : (
                      <h1 className="font-display text-4xl md:text-[3.5rem] font-bold tracking-[-0.035em] leading-none text-white [text-wrap:balance] drop-shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
                        {current.title}
                      </h1>
                    )}
                  </div>

                  {/* Original Crimson TOP 10 Signal Callout */}
                  <div className="mt-3.5 md:mt-[18px] flex flex-wrap items-center gap-2.5 min-h-[24px]">
                    <span className="inline-flex items-center gap-2.5 text-[15px] md:text-[17px] font-semibold leading-none text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                      <span
                        className="inline-flex flex-col items-center justify-center w-6 h-6 md:w-[26px] md:h-[26px] rounded-[3px] bg-[#e50914] text-white font-extrabold leading-[0.92] shrink-0"
                        aria-hidden="true"
                      >
                        <span className="text-[7px] tracking-[0.06em]">TOP</span>
                        <span className="text-[12px] md:text-[13px] tracking-[-0.02em]">10</span>
                      </span>
                      <span>
                        #{rankNum} in{' '}
                        {current.mediaType === 'tv'
                          ? 'TV shows'
                          : current.mediaType === 'anime'
                            ? 'anime'
                            : 'movies'}
                      </span>
                    </span>
                    {tagLabel && (
                      <span className="inline-flex items-center rounded-[4px] bg-white/14 border border-white/15 px-2 py-0.5 text-[11px] font-semibold tracking-[0.02em] text-white/95 backdrop-blur-sm">
                        {tagLabel}
                      </span>
                    )}
                  </div>

                  {/* Dot-separated Facts */}
                  <div className="mt-3.5 md:mt-[18px] flex flex-wrap items-center gap-y-2 text-[14px] md:text-[15px] font-medium leading-[1.2] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] tabular-nums">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Star
                        className="w-[13px] h-[13px] text-[#e50914] fill-[#e50914]"
                        aria-hidden="true"
                      />
                      <span>{current.rating.toFixed(1)}</span>
                    </span>
                    <span className="w-[3px] h-[3px] rounded-full bg-white/50 mx-2.5" aria-hidden="true" />
                    <span>{current.year}</span>
                    {runtimeLabel && (
                      <>
                        <span
                          className="w-[3px] h-[3px] rounded-full bg-white/50 mx-2.5"
                          aria-hidden="true"
                        />
                        <span>{runtimeLabel}</span>
                      </>
                    )}
                    <span className="w-[3px] h-[3px] rounded-full bg-white/50 mx-2.5" aria-hidden="true" />
                    <span>{typeLabel}</span>
                    {current.certification && (
                      <>
                        <span
                          className="w-[3px] h-[3px] rounded-full bg-white/50 mx-2.5"
                          aria-hidden="true"
                        />
                        <span className="mv-age-badge">{current.certification}</span>
                      </>
                    )}
                  </div>

                  {/* Dot-separated Genres */}
                  <p className="mt-2 md:mt-2.5 flex flex-wrap items-center text-[13px] md:text-[14px] font-medium leading-[1.2] text-white/75">
                    {current.genres.slice(0, 3).map((genre, idx) => (
                      <React.Fragment key={genre}>
                        {idx > 0 && (
                          <span
                            className="w-[3px] h-[3px] rounded-full bg-white/40 mx-[9px]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{genre}</span>
                      </React.Fragment>
                    ))}
                  </p>

                  {/* Description */}
                  <p className="mt-3.5 md:mt-4 max-w-[34rem] text-[15px] md:text-[16px] font-medium leading-[1.5] md:leading-[1.55] text-white line-clamp-3 drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)]">
                    {current.description}
                  </p>

                  {/* Exact .mv-btn Primary + Secondary CTA Row */}
                  <div className="mt-5 md:mt-6 flex items-center gap-2.5 md:gap-3">
                    <button
                      type="button"
                      onClick={() => onPlay(current)}
                      className="mv-btn mv-btn--primary"
                    >
                      <svg
                        className="h-[22px] w-[22px] md:h-6 md:w-6"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M7 4.87v14.26c0 .8.87 1.28 1.54.85l11.2-7.13a1 1 0 0 0 0-1.7L8.54 4.02C7.87 3.6 7 4.07 7 4.87Z" />
                      </svg>
                      <span>Play</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onMoreInfo(current)}
                      className="mv-btn mv-btn--secondary"
                    >
                      <Info className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                      <span>More info</span>
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Bottom-Right Thin Slide Markers + Pause/Play Control */}
              {items.length > 1 && (
                <div className="flex items-center justify-end gap-1.5 self-start md:self-end shrink-0">
                  <div
                    className="flex items-center"
                    role="tablist"
                    aria-label="Featured titles"
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        goToSlide(activeIndex + 1);
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault();
                        goToSlide(activeIndex - 1);
                      }
                    }}
                  >
                    {items.map((item, idx) => {
                      const isSelected = idx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          aria-label={item.title}
                          onClick={() => goToSlide(idx)}
                          className={`group/marker relative h-6 bg-transparent border-0 rounded transition-[width] duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
                            isSelected ? 'w-[46px]' : 'w-6'
                          }`}
                        >
                          <span
                            className={`absolute left-[5px] right-[5px] top-1/2 -translate-y-1/2 h-[3px] overflow-hidden rounded-full transition-colors duration-200 ${
                              isSelected
                                ? 'bg-white/30'
                                : 'bg-white/30 group-hover/marker:bg-white/60'
                            }`}
                          >
                            {isSelected && (
                              <span
                                key={`${activeIndex}-${cycleKey}`}
                                className={`block h-full w-full rounded-full bg-white ${
                                  prefersReduced ? '' : 'mv-hero-progress'
                                }`}
                                style={
                                  prefersReduced
                                    ? undefined
                                    : {
                                        animationPlayState: isCarouselPaused
                                          ? 'paused'
                                          : 'running',
                                      }
                                }
                              />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleTogglePause}
                    aria-pressed={userPaused}
                    aria-label={userPaused ? 'Play featured carousel' : 'Pause featured carousel'}
                    title={userPaused ? 'Play' : 'Pause'}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
                  >
                    {userPaused ? (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                    ) : (
                      <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

