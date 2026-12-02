import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  Search,
  Play,
  Pause,
  Loader2,
  X,
  Sparkles,
  Globe,
  Tag,
  Check,
  Plus,
  Bookmark,
  Trash2,
  CheckSquare,
  Square,
  Signal,
} from 'lucide-react';
import type { RadioStation } from '../types/music';
import {
  radioService,
  RADIO_COUNTRIES,
  RADIO_GENRES,
  CURATED_RADIO_SUGGESTIONS,
} from '../services/radioService';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';

const CANONICAL_ALPHA_ORDER = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ#';

function getAlphaSortKey(raw: string): string {
  return (raw || '').trim().replace(/^[^a-zA-Z0-9\u00C0-\u024F]+/, '').trim();
}

function getIndexLetter(raw: string): string {
  const cleaned = getAlphaSortKey(raw);
  if (!cleaned) return '#';
  const first = cleaned[0];
  if (first === 'ñ' || first === 'Ñ') return 'Ñ';
  const normalized = first
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return /^[A-Z]$/.test(normalized) ? normalized : '#';
}

function groupAlphabetically<T>(
  items: T[],
  getLabel: (item: T) => string
): {
  groups: Array<{ letter: string; items: T[] }>;
  orderedItems: T[];
} {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const letter = getIndexLetter(getLabel(item));
    const list = buckets.get(letter);
    if (list) list.push(item);
    else buckets.set(letter, [item]);
  }

  const sortedLetters = Array.from(buckets.keys()).sort((a, b) => {
    const ia = CANONICAL_ALPHA_ORDER.indexOf(a);
    const ib = CANONICAL_ALPHA_ORDER.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });

  const groups: Array<{ letter: string; items: T[] }> = [];
  const orderedItems: T[] = [];

  for (const letter of sortedLetters) {
    const bucket = buckets.get(letter)!;
    bucket.sort((a, b) =>
      getAlphaSortKey(getLabel(a)).localeCompare(getAlphaSortKey(getLabel(b)), 'es', {
        sensitivity: 'base',
      })
    );
    orderedItems.push(...bucket);
    groups.push({ letter, items: bucket });
  }

  return { groups, orderedItems };
}

const AlphaSectionHeader: React.FC<{ id: string; letter: string; count: number }> = ({
  id,
  letter,
  count,
}) => (
  <div id={id} className="flex items-center gap-3 scroll-mt-28 md:scroll-mt-36">
    <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-lg bg-[var(--theme-badge-bg)] border border-[var(--theme-badge-border)] text-xs font-mono-tech font-extrabold text-[var(--theme-accent)] shrink-0">
      {letter}
    </span>
    <div className="h-px flex-1 bg-[var(--border-subtle)]" />
    <span className="text-xs font-mono-tech text-[var(--text-muted)] shrink-0 tabular-nums">
      {count}
    </span>
  </div>
);

const RadioAlphaBar: React.FC<{ letters: string[]; prefix: string }> = ({ letters, prefix }) => {
  const { currentTrack } = usePlayer();
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );
  const [scrubLetter, setScrubLetter] = useState<string | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const lastScrubbedRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  if (letters.length <= 1) return null;

  const scrollToLetter = (letter: string, instant = false) => {
    const el = document.getElementById(`${prefix}-${letter}`);
    el?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
  };

  const handleMobileScrubAtY = (clientY: number) => {
    const nav = mobileNavRef.current;
    if (!nav || letters.length === 0) return;
    const rect = nav.getBoundingClientRect();
    const padY = 6;
    const innerTop = rect.top + padY;
    const innerHeight = Math.max(1, rect.height - padY * 2);
    const ratio = Math.min(0.9999, Math.max(0, (clientY - innerTop) / innerHeight));
    const idx = Math.min(letters.length - 1, Math.max(0, Math.floor(ratio * letters.length)));
    const letter = letters[idx];
    if (letter && letter !== lastScrubbedRef.current) {
      lastScrubbedRef.current = letter;
      setScrubLetter(letter);
      scrollToLetter(letter, true);
    }
  };

  const topOffset = 104;
  const bottomOffset = currentTrack ? 120 : 60;
  const availableHeight = Math.max(180, viewportHeight - topOffset - bottomOffset);
  const usableHeight = Math.max(160, availableHeight - 12);
  const perLetterPx = Math.floor(usableHeight / letters.length);
  const itemHeight = Math.min(26, Math.max(13, perLetterPx));
  const needsScroll = letters.length * itemHeight > usableHeight;
  const fontSize = itemHeight >= 22 ? 12 : itemHeight >= 18 ? 11 : itemHeight >= 15 ? 10 : 9;

  return (
    <>
      {/* Desktop sticky letter bar */}
      <div className="hidden md:block sticky top-[57px] z-10 -mx-6 lg:-mx-10 xl:-mx-12 px-6 lg:px-10 xl:px-12 py-2 bg-[var(--bg-canvas)]/92 backdrop-blur-xl border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-1">
          {letters.map((letter) => (
            <button
              key={letter}
              type="button"
              onClick={() => scrollToLetter(letter)}
              className="min-w-[28px] h-7 px-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--theme-badge-bg)] border border-[var(--border-subtle)] hover:border-[var(--theme-badge-border)] text-xs font-mono-tech font-bold text-[var(--text-secondary)] hover:text-[var(--theme-accent)] transition shrink-0 cursor-pointer"
            >
              {letter}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile fixed vertical scrub bar */}
      <div
        className="md:hidden fixed right-1 z-30 flex items-center pointer-events-none"
        style={{ top: `${topOffset}px`, bottom: `${bottomOffset}px` }}
      >
        {scrubLetter && (
          <div className="mr-2.5 w-11 h-11 rounded-2xl bg-[var(--bg-elevated)]/95 border border-[var(--theme-badge-border)] text-[var(--theme-accent)] shadow-2xl flex items-center justify-center font-mono-tech text-lg font-extrabold">
            {scrubLetter}
          </div>
        )}
        <nav
          ref={mobileNavRef}
          aria-label="Índice alfabético"
          onTouchStart={(e) => {
            if (e.touches.length > 0) {
              lastScrubbedRef.current = null;
              handleMobileScrubAtY(e.touches[0].clientY);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length > 0) {
              e.preventDefault();
              handleMobileScrubAtY(e.touches[0].clientY);
            }
          }}
          onTouchEnd={() => {
            setScrubLetter(null);
            lastScrubbedRef.current = null;
          }}
          onTouchCancel={() => {
            setScrubLetter(null);
            lastScrubbedRef.current = null;
          }}
          className={`pointer-events-auto select-none touch-none flex flex-col items-center py-1.5 px-1 rounded-full bg-[var(--bg-elevated)]/90 backdrop-blur-md border border-[var(--border-strong)] shadow-xl ${
            needsScroll ? 'max-h-full overflow-y-auto no-scrollbar' : 'overflow-hidden'
          }`}
        >
          {letters.map((letter) => {
            const isActive = scrubLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => scrollToLetter(letter, true)}
                style={{ height: `${itemHeight}px`, fontSize: `${fontSize}px`, lineHeight: 1 }}
                className={`w-6 flex items-center justify-center rounded-full font-mono-tech font-bold transition shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--theme-accent)] text-white scale-110'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
};

const QUICK_SUGGESTION_CHIPS: Array<{ label: string; countryCode: string; tag: string }> = [
  { label: 'España · Populares', countryCode: 'ES', tag: '' },
  { label: 'Rock España', countryCode: 'ES', tag: 'rock' },
  { label: 'Noticias España', countryCode: 'ES', tag: 'news' },
  { label: 'Deportes', countryCode: 'ES', tag: 'sports' },
  { label: 'Rock Clásico', countryCode: '', tag: 'classic rock' },
  { label: 'Jazz', countryCode: '', tag: 'jazz' },
  { label: 'Clásica', countryCode: '', tag: 'classical' },
  { label: 'Años 80', countryCode: '', tag: '80s' },
  { label: 'Indie', countryCode: '', tag: 'indie' },
  { label: 'Reino Unido', countryCode: 'GB', tag: '' },
];

const StationLogo: React.FC<{ station: RadioStation; isCurrent: boolean }> = ({
  station,
  isCurrent,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="w-11 h-11 rounded-xl overflow-hidden bg-black/30 border border-[var(--border-subtle)] flex items-center justify-center shrink-0 relative">
      {station.favicon && !imgFailed ? (
        <img
          src={station.favicon}
          alt={station.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain bg-white/5 p-1"
        />
      ) : (
        <Radio
          className={`w-5 h-5 ${
            isCurrent ? 'text-[var(--theme-accent)]' : 'text-[var(--text-muted)]'
          }`}
        />
      )}
    </div>
  );
};

export const RadioView: React.FC = () => {
  const {
    savedRadioStations,
    isRadioStationSaved,
    toggleSaveRadioStation,
    saveMultipleRadioStations,
    removeRadioStation,
  } = useLibrary();
  const { currentTrack, isPlaying, isLoading, playTrack, togglePlay } = usePlayer();

  const [viewMode, setViewMode] = useState<'discover' | 'saved'>(() =>
    savedRadioStations.length > 0 ? 'saved' : 'discover'
  );
  const [nameQuery, setNameQuery] = useState('');
  const [countryCode, setCountryCode] = useState('ES');
  const [genreTag, setGenreTag] = useState('');
  const [activeChip, setActiveChip] = useState('España · Populares');

  const [results, setResults] = useState<RadioStation[]>(CURATED_RADIO_SUGGESTIONS);
  const [loading, setLoading] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);

  // Multi-selection for batch saving search results
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [savedFilter, setSavedFilter] = useState('');

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const loadSuggestions = async (country: string = 'ES') => {
    setLoading(true);
    setHasSearched(false);
    setSelectedIds(new Set());
    try {
      const list = await radioService.getSuggestions(country);
      setResults(list.length > 0 ? list : CURATED_RADIO_SUGGESTIONS);
    } finally {
      setLoading(false);
    }
  };

  const runSearch = async (params: { name?: string; countryCode?: string; tag?: string }) => {
    setLoading(true);
    setHasSearched(true);
    setSelectedIds(new Set());
    try {
      const list = await radioService.searchStations({
        name: params.name,
        countryCode: params.countryCode,
        tag: params.tag,
        limit: 60,
      });
      setResults(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSuggestions('ES');
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveChip('');
    if (!nameQuery.trim() && !countryCode && !genreTag) {
      loadSuggestions('ES');
      return;
    }
    runSearch({
      name: nameQuery.trim(),
      countryCode,
      tag: genreTag,
    });
  };

  const handleChipClick = (chip: (typeof QUICK_SUGGESTION_CHIPS)[number]) => {
    setActiveChip(chip.label);
    setNameQuery('');
    setCountryCode(chip.countryCode);
    setGenreTag(chip.tag);
    if (!chip.tag && chip.countryCode === 'ES') {
      loadSuggestions('ES');
    } else {
      runSearch({
        countryCode: chip.countryCode,
        tag: chip.tag,
      });
    }
  };

  const handlePlayStation = (station: RadioStation, pool: RadioStation[]) => {
    const trackId = `radio_${station.id}`;
    if (currentTrack?.id === trackId) {
      togglePlay();
      return;
    }
    radioService.registerClick(station.id);
    const track = radioService.stationToTrack(station);
    const queue = pool.map((s) => radioService.stationToTrack(s));
    playTrack(track, queue);
  };

  const toggleSelectStation = (stationId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(stationId)) next.delete(stationId);
      else next.add(stationId);
      return next;
    });
  };

  const handleSaveSelected = () => {
    const toSave = results.filter((st) => selectedIds.has(st.id));
    if (toSave.length === 0) return;
    saveMultipleRadioStations(toSave);
    setSelectedIds(new Set());
    showToast(
      toSave.length === 1
        ? `«${toSave[0].name}» guardada en tu lista`
        : `${toSave.length} emisoras guardadas en tu lista`
    );
  };

  const handleSelectAllUnsaved = () => {
    const unsavedIds = results.filter((st) => !isRadioStationSaved(st.id)).map((st) => st.id);
    if (unsavedIds.length === 0) return;
    if (selectedIds.size === unsavedIds.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(unsavedIds));
    }
  };

  // Alphabetical groups for Discover/Results
  const { groups: discoverGroups, orderedItems: orderedDiscover } = useMemo(
    () => groupAlphabetically(results, (st) => st.name),
    [results]
  );

  // Filtered + Alphabetical groups for Saved stations
  const filteredSaved = useMemo(() => {
    const q = savedFilter.trim().toLowerCase();
    if (!q) return savedRadioStations;
    return savedRadioStations.filter((st) =>
      `${st.name} ${st.country || ''} ${(st.tags || []).join(' ')}`.toLowerCase().includes(q)
    );
  }, [savedRadioStations, savedFilter]);

  const { groups: savedGroups, orderedItems: orderedSaved } = useMemo(
    () => groupAlphabetically(filteredSaved, (st) => st.name),
    [filteredSaved]
  );

  const unsavedInResultsCount = useMemo(
    () => results.filter((st) => !isRadioStationSaved(st.id)).length,
    [results, savedRadioStations]
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="w-6 h-6 text-[var(--theme-accent)]" />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Radio
            </h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Emisiones oficiales en directo · Sigue sonando con la pantalla apagada
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex p-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('saved')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'saved'
                ? 'bg-[var(--theme-accent)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Mis Emisoras ({savedRadioStations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('discover')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'discover'
                ? 'bg-[var(--theme-accent)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Buscar y Sugerencias</span>
          </button>
        </div>
      </div>

      {/* Save Toast */}
      {savedToast && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* ==================== SAVED STATIONS VIEW ==================== */}
      {viewMode === 'saved' && (
        <div className="space-y-5">
          {savedRadioStations.length === 0 ? (
            <div className="py-12 px-6 text-center rounded-2xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-strong)] space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--theme-badge-bg)] text-[var(--theme-accent)] flex items-center justify-center mx-auto">
                <Radio className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Tu lista de emisoras está vacía
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                  Busca por país, tipo de emisora o nombre y guarda tus cadenas favoritas para
                  tenerlas ordenadas alfabéticamente siempre a mano.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('discover')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--theme-accent)] text-white text-xs font-bold hover:brightness-110 transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Explorar emisoras y sugerencias
              </button>
            </div>
          ) : (
            <>
              {/* Quick filter inside saved stations */}
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={savedFilter}
                  onChange={(e) => setSavedFilter(e.target.value)}
                  placeholder="Filtrar en tus emisoras guardadas..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--theme-accent)]"
                />
                {savedFilter && (
                  <button
                    type="button"
                    onClick={() => setSavedFilter('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {filteredSaved.length === 0 ? (
                <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                  Ninguna emisora guardada coincide con «{savedFilter}».
                </div>
              ) : (
                <div className="space-y-5 pr-7 md:pr-0">
                  <RadioAlphaBar
                    letters={savedGroups.map((g) => g.letter)}
                    prefix="alpha-radio-saved"
                  />
                  {savedGroups.map((group) => (
                    <div key={group.letter} className="space-y-2.5">
                      <AlphaSectionHeader
                        id={`alpha-radio-saved-${group.letter}`}
                        letter={group.letter}
                        count={group.items.length}
                      />
                      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                        {group.items.map((station) => {
                          const isCurrent = currentTrack?.id === `radio_${station.id}`;
                          return (
                            <div
                              key={station.id}
                              onClick={() => handlePlayStation(station, orderedSaved)}
                              className={`flex items-center gap-3 px-3.5 py-3 hover:bg-[var(--bg-surface-hover)] transition cursor-pointer ${
                                isCurrent ? 'bg-[var(--theme-badge-bg)]/40' : ''
                              }`}
                            >
                              <StationLogo station={station} isCurrent={isCurrent} />

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <p
                                    className={`text-sm font-bold truncate ${
                                      isCurrent
                                        ? 'text-[var(--theme-accent)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {station.name}
                                  </p>
                                  {isCurrent && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-[10px] font-bold text-red-400 shrink-0">
                                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                      EN DIRECTO
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {station.country && <span>{station.country}</span>}
                                  {station.tags && station.tags.length > 0 && (
                                    <span>· {station.tags.slice(0, 2).join(', ')}</span>
                                  )}
                                  {station.bitrate && (
                                    <span className="font-mono-tech">· {station.bitrate}k</span>
                                  )}
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-1.5 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => handlePlayStation(station, orderedSaved)}
                                  className="w-9 h-9 rounded-full bg-[var(--theme-accent)] text-white flex items-center justify-center hover:brightness-110 transition cursor-pointer"
                                  title={isCurrent && isPlaying ? 'Pausar' : 'Escuchar en directo'}
                                >
                                  {isCurrent && isLoading ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : isCurrent && isPlaying ? (
                                    <Pause className="w-4 h-4 fill-current" />
                                  ) : (
                                    <Play className="w-4 h-4 fill-current ml-0.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeRadioStation(station.id)}
                                  className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                  title="Quitar de Mis Emisoras"
                                  aria-label="Quitar emisora"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Quick suggestions preview even when viewing saved stations */}
          <section className="pt-2">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--theme-accent)]" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Sugerencias destacadas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('discover')}
                className="text-xs font-bold text-[var(--theme-accent)] hover:underline cursor-pointer"
              >
                Buscar más →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {CURATED_RADIO_SUGGESTIONS.slice(0, 8).map((st) => {
                const saved = isRadioStationSaved(st.id);
                const isCurrent = currentTrack?.id === `radio_${st.id}`;
                return (
                  <div
                    key={st.id}
                    onClick={() => handlePlayStation(st, CURATED_RADIO_SUGGESTIONS)}
                    className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition cursor-pointer"
                  >
                    <StationLogo station={st} isCurrent={isCurrent} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {st.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {st.tags?.slice(0, 2).join(' · ') || 'España'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveRadioStation(st);
                      }}
                      className={`p-1.5 rounded-lg border transition shrink-0 cursor-pointer ${
                        saved
                          ? 'bg-[var(--theme-badge-bg)] border-[var(--theme-badge-border)] text-[var(--theme-accent)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                      title={saved ? 'Guardada en Mis Emisoras' : 'Guardar en Mis Emisoras'}
                    >
                      {saved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== DISCOVER & SEARCH VIEW ==================== */}
      {viewMode === 'discover' && (
        <div className="space-y-6">
          {/* Multi-filter Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={nameQuery}
                  onChange={(e) => setNameQuery(e.target.value)}
                  placeholder="Buscar emisora por nombre (ej. Cadena SER, RockFM, BBC, Jazz...)"
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--theme-accent)]"
                />
                {nameQuery && (
                  <button
                    type="button"
                    onClick={() => setNameQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[var(--theme-accent)] text-white font-bold text-sm hover:brightness-110 transition cursor-pointer shrink-0"
              >
                Buscar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Country Selector */}
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <Globe className="w-4 h-4 text-[var(--theme-accent)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--text-muted)] shrink-0">
                  País:
                </span>
                <select
                  value={countryCode}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setCountryCode(nextCountry);
                    setActiveChip('');
                    runSearch({
                      name: nameQuery.trim(),
                      countryCode: nextCountry,
                      tag: genreTag,
                    });
                  }}
                  className="flex-1 bg-transparent text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  {RADIO_COUNTRIES.map((c) => (
                    <option key={c.code || 'all'} value={c.code} className="bg-zinc-900 text-white">
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              {/* Genre / Type Selector */}
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <Tag className="w-4 h-4 text-[var(--theme-accent)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--text-muted)] shrink-0">
                  Tipo:
                </span>
                <select
                  value={genreTag}
                  onChange={(e) => {
                    const nextTag = e.target.value;
                    setGenreTag(nextTag);
                    setActiveChip('');
                    runSearch({
                      name: nameQuery.trim(),
                      countryCode,
                      tag: nextTag,
                    });
                  }}
                  className="flex-1 bg-transparent text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  {RADIO_GENRES.map((g) => (
                    <option key={g.tag || 'all'} value={g.tag} className="bg-zinc-900 text-white">
                      {g.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </form>

          {/* Suggestion Chips */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Sparkles className="w-4 h-4 text-[var(--theme-accent)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Sugerencias rápidas
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    activeChip === chip.label
                      ? 'bg-[var(--theme-badge-bg)] text-[var(--theme-accent)] border border-[var(--theme-badge-border)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Results Toolbar + Multi-select Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Signal className="w-4 h-4 text-[var(--theme-accent)]" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {hasSearched ? 'Resultados de búsqueda' : 'Emisoras sugeridas'} ({results.length})
              </h2>
            </div>

            {results.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {unsavedInResultsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllUnsaved}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    {selectedIds.size === unsavedInResultsCount ? (
                      <CheckSquare className="w-3.5 h-3.5 text-[var(--theme-accent)]" />
                    ) : (
                      <Square className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {selectedIds.size === unsavedInResultsCount
                        ? 'Deseleccionar'
                        : 'Seleccionar todas'}
                    </span>
                  </button>
                )}

                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleSaveSelected}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--theme-accent)] text-white text-xs font-bold shadow-md hover:brightness-110 transition cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Guardar seleccionadas ({selectedIds.size})</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Results List with Alphabetical Separators */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-[var(--text-muted)]">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--theme-accent)] mb-2" />
              <p className="text-xs font-medium">Buscando emisoras en directo (HTTPS)...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="py-14 text-center rounded-2xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-strong)] space-y-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No se encontraron emisoras HTTPS para esos filtros.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Prueba quitando el filtro de tipo o buscando otro nombre o país.
              </p>
            </div>
          ) : (
            <div className="space-y-5 pr-7 md:pr-0">
              <RadioAlphaBar
                letters={discoverGroups.map((g) => g.letter)}
                prefix="alpha-radio-discover"
              />
              {discoverGroups.map((group) => (
                <div key={group.letter} className="space-y-2.5">
                  <AlphaSectionHeader
                    id={`alpha-radio-discover-${group.letter}`}
                    letter={group.letter}
                    count={group.items.length}
                  />
                  <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                    {group.items.map((station) => {
                      const saved = isRadioStationSaved(station.id);
                      const checked = selectedIds.has(station.id);
                      const isCurrent = currentTrack?.id === `radio_${station.id}`;

                      return (
                        <div
                          key={station.id}
                          onClick={() => handlePlayStation(station, orderedDiscover)}
                          className={`flex items-center gap-3 px-3.5 py-3 hover:bg-[var(--bg-surface-hover)] transition cursor-pointer ${
                            isCurrent ? 'bg-[var(--theme-badge-bg)]/40' : ''
                          }`}
                        >
                          {/* Multi-select checkbox */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!saved) toggleSelectStation(station.id);
                            }}
                            disabled={saved}
                            className={`p-1 rounded-lg transition shrink-0 ${
                              saved
                                ? 'text-emerald-400 cursor-default'
                                : checked
                                ? 'text-[var(--theme-accent)] cursor-pointer'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer'
                            }`}
                            title={
                              saved
                                ? 'Ya está en tu lista'
                                : checked
                                ? 'Quitar de la selección'
                                : 'Seleccionar para guardar'
                            }
                          >
                            {saved || checked ? (
                              <CheckSquare className="w-4.5 h-4.5" />
                            ) : (
                              <Square className="w-4.5 h-4.5" />
                            )}
                          </button>

                          <StationLogo station={station} isCurrent={isCurrent} />

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <p
                                className={`text-sm font-bold truncate ${
                                  isCurrent
                                    ? 'text-[var(--theme-accent)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {station.name}
                              </p>
                              {isCurrent && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-[10px] font-bold text-red-400 shrink-0">
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                  EN DIRECTO
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--text-muted)]">
                              {station.country && <span>{station.country}</span>}
                              {station.tags && station.tags.length > 0 && (
                                <span>· {station.tags.slice(0, 3).join(', ')}</span>
                              )}
                              {station.codec && (
                                <span className="font-mono-tech">· {station.codec}</span>
                              )}
                              {station.bitrate && (
                                <span className="font-mono-tech">{station.bitrate}k</span>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handlePlayStation(station, orderedDiscover)}
                              className="w-9 h-9 rounded-full bg-[var(--theme-accent)] text-white flex items-center justify-center hover:brightness-110 transition cursor-pointer"
                              title={isCurrent && isPlaying ? 'Pausar' : 'Escuchar en directo'}
                            >
                              {isCurrent && isLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : isCurrent && isPlaying ? (
                                <Pause className="w-4 h-4 fill-current" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                toggleSaveRadioStation(station);
                                if (!saved) {
                                  setSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    next.delete(station.id);
                                    return next;
                                  });
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                saved
                                  ? 'bg-[var(--theme-badge-bg)] border-[var(--theme-badge-border)] text-[var(--theme-accent)]'
                                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                              title={saved ? 'Quitar de Mis Emisoras' : 'Guardar en Mis Emisoras'}
                            >
                              {saved ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Guardada</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Guardar</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
