import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MediaEpisode, MediaItem } from '@/src/types/media';

const CONTINUE_WATCHING_KEY = 'shaniflix_continue_watching_v1';
const PROGRESS_EVENT = 'shaniflix-watch-progress-changed';
const MAX_CONTINUE_ITEMS = 24;

export interface WatchProgressRecord {
  key: string;
  item: MediaItem;
  currentTime: number;
  duration: number;
  progressRatio: number;
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string | null;
  animeAudio?: 'sub' | 'dub';
  updatedAt: number;
}

export function getProgressItemKey(item: Pick<MediaItem, 'id' | 'tmdbId' | 'mediaType'>): string {
  return `${item.mediaType}:${item.tmdbId ?? item.id}`;
}

export function getEpisodeStorageKey(
  item: Pick<MediaItem, 'id' | 'tmdbId' | 'mediaType'>,
  seasonNumber = 1,
  episodeNumber = 1,
): string {
  const id = item.tmdbId ?? item.id;
  if (item.mediaType === 'movie') return `shaniflix_progress_movie_${id}`;
  return `shaniflix_progress_${item.mediaType}_${id}_s${seasonNumber}_e${episodeNumber}`;
}

export function readEpisodeSavedTime(
  item: Pick<MediaItem, 'id' | 'tmdbId' | 'mediaType'>,
  seasonNumber = 1,
  episodeNumber = 1,
): number {
  try {
    const raw = window.localStorage.getItem(
      getEpisodeStorageKey(item, seasonNumber, episodeNumber),
    );
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function readContinueWatchingList(): WatchProgressRecord[] {
  try {
    const raw = window.localStorage.getItem(CONTINUE_WATCHING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is WatchProgressRecord =>
          Boolean(
            entry &&
              typeof entry === 'object' &&
              typeof entry.key === 'string' &&
              entry.item &&
              typeof entry.item === 'object' &&
              entry.item.title &&
              typeof entry.currentTime === 'number' &&
              entry.currentTime > 3,
          ),
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

function writeContinueWatchingList(items: WatchProgressRecord[]): void {
  try {
    window.localStorage.setItem(CONTINUE_WATCHING_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(PROGRESS_EVENT));
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

export function saveWatchProgress(options: {
  item: MediaItem;
  currentTime: number;
  duration: number;
  seasonNumber?: number;
  episode?: MediaEpisode | null;
  animeAudio?: 'sub' | 'dub';
}): void {
  const { item, currentTime, duration, seasonNumber = 1, episode = null, animeAudio = 'sub' } =
    options;
  if (!Number.isFinite(currentTime) || currentTime <= 3) return;

  const epNum = episode?.episodeNumber ?? 1;
  const secNum = episode?.seasonNumber ?? seasonNumber ?? 1;
  const epStorageKey = getEpisodeStorageKey(item, secNum, epNum);
  const itemKey = getProgressItemKey(item);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressRatio =
    safeDuration > 0 ? Math.min(1, Math.max(0, currentTime / safeDuration)) : 0;

  // Consider finished when past 95% or within last 20 seconds of a >= 60s video
  const isCompleted =
    safeDuration > 60 && (currentTime >= safeDuration - 20 || progressRatio >= 0.96);

  try {
    if (isCompleted) {
      window.localStorage.removeItem(epStorageKey);
    } else {
      window.localStorage.setItem(epStorageKey, String(Math.floor(currentTime)));
    }
  } catch {
    // Ignore
  }

  const existing = readContinueWatchingList();
  if (isCompleted) {
    const filtered = existing.filter((entry) => entry.key !== itemKey);
    if (filtered.length !== existing.length) {
      writeContinueWatchingList(filtered);
    }
    return;
  }

  const nextRecord: WatchProgressRecord = {
    key: itemKey,
    item,
    currentTime: Math.floor(currentTime),
    duration: Math.floor(safeDuration),
    progressRatio,
    seasonNumber: item.mediaType === 'movie' ? undefined : secNum,
    episodeNumber: item.mediaType === 'movie' ? undefined : epNum,
    episodeTitle: item.mediaType === 'movie' ? null : episode?.title ?? null,
    animeAudio: item.mediaType === 'anime' ? animeAudio : undefined,
    updatedAt: Date.now(),
  };

  const merged = [nextRecord, ...existing.filter((entry) => entry.key !== itemKey)].slice(
    0,
    MAX_CONTINUE_ITEMS,
  );
  writeContinueWatchingList(merged);
}

export function removeWatchProgress(keyOrItem: string | MediaItem): void {
  const targetKey = typeof keyOrItem === 'string' ? keyOrItem : getProgressItemKey(keyOrItem);
  const existing = readContinueWatchingList();
  const targetRecord = existing.find((entry) => entry.key === targetKey);
  if (targetRecord) {
    try {
      window.localStorage.removeItem(
        getEpisodeStorageKey(
          targetRecord.item,
          targetRecord.seasonNumber ?? 1,
          targetRecord.episodeNumber ?? 1,
        ),
      );
    } catch {
      // Ignore
    }
  }
  const filtered = existing.filter((entry) => entry.key !== targetKey);
  writeContinueWatchingList(filtered);
}

export function clearAllWatchProgress(): void {
  const existing = readContinueWatchingList();
  for (const record of existing) {
    try {
      window.localStorage.removeItem(
        getEpisodeStorageKey(
          record.item,
          record.seasonNumber ?? 1,
          record.episodeNumber ?? 1,
        ),
      );
    } catch {
      // Ignore
    }
  }
  writeContinueWatchingList([]);
}

export function formatResumeClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatRemainingLabel(currentTime: number, duration: number): string {
  if (duration > currentTime && duration > 0) {
    const remainingMin = Math.ceil((duration - currentTime) / 60);
    if (remainingMin <= 1) return '1m left';
    if (remainingMin >= 60) {
      const h = Math.floor(remainingMin / 60);
      const m = remainingMin % 60;
      return m > 0 ? `${h}h ${m}m left` : `${h}h left`;
    }
    return `${remainingMin}m left`;
  }
  return `At ${formatResumeClock(currentTime)}`;
}

export function useWatchProgress() {
  const [continueWatchingItems, setContinueWatchingItems] = useState<WatchProgressRecord[]>(() =>
    readContinueWatchingList(),
  );

  useEffect(() => {
    const sync = () => {
      setContinueWatchingItems(readContinueWatchingList());
    };
    window.addEventListener(PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const progressByItemKey = useMemo(() => {
    const map: Record<string, WatchProgressRecord> = {};
    for (const entry of continueWatchingItems) {
      map[entry.key] = entry;
    }
    return map;
  }, [continueWatchingItems]);

  const getItemProgress = useCallback(
    (item: Pick<MediaItem, 'id' | 'tmdbId' | 'mediaType'>): WatchProgressRecord | null =>
      progressByItemKey[getProgressItemKey(item)] ?? null,
    [progressByItemKey],
  );

  return {
    continueWatchingItems,
    progressByItemKey,
    getItemProgress,
    removeProgress: removeWatchProgress,
    clearProgress: clearAllWatchProgress,
  };
}
