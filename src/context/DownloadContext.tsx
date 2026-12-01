import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Check, FolderOpen, Loader2, X } from 'lucide-react';
import {
  cancelTauriDownload,
  downloadDirectVideoOrHls,
  downloadSubtitleFile,
  downloadViaTauriToDisk,
  getDefaultDownloadDir,
  getDownloadLocations,
  isTauriRuntime,
  pickDownloadFolder,
  setCustomDownloadDir,
  triggerBrowserSingleFileDownload,
  type DownloadLocationsPayload,
} from '@/src/services/streamResolver';
import type { DownloadRecord, MediaItem, SubtitleTrack } from '@/src/types/media';

const STORAGE_KEY = 'shaniflix_downloads_v1';
const SAVE_DIR_STORAGE_KEY = 'shaniflix_download_dir_v1';
const MAX_DOWNLOAD_RECORDS = 60;

interface StartVideoDownloadInput {
  item: MediaItem;
  episodeLabel?: string | null;
  quality: string;
  downloadMode?: 'file' | 'segment';
  filename: string;
  url: string;
}

interface StartSubtitleDownloadInput {
  item: MediaItem;
  episodeLabel?: string | null;
  subtitle: SubtitleTrack;
  filename: string;
}

interface DownloadContextValue {
  downloads: DownloadRecord[];
  activeDownloads: DownloadRecord[];
  historyDownloads: DownloadRecord[];
  overallProgress: number;
  downloadsOpen: boolean;
  setDownloadsOpen: (open: boolean) => void;
  isNativeDownload: boolean;
  saveDirectory: string;
  browseSaveDirectory: () => Promise<string | null>;
  resetSaveDirectory: () => Promise<string>;
  startVideoDownload: (input: StartVideoDownloadInput) => string;
  startSubtitleDownload: (input: StartSubtitleDownloadInput) => Promise<void>;
  cancelDownload: (id: string) => void;
  retryDownload: (record: DownloadRecord) => void;
  removeDownload: (id: string) => void;
  clearHistory: () => void;
}

const DownloadContext = createContext<DownloadContextValue | null>(null);

function sanitizeSaveDir(dir: string | null | undefined): string {
  const trimmed = (dir || '').trim();
  if (!trimmed || /%userprofile%/i.test(trimmed)) return '';
  return trimmed.replace(/\\/g, '/');
}

function readStoredSaveDir(): string {
  try {
    return sanitizeSaveDir(window.localStorage.getItem(SAVE_DIR_STORAGE_KEY));
  } catch {
    return '';
  }
}

function writeStoredSaveDir(dir: string): void {
  try {
    if (dir) {
      window.localStorage.setItem(SAVE_DIR_STORAGE_KEY, dir);
    } else {
      window.localStorage.removeItem(SAVE_DIR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readStoredDownloads(): DownloadRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (d): d is DownloadRecord =>
          Boolean(d && typeof d === 'object' && d.id && d.title && d.url),
      )
      .map((d) =>
        d.status === 'downloading'
          ? {
              ...d,
              status: 'cancelled' as const,
              statusText: 'Interrupted — tap Retry',
            }
          : d,
      )
      .slice(0, MAX_DOWNLOAD_RECORDS);
  } catch {
    return [];
  }
}

function writeStoredDownloads(records: DownloadRecord[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(records.slice(0, MAX_DOWNLOAD_RECORDS)),
    );
  } catch {
    // Ignore storage quota issues in WebView
  }
}

export const DownloadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isNativeDownload = isTauriRuntime();
  const [downloads, setDownloads] = useState<DownloadRecord[]>(() => readStoredDownloads());
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [saveDirectory, setSaveDirectory] = useState<string>(() => readStoredSaveDir());
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationPayload, setLocationPayload] = useState<DownloadLocationsPayload | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [customFolderInput, setCustomFolderInput] = useState('');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [savingCustomLocation, setSavingCustomLocation] = useState(false);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const saveDirRef = useRef(saveDirectory);

  useEffect(() => {
    saveDirRef.current = saveDirectory;
    writeStoredSaveDir(saveDirectory);
  }, [saveDirectory]);

  // Resolve real OS user Downloads/ShaniFlix path in Tauri (never literal %userprofile%)
  useEffect(() => {
    if (!isNativeDownload) return;
    if (saveDirectory && !/%userprofile%/i.test(saveDirectory)) return;
    let cancelled = false;
    getDefaultDownloadDir().then((dir) => {
      if (!cancelled && dir) {
        setSaveDirectory(dir);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isNativeDownload, saveDirectory]);

  useEffect(() => {
    writeStoredDownloads(downloads);
  }, [downloads]);

  const browseSaveDirectory = useCallback(async () => {
    if (!isNativeDownload) return null;
    const current = saveDirRef.current || (await getDefaultDownloadDir());
    const locations = await getDownloadLocations();
    if (locations && locations.supportsNativeDialog) {
      const chosen = await pickDownloadFolder(current);
      if (chosen) {
        setSaveDirectory(chosen);
        return chosen;
      }
      return null;
    }

    // Mobile (Android / iOS) or headless: show verified writable storage picker
    setLocationError(null);
    setCustomFolderInput('');
    setLocationPayload(locations);
    setLocationPickerOpen(true);
    if (!locations) {
      setLocationLoading(true);
      try {
        const fetched = await getDownloadLocations();
        setLocationPayload(fetched);
      } finally {
        setLocationLoading(false);
      }
    }
    return null;
  }, [isNativeDownload]);

  const handleSelectLocationOption = useCallback((chosenPath: string) => {
    const clean = sanitizeSaveDir(chosenPath);
    if (clean) {
      setSaveDirectory(clean);
    }
    setLocationError(null);
    setLocationPickerOpen(false);
  }, []);

  const handleApplyCustomLocation = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = customFolderInput.trim();
      if (!trimmed) {
        setLocationError('Enter a subfolder name (e.g. Anime) or full writable path.');
        return;
      }
      setSavingCustomLocation(true);
      setLocationError(null);
      try {
        const resolved = await setCustomDownloadDir(trimmed);
        setSaveDirectory(resolved);
        setLocationPickerOpen(false);
        setCustomFolderInput('');
      } catch (err) {
        setLocationError(
          typeof err === 'string'
            ? err
            : (err as Error)?.message || 'Folder could not be created or accessed on this device.',
        );
      } finally {
        setSavingCustomLocation(false);
      }
    },
    [customFolderInput],
  );

  const resetSaveDirectory = useCallback(async () => {
    if (!isNativeDownload) return '';
    const def = await getDefaultDownloadDir();
    if (def) setSaveDirectory(def);
    return def;
  }, [isNativeDownload]);

  const updateRecord = useCallback((id: string, patch: Partial<DownloadRecord>) => {
    setDownloads((prev) =>
      prev.map((rec) => (rec.id === id ? { ...rec, ...patch } : rec)),
    );
  }, []);

  const executeVideoTransfer = useCallback(
    (
      id: string,
      url: string,
      filename: string,
      downloadMode: 'file' | 'segment' = 'segment',
    ) => {
      if (isNativeDownload) {
        void (async () => {
          try {
            const targetDir = saveDirRef.current || (await getDefaultDownloadDir());
            if (targetDir && !saveDirRef.current) {
              setSaveDirectory(targetDir);
            }
            const res = await downloadViaTauriToDisk({
              downloadId: id,
              url,
              saveDir: targetDir,
              filename,
              downloadMode,
              onProgress: (payload) => {
                updateRecord(id, {
                  progress: payload.percent,
                  statusText: payload.label,
                  bytesDownloaded: payload.bytesDownloaded,
                  totalBytes: payload.totalBytes,
                });
              },
            });
            updateRecord(id, {
              status: 'completed',
              progress: 100,
              statusText: res.fullPath ? `Saved to ${res.fullPath}` : 'Saved to device',
              bytesDownloaded: res.bytesDownloaded,
              filename: res.finalFilename,
              savePath: res.fullPath,
              completedAt: Date.now(),
            });
          } catch (err) {
            const msg = typeof err === 'string' ? err : (err as Error)?.message || '';
            if (msg.toLowerCase().includes('cancelled')) {
              updateRecord(id, {
                status: 'cancelled',
                statusText: 'Cancelled',
              });
            } else {
              updateRecord(id, {
                status: 'failed',
                statusText: msg || 'Download failed — tap Retry',
              });
            }
          }
        })();
        return;
      }

      if (downloadMode === 'file') {
        try {
          const { finalFilename } = triggerBrowserSingleFileDownload({
            url,
            filename,
          });
          updateRecord(id, {
            status: 'completed',
            progress: 100,
            statusText: 'Single file started in browser Downloads',
            filename: finalFilename,
            completedAt: Date.now(),
          });
        } catch {
          updateRecord(id, {
            status: 'failed',
            statusText: 'Could not start single-file download — tap Retry',
          });
        }
        return;
      }

      controllersRef.current.get(id)?.abort();
      const controller = new AbortController();
      controllersRef.current.set(id, controller);

      downloadDirectVideoOrHls({
        url,
        filename,
        signal: controller.signal,
        onProgress: (percent, label, bytesDownloaded = 0, totalBytes = null) => {
          updateRecord(id, {
            progress: percent,
            statusText: label,
            bytesDownloaded,
            totalBytes,
          });
        },
      })
        .then(({ bytesDownloaded, finalFilename }) => {
          updateRecord(id, {
            status: 'completed',
            progress: 100,
            statusText: 'Saved to device',
            bytesDownloaded,
            filename: finalFilename,
            completedAt: Date.now(),
          });
        })
        .catch((err) => {
          const msg = (err as Error)?.message || '';
          if (msg === 'Download cancelled' || controller.signal.aborted) {
            updateRecord(id, {
              status: 'cancelled',
              statusText: 'Cancelled',
            });
          } else {
            updateRecord(id, {
              status: 'failed',
              statusText: 'Blocked by host node — tap Retry',
            });
          }
        })
        .finally(() => {
          controllersRef.current.delete(id);
        });
    },
    [isNativeDownload, updateRecord],
  );

  const startVideoDownload = useCallback(
    (input: StartVideoDownloadInput) => {
      const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const mode: 'file' | 'segment' = input.downloadMode ?? 'segment';
      const record: DownloadRecord = {
        id,
        title: input.item.title,
        mediaType: input.item.mediaType,
        posterUrl: input.item.posterUrl,
        episodeLabel: input.episodeLabel ?? null,
        quality: input.quality,
        kind: 'video',
        downloadMode: mode,
        filename: input.filename,
        url: input.url,
        status: 'downloading',
        progress: 2,
        statusText: mode === 'file' ? 'Preparing single-file transfer...' : 'Starting segment download...',
        bytesDownloaded: 0,
        totalBytes: null,
        savePath: saveDirRef.current ? `${saveDirRef.current}/${input.filename}` : null,
        createdAt: Date.now(),
      };

      setDownloads((prev) => [record, ...prev].slice(0, MAX_DOWNLOAD_RECORDS));
      executeVideoTransfer(id, input.url, input.filename, mode);
      return id;
    },
    [executeVideoTransfer],
  );

  const startSubtitleDownload = useCallback(
    async (input: StartSubtitleDownloadInput) => {
      const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const record: DownloadRecord = {
        id,
        title: input.item.title,
        mediaType: input.item.mediaType,
        posterUrl: input.item.posterUrl,
        episodeLabel: input.episodeLabel ?? null,
        quality: `${input.subtitle.language} (.SRT)`,
        kind: 'subtitle',
        filename: input.filename,
        url: input.subtitle.url,
        status: 'downloading',
        progress: 40,
        statusText: 'Saving subtitle...',
        bytesDownloaded: 0,
        totalBytes: null,
        savePath: saveDirRef.current ? `${saveDirRef.current}/${input.filename}` : null,
        createdAt: Date.now(),
      };
      setDownloads((prev) => [record, ...prev].slice(0, MAX_DOWNLOAD_RECORDS));

      try {
        if (isNativeDownload) {
          const targetDir = saveDirRef.current || (await getDefaultDownloadDir());
          const res = await downloadViaTauriToDisk({
            downloadId: id,
            url: input.subtitle.url,
            saveDir: targetDir,
            filename: input.filename,
          });
          updateRecord(id, {
            status: 'completed',
            progress: 100,
            statusText: res.fullPath ? `Saved to ${res.fullPath}` : 'Saved subtitle',
            bytesDownloaded: res.bytesDownloaded,
            filename: res.finalFilename,
            savePath: res.fullPath,
            completedAt: Date.now(),
          });
          return;
        }

        const { bytesDownloaded, finalFilename } = await downloadSubtitleFile({
          url: input.subtitle.url,
          filename: input.filename,
        });
        updateRecord(id, {
          status: 'completed',
          progress: 100,
          statusText: 'Saved subtitle',
          bytesDownloaded,
          filename: finalFilename,
          completedAt: Date.now(),
        });
      } catch {
        updateRecord(id, {
          status: 'failed',
          statusText: 'Subtitle transfer failed',
        });
      }
    },
    [isNativeDownload, updateRecord],
  );

  const cancelDownload = useCallback(
    (id: string) => {
      if (isNativeDownload) {
        void cancelTauriDownload(id);
      }
      const controller = controllersRef.current.get(id);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(id);
      }
      setDownloads((prev) =>
        prev.map((rec) =>
          rec.id === id
            ? { ...rec, status: 'cancelled', statusText: 'Cancelled' }
            : rec,
        ),
      );
    },
    [isNativeDownload],
  );

  const retryDownload = useCallback(
    (record: DownloadRecord) => {
      if (record.kind === 'subtitle') {
        updateRecord(record.id, {
          status: 'downloading',
          progress: 40,
          statusText: 'Retrying subtitle...',
        });
        const retrySub = async () => {
          if (isNativeDownload) {
            const targetDir = saveDirRef.current || (await getDefaultDownloadDir());
            return downloadViaTauriToDisk({
              downloadId: record.id,
              url: record.url,
              saveDir: targetDir,
              filename: record.filename,
            });
          }
          return downloadSubtitleFile({ url: record.url, filename: record.filename });
        };

        retrySub()
          .then((res) => {
            const fullPath =
              'fullPath' in res && typeof res.fullPath === 'string' ? res.fullPath : null;
            updateRecord(record.id, {
              status: 'completed',
              progress: 100,
              statusText: fullPath ? `Saved to ${fullPath}` : 'Saved subtitle',
              bytesDownloaded: res.bytesDownloaded,
              savePath: fullPath,
              completedAt: Date.now(),
            });
          })
          .catch(() => {
            updateRecord(record.id, {
              status: 'failed',
              statusText: 'Subtitle transfer failed',
            });
          });
        return;
      }

      updateRecord(record.id, {
        status: 'downloading',
        progress: 2,
        bytesDownloaded: 0,
        statusText: 'Reconnecting...',
      });
      executeVideoTransfer(
        record.id,
        record.url,
        record.filename,
        record.downloadMode ?? 'segment',
      );
    },
    [executeVideoTransfer, isNativeDownload, updateRecord],
  );

  const removeDownload = useCallback(
    (id: string) => {
      if (isNativeDownload) {
        void cancelTauriDownload(id);
      }
      controllersRef.current.get(id)?.abort();
      controllersRef.current.delete(id);
      setDownloads((prev) => prev.filter((rec) => rec.id !== id));
    },
    [isNativeDownload],
  );

  const clearHistory = useCallback(() => {
    setDownloads((prev) => prev.filter((rec) => rec.status === 'downloading'));
  }, []);

  const activeDownloads = useMemo(
    () => downloads.filter((d) => d.status === 'downloading'),
    [downloads],
  );

  const historyDownloads = useMemo(
    () => downloads.filter((d) => d.status !== 'downloading'),
    [downloads],
  );

  const overallProgress = useMemo(() => {
    if (activeDownloads.length === 0) return 0;
    const sum = activeDownloads.reduce((acc, d) => acc + d.progress, 0);
    return Math.round(sum / activeDownloads.length);
  }, [activeDownloads]);

  const value = useMemo<DownloadContextValue>(
    () => ({
      downloads,
      activeDownloads,
      historyDownloads,
      overallProgress,
      downloadsOpen,
      setDownloadsOpen,
      isNativeDownload,
      saveDirectory,
      browseSaveDirectory,
      resetSaveDirectory,
      startVideoDownload,
      startSubtitleDownload,
      cancelDownload,
      retryDownload,
      removeDownload,
      clearHistory,
    }),
    [
      downloads,
      activeDownloads,
      historyDownloads,
      overallProgress,
      downloadsOpen,
      isNativeDownload,
      saveDirectory,
      browseSaveDirectory,
      resetSaveDirectory,
      startVideoDownload,
      startSubtitleDownload,
      cancelDownload,
      retryDownload,
      removeDownload,
      clearHistory,
    ],
  );

  return (
    <DownloadContext.Provider value={value}>
      {children}

      {locationPickerOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Choose Download Location"
          onClick={() => setLocationPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-[440px] rounded-t-2xl sm:rounded-2xl bg-[#141414] border border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-white">
                  <FolderOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-white leading-tight">
                    Download Location
                  </h2>
                  <p className="text-[11px] text-[#8c8c8c] truncate">
                    Select a writable storage folder on this device
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLocationPickerOpen(false)}
                aria-label="Close download location picker"
                className="inline-flex items-center justify-center h-8 w-8 rounded-full text-[#8c8c8c] hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {locationLoading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-xs text-[#b3b3b3]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#e50914]" />
                  <span>Checking writable storage folders...</span>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {(locationPayload?.options ?? []).map((opt) => {
                      const isSelected = saveDirectory === opt.path;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectLocationOption(opt.path)}
                          className={`w-full text-left rounded-xl p-3 border transition flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-white/[0.09] border-white/30'
                              : 'bg-[#181818] border-white/[0.08] hover:border-white/20'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-white truncate">
                                {opt.label}
                              </span>
                              {opt.recommended && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-semibold text-emerald-300 shrink-0">
                                  Recommended
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#8c8c8c] mt-0.5">
                              {opt.description}
                            </p>
                            <p className="font-mono text-[10px] text-[#b3b3b3] truncate mt-1">
                              {opt.path}
                            </p>
                          </div>
                          {isSelected && (
                            <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => void handleApplyCustomLocation(e)}
                    className="rounded-xl bg-[#181818] border border-white/[0.08] p-3.5 space-y-2.5"
                  >
                    <label
                      htmlFor="custom-download-dir-input"
                      className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8c8c8c]"
                    >
                      Custom Folder Name or Full Path
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="custom-download-dir-input"
                        type="text"
                        value={customFolderInput}
                        onChange={(e) => {
                          setCustomFolderInput(e.target.value);
                          if (locationError) setLocationError(null);
                        }}
                        placeholder="e.g. Movies or /storage/emulated/0/Download/Movies"
                        className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#212121] border border-white/10 text-xs text-white placeholder-[#737373] focus:outline-none focus:border-white/30"
                      />
                      <button
                        type="submit"
                        disabled={savingCustomLocation}
                        className="h-9 px-3.5 rounded-lg bg-white hover:bg-white/85 disabled:opacity-60 text-[#0f0f0f] text-xs font-bold transition shrink-0"
                      >
                        {savingCustomLocation ? 'Checking...' : 'Use'}
                      </button>
                    </div>
                    {locationError && (
                      <p className="text-[11px] text-[#ff4651] leading-snug">
                        {locationError}
                      </p>
                    )}
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </DownloadContext.Provider>
  );
};

export function useDownloadManager(): DownloadContextValue {
  const ctx = useContext(DownloadContext);
  if (!ctx) {
    throw new Error('useDownloadManager must be used within DownloadProvider');
  }
  return ctx;
}
