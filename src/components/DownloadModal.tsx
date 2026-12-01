import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Film,
  FolderOpen,
  History,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { useDownloadManager } from '@/src/context/DownloadContext';
import {
  fetchAnimeDetailAndEpisodes,
  fetchTmdbDetail,
  fetchTvSeasonEpisodes,
} from '@/src/services/api';
import {
  expandSourcesForDownload,
  fetchAnimeEpisodeStream,
  fetchBackendMovieTvSources,
  fetchLiveSubtitles,
  filterEnglishSubtitles,
  formatDownloadBytes,
  getQualityTierTag,
} from '@/src/services/streamResolver';
import type {
  MediaEpisode,
  MediaItem,
  StreamSourceOption,
  SubtitleTrack,
} from '@/src/types/media';

interface DownloadModalProps {
  open: boolean;
  item: MediaItem | null;
  seasonNumber?: number;
  episode?: MediaEpisode | null;
  animeAudio?: 'sub' | 'dub';
  onClose: () => void;
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const DownloadModal: React.FC<DownloadModalProps> = ({
  open,
  item,
  seasonNumber = 1,
  episode = null,
  animeAudio = 'sub',
  onClose,
}) => {
  const {
    downloads,
    isNativeDownload,
    saveDirectory,
    browseSaveDirectory,
    startVideoDownload,
    startSubtitleDownload,
    cancelDownload,
    setDownloadsOpen,
  } = useDownloadManager();

  const [hydratedItem, setHydratedItem] = useState<MediaItem | null>(item);
  const [selectedSeason, setSelectedSeason] = useState<number>(
    episode?.seasonNumber ?? seasonNumber,
  );
  const [selectedEpisodeNumber, setSelectedEpisodeNumber] = useState<number>(
    episode?.episodeNumber ?? 1,
  );
  const [selectedAnimeAudio, setSelectedAnimeAudio] = useState<'sub' | 'dub'>(animeAudio);
  const [episodesList, setEpisodesList] = useState<MediaEpisode[]>(
    episode ? [episode] : [],
  );
  const [episodesLoading, setEpisodesLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState<StreamSourceOption[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [subQuery, setSubQuery] = useState('');
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [downloadMethod, setDownloadMethod] = useState<'file' | 'segment'>('file');

  // Sync initial context and hydrate show/anime metadata when modal opens
  useEffect(() => {
    if (!open || !item) return;

    let cancelled = false;
    const initSeason = episode?.seasonNumber ?? seasonNumber ?? 1;
    const initEp = episode?.episodeNumber ?? 1;

    setHydratedItem(item);
    setSelectedSeason(initSeason);
    setSelectedEpisodeNumber(initEp);
    setSelectedAnimeAudio(animeAudio);
    setEpisodesList(episode ? [episode] : []);

    if (item.mediaType === 'anime') {
      setEpisodesLoading(true);
      fetchAnimeDetailAndEpisodes(item)
        .then(({ item: enriched, episodes: animeEps }) => {
          if (cancelled) return;
          setHydratedItem(enriched);
          if (animeEps.length > 0) {
            setEpisodesList(animeEps);
            setSelectedEpisodeNumber((prev) =>
              animeEps.some((e) => e.episodeNumber === prev) ? prev : animeEps[0].episodeNumber,
            );
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setEpisodesLoading(false);
        });
    } else if (!item.imdbId || (item.mediaType === 'tv' && !item.seasons && !item.seasonNumbers?.length)) {
      fetchTmdbDetail(item)
        .then((full) => {
          if (!cancelled) setHydratedItem(full);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [open, item, seasonNumber, episode, animeAudio]);

  // Load TV episodes list whenever selectedSeason changes
  useEffect(() => {
    if (!open || !item || item.mediaType !== 'tv') return;
    let cancelled = false;
    setEpisodesLoading(true);
    const tmdbId = item.tmdbId ?? item.id;
    fetchTvSeasonEpisodes(tmdbId, selectedSeason)
      .then((eps) => {
        if (cancelled || eps.length === 0) return;
        setEpisodesList(eps);
        setSelectedEpisodeNumber((prev) =>
          eps.some((e) => e.episodeNumber === prev) ? prev : eps[0].episodeNumber,
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setEpisodesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, item, selectedSeason]);

  const seasonNumbers = useMemo(() => {
    const src = hydratedItem ?? item;
    if (!src || src.mediaType !== 'tv') return [1];
    if (src.seasonNumbers && src.seasonNumbers.length > 0) return src.seasonNumbers;
    const count = Math.max(1, src.seasons || selectedSeason || 1);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [hydratedItem, item, selectedSeason]);

  const activeEpisode = useMemo(() => {
    const matched = episodesList.find((e) => e.episodeNumber === selectedEpisodeNumber);
    if (matched) return matched;
    if (
      episode &&
      (episode.seasonNumber ?? selectedSeason) === selectedSeason &&
      episode.episodeNumber === selectedEpisodeNumber
    ) {
      return episode;
    }
    return episodesList[0] ?? null;
  }, [episodesList, selectedEpisodeNumber, episode, selectedSeason]);

  // Resolve download streams & subtitles for the selected season/episode
  useEffect(() => {
    if (!open || !item) return;
    if (item.mediaType === 'anime' && episodesLoading && !activeEpisode) return;

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setSources([]);
    setSubtitles([]);
    setSubQuery('');
    setErrorReason(null);

    const epNum =
      item.mediaType === 'tv' || item.mediaType === 'anime'
        ? (activeEpisode?.episodeNumber ?? selectedEpisodeNumber)
        : 1;
    const secNum = item.mediaType === 'tv' ? selectedSeason : 1;
    const currentItem = hydratedItem ?? item;

    (async () => {
      try {
        if (currentItem.mediaType === 'anime') {
          const [animeRes, subs] = await Promise.all([
            activeEpisode
              ? fetchAnimeEpisodeStream(activeEpisode, selectedAnimeAudio, controller.signal)
              : Promise.resolve({ sources: [], subtitles: [] }),
            currentItem.imdbId || currentItem.tmdbId
              ? fetchLiveSubtitles(
                  currentItem.imdbId || currentItem.tmdbId,
                  'tv',
                  secNum,
                  epNum,
                  controller.signal,
                )
              : Promise.resolve([]),
          ]);
          let rawSources = animeRes.sources.filter((s) => s.kind === 'hls' || s.kind === 'mp4');
          let fallbackError: string | null = null;
          if (rawSources.length === 0 && currentItem.tmdbId) {
            const tvRes = await fetchBackendMovieTvSources(
              { ...currentItem, mediaType: 'tv' },
              secNum,
              epNum,
              undefined,
              controller.signal,
            );
            rawSources = tvRes.servers
              .flatMap((s) => s.sources)
              .filter((s) => s.kind === 'hls' || s.kind === 'mp4');
            if (rawSources.length === 0 && tvRes.errorReason) {
              fallbackError = tvRes.errorReason;
            }
          }
          const finalSources =
            rawSources.length > 0
              ? await expandSourcesForDownload(rawSources, controller.signal).catch(() => rawSources)
              : [];
          if (!cancelled) {
            setSources(finalSources);
            setSubtitles(filterEnglishSubtitles(subs.length > 0 ? subs : animeRes.subtitles));
            if (finalSources.length === 0 && fallbackError) {
              setErrorReason(fallbackError);
            }
          }
        } else {
          const detailItem = currentItem.imdbId
            ? currentItem
            : await fetchTmdbDetail(currentItem).catch(() => currentItem);
          const tmdbId = detailItem.tmdbId ?? detailItem.id;
          const [directRes, liveSubs] = await Promise.all([
            fetchBackendMovieTvSources(
              detailItem,
              secNum,
              epNum,
              undefined,
              controller.signal,
            ).catch((err) => ({
              servers: [],
              sources: [] as StreamSourceOption[],
              subtitles: [] as SubtitleTrack[],
              activeServerId: null,
              errorReason: (err as Error)?.message || 'Failed to reach streaming servers',
            })),
            fetchLiveSubtitles(
              detailItem.imdbId || tmdbId,
              detailItem.mediaType,
              secNum,
              epNum,
              controller.signal,
            ),
          ]);
          const rawSources = (
            directRes.servers.length > 0
              ? directRes.servers.flatMap((s) => s.sources)
              : directRes.sources
          ).filter((s) => s.kind === 'hls' || s.kind === 'mp4');

          const expandedSources =
            rawSources.length > 0
              ? await expandSourcesForDownload(rawSources, controller.signal).catch(() => rawSources)
              : [];

          if (!cancelled) {
            setSources(expandedSources);
            setSubtitles(
              filterEnglishSubtitles(liveSubs.length > 0 ? liveSubs : directRes.subtitles),
            );
            if (expandedSources.length === 0 && directRes.errorReason) {
              setErrorReason(directRes.errorReason);
            }
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    open,
    item,
    hydratedItem,
    selectedSeason,
    selectedEpisodeNumber,
    activeEpisode,
    selectedAnimeAudio,
    episodesLoading,
    retryNonce,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredSubs = useMemo(() => {
    const q = subQuery.trim().toLowerCase();
    if (!q) return subtitles;
    return subtitles.filter(
      (s) =>
        s.language.toLowerCase().includes(q) || s.langCode.toLowerCase().includes(q),
    );
  }, [subtitles, subQuery]);

  const displayedSources = useMemo(() => {
    if (sources.length === 0) return [];
    const list = [...sources];
    if (downloadMethod === 'file') {
      list.sort((a, b) => {
        const aDirect = a.kind !== 'hls' ? 0 : 1;
        const bDirect = b.kind !== 'hls' ? 0 : 1;
        return aDirect - bDirect;
      });
      return list;
    }
    const hlsOnly = list.filter((s) => s.kind === 'hls');
    return hlsOnly.length > 0 ? hlsOnly : list;
  }, [sources, downloadMethod]);

  if (!open || !item) return null;

  const isEpisodic = item.mediaType === 'tv' || item.mediaType === 'anime';
  const epNumForLabel = activeEpisode?.episodeNumber ?? selectedEpisodeNumber;
  const episodeBadge =
    item.mediaType === 'tv'
      ? `S${selectedSeason} E${epNumForLabel}${
          activeEpisode?.title ? ` · ${activeEpisode.title}` : ''
        }`
      : item.mediaType === 'anime'
        ? `Ep ${epNumForLabel}${
            activeEpisode?.title ? ` · ${activeEpisode.title}` : ''
          } (${selectedAnimeAudio.toUpperCase()})`
        : null;

  const baseFileName = sanitizeFilename(
    episodeBadge ? `${item.title} ${episodeBadge}` : `${item.title} (${item.year})`,
  );

  const handleVideoDownload = (source: StreamSourceOption) => {
    const isMkv = source.kind !== 'hls' && decodeURIComponent(source.url).toLowerCase().includes('.mkv');
    const ext = source.kind === 'hls' ? 'ts' : isMkv ? 'mkv' : 'mp4';
    const filename = `${baseFileName} [${source.quality}].${ext}`;
    const effectiveMode: 'file' | 'segment' =
      source.kind !== 'hls' ? 'file' : downloadMethod;
    startVideoDownload({
      item,
      episodeLabel: episodeBadge,
      quality: source.quality,
      downloadMode: effectiveMode,
      filename,
      url: source.url,
    });
  };

  const handleSubtitleDownload = (sub: SubtitleTrack) => {
    const subFilename = `${baseFileName}.${sub.langCode || 'sub'}.srt`;
    void startSubtitleDownload({
      item,
      episodeLabel: episodeBadge,
      subtitle: sub,
      filename: subFilename,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Download ${item.title}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[460px] rounded-t-2xl sm:rounded-2xl bg-[#141414] border border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white leading-tight">
                Download
              </h2>
              <p className="text-xs text-[#b3b3b3] truncate mt-0.5">
                {item.title} ({item.year})
              </p>
              {episodeBadge && (
                <p className="text-[11px] font-medium text-[#ff4651] truncate mt-0.5">
                  {episodeBadge}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {downloads.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setDownloadsOpen(true);
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-semibold text-white transition"
              >
                <History className="w-3.5 h-3.5" />
                <span>Downloads ({downloads.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close download modal"
              className="inline-flex items-center justify-center h-8 w-8 rounded-full text-[#8c8c8c] hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {isNativeDownload && (
            <div className="rounded-xl bg-[#181818] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]">
                  Save Location
                </p>
                <p
                  className="text-xs font-medium text-[#e5e5e5] truncate mt-0.5"
                  title={saveDirectory || 'Resolving folder...'}
                >
                  {saveDirectory || 'Resolving default Downloads/ShaniFlix folder...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void browseSaveDirectory()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-semibold text-white transition shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Change</span>
              </button>
            </div>
          )}

          {/* Season & Episode Selector for Series / Anime */}
          {isEpisodic && (
            <section className="rounded-xl bg-[#181818] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]">
                  {item.mediaType === 'tv' ? 'Select Season & Episode' : 'Select Episode'}
                </p>
                {item.mediaType === 'anime' && (
                  <div className="inline-flex items-center rounded-lg bg-[#212121] p-0.5 border border-white/[0.06]">
                    {(['sub', 'dub'] as const).map((aud) => (
                      <button
                        key={aud}
                        type="button"
                        onClick={() => setSelectedAnimeAudio(aud)}
                        className={`h-6 px-2.5 rounded-md text-[10px] font-bold uppercase transition ${
                          selectedAnimeAudio === aud
                            ? 'bg-white text-[#0f0f0f]'
                            : 'text-[#8c8c8c] hover:text-white'
                        }`}
                      >
                        {aud}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className={`grid gap-2 ${
                  item.mediaType === 'tv' ? 'grid-cols-[120px_1fr]' : 'grid-cols-1'
                }`}
              >
                {item.mediaType === 'tv' && (
                  <div className="relative">
                    <select
                      aria-label="Season"
                      value={selectedSeason}
                      onChange={(e) => {
                        setSelectedSeason(Number(e.target.value));
                        setSelectedEpisodeNumber(1);
                      }}
                      className="w-full h-9 appearance-none rounded-lg bg-[#212121] border border-white/10 pl-3 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-white/30 cursor-pointer"
                    >
                      {seasonNumbers.map((s) => (
                        <option key={s} value={s} className="bg-[#181818] text-white">
                          Season {s}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#8c8c8c] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                )}

                <div className="relative min-w-0">
                  <select
                    aria-label="Episode"
                    value={selectedEpisodeNumber}
                    disabled={episodesLoading && episodesList.length === 0}
                    onChange={(e) => setSelectedEpisodeNumber(Number(e.target.value))}
                    className="w-full h-9 appearance-none rounded-lg bg-[#212121] border border-white/10 pl-3 pr-8 text-xs font-semibold text-white focus:outline-none focus:border-white/30 cursor-pointer disabled:opacity-60 truncate"
                  >
                    {episodesList.length > 0 ? (
                      episodesList.map((ep) => (
                        <option
                          key={`${ep.id}-${ep.episodeNumber}`}
                          value={ep.episodeNumber}
                          className="bg-[#181818] text-white"
                        >
                          E{ep.episodeNumber}
                          {ep.title ? ` · ${ep.title}` : ''}
                        </option>
                      ))
                    ) : (
                      <option value={selectedEpisodeNumber} className="bg-[#181818] text-white">
                        {episodesLoading
                          ? 'Loading episodes...'
                          : `Episode ${selectedEpisodeNumber}`}
                      </option>
                    )}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#8c8c8c] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </section>
          )}

          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-[#b3b3b3]">
              <Loader2 className="w-6 h-6 animate-spin text-[#e50914]" />
              <span>Finding available video files &amp; subtitles...</span>
            </div>
          ) : (
            <>
              {/* Video Quality Section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]">
                    Video Quality
                  </h3>
                  {displayedSources.length > 0 && (
                    <span className="text-[11px] text-[#8c8c8c] tabular-nums">
                      {displayedSources.length} {displayedSources.length === 1 ? 'option' : 'options'}
                    </span>
                  )}
                </div>

                {sources.length > 0 && (
                  <div className="rounded-xl bg-[#181818] border border-white/[0.08] p-2 space-y-1.5">
                    <div
                      className="grid grid-cols-2 gap-1 rounded-lg bg-[#121212] p-1 border border-white/[0.05]"
                      role="tablist"
                      aria-label="Download Method"
                    >
                      {(
                        [
                          { id: 'file', label: 'File-Based' },
                          { id: 'segment', label: 'Segment-Based' },
                        ] as const
                      ).map((modeTab) => {
                        const active = downloadMethod === modeTab.id;
                        return (
                          <button
                            key={modeTab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setDownloadMethod(modeTab.id)}
                            className={`h-8 rounded-md text-xs font-semibold transition ${
                              active
                                ? 'bg-white text-[#0f0f0f] shadow-sm'
                                : 'text-[#9e9e9e] hover:text-white'
                            }`}
                          >
                            {modeTab.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="px-1 text-[11px] text-[#8c8c8c]">
                      {downloadMethod === 'file'
                        ? 'Prebuilt MP4/MKV or sequential single-file transfer with low memory usage.'
                        : 'Parallel 4-stream HLS segment transfer merged on completion.'}
                    </p>
                  </div>
                )}

                {displayedSources.length > 0 ? (
                  <div className="space-y-2">
                    {displayedSources.map((src) => {
                      const effectiveMode: 'file' | 'segment' =
                        src.kind !== 'hls' ? 'file' : downloadMethod;
                      const matched = downloads.find(
                        (d) =>
                          d.url === src.url &&
                          (d.downloadMode ?? 'segment') === effectiveMode,
                      );
                      const isActive = matched?.status === 'downloading';
                      const isDone = matched?.status === 'completed';
                      const tierTag = getQualityTierTag(src.quality);
                      const isPrebuiltFile = src.kind !== 'hls';
                      const formatLabel = isPrebuiltFile
                        ? decodeURIComponent(src.url).toLowerCase().includes('.mkv')
                          ? 'MKV File'
                          : 'MP4 File'
                        : effectiveMode === 'file'
                          ? 'Single File'
                          : 'HLS Segments';
                      const sizeLabel =
                        src.fileSizeBytes && src.fileSizeBytes > 0
                          ? formatDownloadBytes(src.fileSizeBytes)
                          : null;

                      return (
                        <div
                          key={`${src.id}-${effectiveMode}`}
                          className="rounded-xl bg-[#181818] border border-white/[0.08] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Film className="w-4 h-4 text-[#b3b3b3] shrink-0" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-semibold text-white truncate">
                                    {src.quality}
                                  </p>
                                  {tierTag && (
                                    <span className="px-1.5 py-0.5 rounded bg-white/[0.1] text-[10px] font-semibold text-[#e5e5e5] uppercase tracking-wide shrink-0">
                                      {tierTag}
                                    </span>
                                  )}
                                  {isPrebuiltFile && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-semibold text-emerald-300 uppercase tracking-wide shrink-0">
                                      Prebuilt
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#8c8c8c] truncate">
                                  {[src.label, src.note, formatLabel, sizeLabel]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </div>
                            </div>

                            {isActive && matched ? (
                              <button
                                type="button"
                                onClick={() => cancelDownload(matched.id)}
                                className="h-8 px-3 rounded-lg bg-[#2a2a2a] hover:bg-[#353535] text-xs font-semibold text-white transition shrink-0"
                              >
                                Cancel
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleVideoDownload(src)}
                                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-white hover:bg-white/85 text-[#0f0f0f] text-xs font-bold transition shrink-0"
                              >
                                {isDone ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Saved</span>
                                  </>
                                ) : (
                                  <>
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Save</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {isActive && matched && (
                            <div className="space-y-1">
                              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full bg-[#e50914] transition-all duration-200"
                                  style={{ width: `${Math.max(4, matched.progress)}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-[#b3b3b3] tabular-nums">
                                <span className="truncate">
                                  {matched.quality} · {matched.statusText}
                                </span>
                                <span>
                                  {matched.bytesDownloaded > 0
                                    ? `${formatDownloadBytes(matched.bytesDownloaded)} · ${matched.progress}%`
                                    : `${matched.progress}%`}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#181818] border border-white/[0.06] p-3.5 text-xs leading-relaxed text-[#b3b3b3] space-y-2.5">
                    <p>
                      {errorReason
                        ? `Could not connect to streaming nodes (${errorReason}). Please retry.`
                        : 'Direct MP4/HLS download links are not exposed by the active streaming node for this title right now.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setRetryNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] text-white text-xs font-semibold transition"
                    >
                      Retry Servers
                    </button>
                  </div>
                )}
              </section>

              {/* Subtitles Section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]">
                    Subtitles
                  </h3>
                  <span className="text-[11px] text-[#8c8c8c] tabular-nums">
                    {subtitles.length} available
                  </span>
                </div>

                {subtitles.length > 4 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8c8c8c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={subQuery}
                      onChange={(e) => setSubQuery(e.target.value)}
                      placeholder="Filter subtitle language..."
                      className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#181818] border border-white/10 text-xs text-white placeholder-[#8c8c8c] focus:outline-none focus:border-white/30"
                    />
                  </div>
                )}

                {filteredSubs.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {filteredSubs.map((sub) => {
                      const savedSub = downloads.some(
                        (d) => d.url === sub.url && d.status === 'completed',
                      );
                      return (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#181818] border border-white/[0.06] px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-[#8c8c8c] shrink-0" />
                            <span className="text-xs font-medium text-[#f2f2f2] truncate">
                              {sub.language}
                            </span>
                            <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-white/[0.08] text-[#b3b3b3]">
                              {sub.langCode}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSubtitleDownload(sub)}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-semibold text-white transition shrink-0"
                          >
                            {savedSub ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>Saved</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3 h-3" />
                                <span>.SRT</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#8c8c8c] py-2">
                    {subtitles.length === 0
                      ? 'No external subtitle files found for this episode.'
                      : 'No languages match your filter.'}
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
