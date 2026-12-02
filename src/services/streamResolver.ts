import type { Track, AudioSourceType, SponsorSegment } from '../types/music';
import { ROCK_ANTHOLOGY } from '../data/rockAnthology';

class StreamResolver {
  private streamCache = new Map<string, { url: string; expiresAt: number }>();
  private pendingResolutions = new Map<string, Promise<string | null>>();

  public invalidateStreamCache(youtubeId: string): void {
    this.streamCache.delete(youtubeId);
  }

  /**
   * Search full-length tracks across YouTube, Built-in 80s Rock Anthology, and Audius.
   * Seamlessly works on desktop local dev, GitHub Pages, and mobile devices with zero backend requirement.
   */
  async search(
    query: string,
    filterSource: AudioSourceType | 'all' = 'all',
    page: number = 1
  ): Promise<Track[]> {
    const term = query.trim();
    if (!term) return [];

    const tracks: Track[] = [];

    // Check if query is a direct YouTube URL or 11-char Video ID
    const ytMatch =
      term.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/) ||
      (term.length === 11 && /^[a-zA-Z0-9_-]{11}$/.test(term) ? [null, term] : null);

    if (ytMatch && ytMatch[1]) {
      const videoId = ytMatch[1];
      return [
        {
          id: videoId,
          title: `Vídeo de YouTube (${videoId})`,
          artist: 'YouTube',
          album: 'YouTube Music',
          duration: 240,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          source: 'youtube',
          youtubeId: videoId,
          views: 1_000_000,
          viewsFormatted: 'Enlace Directo',
        },
      ];
    }

    // 1. Search YouTube (Live Invidious search on GitHub Pages + Local Dev Middleware + Curated Local Matches)
    if (filterSource === 'all' || filterSource === 'youtube') {
      let ytEndpointLoaded = false;

      // 1a. Try local dev server proxy if available (localhost)
      try {
        const res = await fetch(
          `/api/yt/search?q=${encodeURIComponent(term)}&page=${page}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (res.ok) {
          const ytVideos = await res.json();
          if (Array.isArray(ytVideos) && ytVideos.length > 0) {
            tracks.push(...ytVideos);
            ytEndpointLoaded = true;
          }
        }
      } catch {
        // Expected on GitHub Pages / Static production
      }

      // 1b. If on static deployment (GitHub Pages), query live YouTube via public API
      if (!ytEndpointLoaded) {
        const liveYtTracks = await this.searchYouTubeLive(term, page);
        if (liveYtTracks.length > 0) {
          tracks.push(...liveYtTracks);
          ytEndpointLoaded = true;
        }
      }

      // 1c. Match against curated Rock Anthology (only when strictly relevant to the actual query)
      const lower = term.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const words = lower.split(/[\s,.-]+/).filter((w) => w.length > 2);

      const isStrictRockCatalogQuery =
        lower.includes('rock 80') ||
        lower.includes('rock clasico') ||
        lower.includes('rock anthology') ||
        lower === 'rock';

      const ROCK_STOPWORDS = new Set([
        'the', 'and', 'for', 'with', 'from', 'los', 'las', 'del', 'con', 'para', 'por',
        'una', 'uno', 'you', 'all', 'out', 'into', 'that', 'this', 'music', 'song',
      ]);
      const significantWords = words.filter((w) => !ROCK_STOPWORDS.has(w) && w.length >= 3);

      const matchedLocal = ROCK_ANTHOLOGY.filter((t) => {
        const text = `${t.title} ${t.artist} ${t.album || ''}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

        if (isStrictRockCatalogQuery) return true;
        if (significantWords.length === 0) return false;

        // For 1 or 2 significant words, all must match in the track text
        if (significantWords.length <= 2) {
          return significantWords.every((w) => text.includes(w));
        }

        // For 3+ words, require that both title & artist or 80%+ of words match
        const matchCount = significantWords.filter((w) => text.includes(w)).length;
        return matchCount >= Math.ceil(significantWords.length * 0.8);
      });

      if (matchedLocal.length > 0) {
        const existingIds = new Set(tracks.map((t) => t.youtubeId || t.id));
        for (const localTrack of matchedLocal) {
          if (!existingIds.has(localTrack.youtubeId || localTrack.id)) {
            tracks.push(localTrack);
            existingIds.add(localTrack.youtubeId || localTrack.id);
          }
        }
      }
    }

    // 2. Search Audius (Full-length free streaming tracks)
    if (filterSource === 'all' || filterSource === 'audius') {
      try {
        const offset = (page - 1) * 30;
        const audiusUrl = `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(term)}&app_name=mixtape_music&limit=60&offset=${offset}`;
        const res = await fetch(audiusUrl, { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.data)) {
            for (const item of data.data) {
              if (!item.title || item.is_streamable === false || item.is_delete) continue;
              const cover = item.artwork?.['480x480'] || item.artwork?.['150x150'];
              if (!cover) continue;

              const plays = item.play_count || 10000;
              let viewsFormatted = '';
              if (plays >= 1_000_000) {
                viewsFormatted = (plays / 1_000_000).toFixed(1) + 'M reprod.';
              } else if (plays >= 1000) {
                viewsFormatted = Math.round(plays / 1000) + 'K reprod.';
              }

              tracks.push({
                id: `audius_${item.id}`,
                title: item.title,
                artist: item.user?.name || 'Artista Independiente',
                album: 'Audius Stream',
                duration: Math.round(item.duration || 180),
                thumbnail: cover,
                source: 'audius',
                audioUrl: `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream?app_name=pulse_music`,
                views: plays,
                viewsFormatted,
              });
            }
          }
        }
      } catch (e) {
        console.warn('Audius search error:', e);
      }
    }

    // Filter out any track without a valid thumbnail or title
    const validTracks = tracks.filter(
      (t) =>
        Boolean(t.thumbnail && t.thumbnail.trim().startsWith('http')) &&
        Boolean(t.title && t.title.trim()) &&
        (t.duration === undefined || t.duration > 0)
    );

    // Sort combined results by views descending
    validTracks.sort((a, b) => (b.views || 0) - (a.views || 0));

    return validTracks;
  }

  /**
   * Live YouTube Search via high-speed parallel race across verified Invidious & Piped CORS endpoints
   */
  private async searchYouTubeLive(query: string, page: number = 1): Promise<Track[]> {
    const invidiousParser = async (res: Response): Promise<Track[]> => {
      if (!res.ok) throw new Error(`Invidious HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) throw new Error('No items');
      return data
        .filter(
          (item: any) =>
            item.videoId &&
            typeof item.videoId === 'string' &&
            item.videoId.length === 11 &&
            item.title &&
            !item.liveNow &&
            !item.isUpcoming &&
            (item.lengthSeconds === undefined || item.lengthSeconds > 0) &&
            Array.isArray(item.videoThumbnails) &&
            item.videoThumbnails.length > 0
        )
        .map((item: any) => {
          const vidId = item.videoId;
          const dur = item.lengthSeconds || 210;
          const views = item.viewCount || 0;
          let viewsFormatted = '';
          if (views >= 1_000_000_000) {
            viewsFormatted = (views / 1_000_000_000).toFixed(1) + 'B reprod.';
          } else if (views >= 1_000_000) {
            viewsFormatted = (views / 1_000_000).toFixed(1) + 'M reprod.';
          } else if (views >= 1_000) {
            viewsFormatted = Math.round(views / 1_000) + 'K reprod.';
          }

          const thumb = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;

          return {
            id: vidId,
            title: item.title,
            artist: item.author || 'YouTube Music',
            album: 'YouTube',
            duration: dur,
            thumbnail: thumb,
            source: 'youtube' as const,
            youtubeId: vidId,
            views,
            viewsFormatted,
          };
        });
    };

    const pipedParser = async (res: Response): Promise<Track[]> => {
      if (!res.ok) throw new Error(`Piped HTTP ${res.status}`);
      const data = await res.json();
      const items = data.items || [];
      const streams = items.filter(
        (i: any) =>
          i.type === 'stream' &&
          i.url &&
          i.title &&
          i.thumbnail &&
          (i.duration === undefined || i.duration > 0)
      );
      if (streams.length === 0) throw new Error('No streams');
      return streams.map((i: any) => {
        const vidId = i.url.replace('/watch?v=', '').split('&')[0];
        const views = i.views || 0;
        let viewsFormatted = '';
        if (views >= 1_000_000_000) {
          viewsFormatted = (views / 1_000_000_000).toFixed(1) + 'B reprod.';
        } else if (views >= 1_000_000) {
          viewsFormatted = (views / 1_000_000).toFixed(1) + 'M reprod.';
        } else if (views >= 1_000) {
          viewsFormatted = Math.round(views / 1_000) + 'K reprod.';
        }

        return {
          id: vidId,
          title: i.title,
          artist: i.uploaderName || 'YouTube Music',
          album: 'YouTube',
          duration: i.duration || 210,
          thumbnail: `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
          source: 'youtube' as const,
          youtubeId: vidId,
          views,
          viewsFormatted,
        };
      });
    };

    const endpoints = [
      {
        url: `https://pipedapi.ducks.party/search?q=${encodeURIComponent(query)}&filter=all`,
        parser: pipedParser,
      },
      {
        url: `https://api.piped.private.coffee/search?q=${encodeURIComponent(query)}&filter=all`,
        parser: pipedParser,
      },
      {
        url: `https://yt.chocolatemoo53.com/api/v1/search?q=${encodeURIComponent(query)}&type=video&page=${page}`,
        parser: invidiousParser,
      },
    ];

    try {
      const results = await Promise.any(
        endpoints.map(async (ep) => {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), 7500);
          const res = await fetch(ep.url, {
            signal: controller.signal,
          });
          clearTimeout(tid);
          return ep.parser(res);
        })
      );
      if (Array.isArray(results) && results.length > 0) {
        return results;
      }
    } catch (e) {
      console.warn('Parallel search race error:', e);
    }

    return [];
  }

  // Direct CORS-enabled companion nodes (bypass yt.chocolatemoo53.com 302 which lacks Access-Control-Allow-Origin)
  private readonly COMPANION_NODES = [
    'https://yt-comp1.chocolatemoo53.com',
    'https://yt-comp2.chocolatemoo53.com',
    'https://yt-comp3.chocolatemoo53.com',
    'https://yt-comp4.chocolatemoo53.com',
    'https://yt-comp5.chocolatemoo53.com',
  ];

  /**
   * Direct CORS-enabled companion stream URL for a YouTube ID (itag 140 = M4A/AAC, itag 251 = WebM/Opus).
   */
  getDirectStreamUrl(youtubeId: string, itag: 140 | 251 = 140, nodeOrigin?: string): string {
    const base = nodeOrigin || this.COMPANION_NODES[0];
    return `${base}/companion/latest_version?id=${youtubeId}&itag=${itag}&local=true`;
  }

  /**
   * Resolves direct, ad-free verified videoplayback stream URL for a YouTube ID.
   * Follows the companion dispatcher 302 redirects to obtain the final direct videoplayback URL
   * (crucial on iOS Safari so <audio> doesn't fail on double cross-subdomain redirects and fall
   * back to YouTube IFrame with ads). Cached for 20 minutes and preloaded in the inactive deck.
   */
  async resolveDirectAudioStream(
    youtubeId: string,
    excludeOrigin?: string,
    title?: string,
    artist?: string,
    expectedDuration?: number
  ): Promise<string | null> {
    if (!youtubeId) return null;

    // 1. Return immediately if a valid verified stream URL is already cached in memory
    const cached = this.streamCache.get(youtubeId);
    if (cached && cached.expiresAt > Date.now()) {
      if (!excludeOrigin || !cached.url.includes(excludeOrigin)) {
        return cached.url;
      }
    }

    // 2. If this track is already being resolved (e.g. via preloadNextTrack), reuse the in-flight Promise
    if (!excludeOrigin && this.pendingResolutions.has(youtubeId)) {
      return this.pendingResolutions.get(youtubeId)!;
    }

    const resolutionPromise = this.performStreamResolution(
      youtubeId,
      excludeOrigin,
      title,
      artist,
      expectedDuration
    );
    if (!excludeOrigin) {
      this.pendingResolutions.set(youtubeId, resolutionPromise);
    }

    try {
      const resolvedUrl = await resolutionPromise;
      // Only cache verified videoplayback URLs belonging to the exact YouTube video (never unverified fallback URLs)
      if (resolvedUrl && resolvedUrl.includes('/videoplayback')) {
        this.streamCache.set(youtubeId, {
          url: resolvedUrl,
          expiresAt: Date.now() + 20 * 60 * 1000,
        });
      }
      return resolvedUrl;
    } finally {
      if (!excludeOrigin) {
        this.pendingResolutions.delete(youtubeId);
      }
    }
  }

  private async performStreamResolution(
    youtubeId: string,
    excludeOrigin?: string,
    title?: string,
    artist?: string,
    expectedDuration?: number
  ): Promise<string | null> {
    // 1. Resolve verified direct videoplayback URL via staggered 5-node companion race (exact youtubeId, 100% ad-free)
    try {
      const companionUrl = await this.performCompanionStreamRace(youtubeId, excludeOrigin);
      if (companionUrl) return companionUrl;
    } catch {
      // Ignored
    }

    // 2. If the original YouTube Music Art Track / Topic ID fails (e.g. HTTP 500 on OLAK5uy_ albums),
    //    automatically find an equivalent official audio/video upload of the exact same song & artist
    //    that resolves cleanly to a verified ad-free direct stream (works with screen off!).
    if (title && title.trim().length > 1) {
      try {
        const altUrl = await this.resolveAlternateYouTubeStream(
          youtubeId,
          title,
          artist || '',
          excludeOrigin,
          expectedDuration
        );
        if (altUrl) return altUrl;
      } catch {
        // Ignored
      }
    }

    // 3. Final direct companion URL for the EXACT youtubeId (never substitute an unrelated track)
    const fallbackNode =
      this.COMPANION_NODES.find((n) => !excludeOrigin || !n.includes(excludeOrigin)) ||
      this.COMPANION_NODES[0];
    return this.getDirectStreamUrl(youtubeId, 140, fallbackNode);
  }

  /**
   * Finds an alternate playable YouTube upload (official audio / official video / lyric video)
   * for the EXACT same song & artist when a YouTube Music Art Track ID returns 500 on companion nodes.
   * Uses strict whole-word and exact-phrase title matching so similar songs by the same artist
   * (e.g. "Follow Me Down" vs "Take Me Down" by The Pretty Reckless) are NEVER confused.
   */
  private async resolveAlternateYouTubeStream(
    originalId: string,
    rawTitle: string,
    rawArtist: string,
    excludeOrigin?: string,
    expectedDuration?: number
  ): Promise<string | null> {
    const cleanText = (s: string) =>
      (s || '')
        .replace(/\s*-\s*Topic$/i, '')
        .replace(/\s*VEVO$/i, '')
        .replace(/\s*Official$/i, '')
        .replace(/[–—−]/g, '-')
        .replace(
          /\([^(]*\b(?:remaster|remastered|\d{4}|mix|version|edit|deluxe|edition|anniversary|explicit|clean|audio|video|music|lyric|lyrics|hd|hq|4k|visualizer|soundtrack|from|ost|mono|stereo|feat|ft|featuring|bonus|single|album|official)\b[^)]*\)/gi,
          ''
        )
        .replace(
          /\[[^[]*\b(?:remaster|remastered|\d{4}|mix|version|edit|deluxe|edition|anniversary|explicit|clean|audio|video|music|lyric|lyrics|hd|hq|4k|visualizer|soundtrack|from|ost|mono|stereo|feat|ft|featuring|bonus|single|album|official)\b[^\]]*\]/gi,
          ''
        )
        .replace(
          /\s*-\s*(?:official\s*(?:music\s*)?(?:audio|video)|lyric\s*video|lyrics|audio|remaster(?:ed)?.*|\d{4}\s*remaster.*|explicit|clean|single\s*version|album\s*version|radio\s*edit|deluxe.*|bonus.*|feat\.?.*|ft\.?.*)$/gi,
          ''
        )
        .replace(/\s+/g, ' ')
        .trim();

    const norm = (s: string) =>
      (s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/&/g, ' and ')
        .replace(/['’"`´“”]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const cleanArtist = cleanText(rawArtist);
    const origNormArtist = norm(cleanArtist);

    const extractCoreTitle = (titleStr: string, stripTrailingParens: boolean): string => {
      let t = cleanText(titleStr);
      if (stripTrailingParens) {
        t = t.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s*\[[^\]]*\]\s*/g, ' ');
      }
      let n = norm(t);
      if (origNormArtist && n.startsWith(origNormArtist + ' ')) {
        n = n.slice(origNormArtist.length).trim();
      }
      return n;
    };

    const rawHasParens = /[([]/.test(cleanText(rawTitle));
    const origCoreTitle = extractCoreTitle(rawTitle, false);
    if (!origCoreTitle) return null;

    const TITLE_STOPWORDS = new Set([
      'the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'for', 'and', 'or', 'by',
      'el', 'la', 'los', 'las', 'de', 'del', 'y', 'o', 'en', 'un', 'una',
    ]);
    const METADATA_WORDS = new Set([
      'official', 'audio', 'video', 'music', 'lyric', 'lyrics', 'hd', 'hq', '4k',
      'remaster', 'remastered', 'explicit', 'clean', 'album', 'version', 'single',
      'edit', 'radio', 'original', 'visualizer', 'topic', 'vevo', 'track', 'song',
      'full', 'high', 'quality', 'stereo', 'mono', 'feat', 'ft', 'featuring',
      'with', 'bonus', 'deluxe', 'edition', 'mv', 'w',
    ]);

    const origWords = origCoreTitle.split(' ').filter(Boolean);
    const origSignificantWords = origWords.filter((w) => !TITLE_STOPWORDS.has(w));
    const origWordSet = new Set(origWords);

    const artistWords = origNormArtist
      .split(' ')
      .filter((w) => !TITLE_STOPWORDS.has(w) && w.length >= 2);
    const artistWordSet = new Set(origNormArtist.split(' ').filter(Boolean));

    const origPhraseRegex = new RegExp(`\\b${escapeRegex(origCoreTitle)}\\b`);

    const unwantedTerms = [
      'karaoke',
      'instrumental',
      'cover',
      'nightcore',
      'slowed',
      'reverb',
      '8d audio',
      'remix',
      'reaction',
      'tutorial',
      'guitar lesson',
      'drum cover',
      'bass cover',
      'piano cover',
      'full album',
      'live at',
      'live in',
      'concert',
      'acoustic',
      'sped up',
      'mashup',
      'medley',
    ];

    const seenIds = new Set<string>([originalId]);

    const scoreAndFilterCandidates = (candidates: Track[]): Array<{ id: string; score: number }> => {
      const scored: Array<{ id: string; score: number }> = [];

      for (const c of candidates) {
        const vid = c.youtubeId || c.id;
        if (!vid || vid.length !== 11 || seenIds.has(vid)) continue;
        seenIds.add(vid);

        // Skip excessively long videos (e.g. full album uploads > 12 min) or tiny clips
        if (c.duration && c.duration > 720) continue;
        if (expectedDuration && expectedDuration > 60 && c.duration) {
          if (c.duration < 45 || c.duration < expectedDuration * 0.45) continue;
          if (c.duration > Math.max(720, expectedDuration * 2.2)) continue;
        }

        const candTitleNorm = norm(c.title || '');
        const candArtistNorm = norm(c.artist || '');
        const candCombinedNorm = `${candArtistNorm} ${candTitleNorm}`;

        // Reject unwanted variants unless the original title explicitly contains that term
        let rejected = false;
        for (const bad of unwantedTerms) {
          const badRegex = new RegExp(`\\b${escapeRegex(bad)}\\b`);
          if (badRegex.test(candTitleNorm) && !badRegex.test(origCoreTitle)) {
            rejected = true;
            break;
          }
        }
        if (rejected) continue;

        const candCoreTitle = extractCoreTitle(c.title || '', !rawHasParens);
        const candFullWordSet = new Set(candTitleNorm.split(' ').filter(Boolean));
        const candCoreWords = candCoreTitle.split(' ').filter(Boolean);
        const candCombinedWordSet = new Set(candCombinedNorm.split(' ').filter(Boolean));

        // 1. Strict whole-word title match (never substring .includes!)
        const matchedAllWords = origWords.filter((w) => candFullWordSet.has(w)).length;
        const matchedSigWords = origSignificantWords.filter((w) => candFullWordSet.has(w)).length;

        if (origWords.length <= 4) {
          // For 1-4 word titles (e.g. "Follow Me Down"), EVERY word must match as a whole word.
          // This guarantees "Take Me Down" can NEVER match "Follow Me Down".
          if (matchedAllWords < origWords.length) {
            continue;
          }
        } else {
          // For 5+ word titles, require at least 90% of significant words and 85% of all words
          const minSig = Math.ceil(origSignificantWords.length * 0.9);
          const minAll = Math.ceil(origWords.length * 0.85);
          if (matchedSigWords < minSig || matchedAllWords < minAll) {
            continue;
          }
        }

        // 2. Exact contiguous phrase check
        const isExactCoreMatch = candCoreTitle === origCoreTitle;
        const hasExactPhrase =
          isExactCoreMatch ||
          origPhraseRegex.test(candCoreTitle) ||
          origPhraseRegex.test(candTitleNorm);

        // For 2-3 word titles, words must appear as a contiguous phrase in the same order
        if (origWords.length >= 2 && origWords.length <= 3 && !hasExactPhrase) {
          continue;
        }

        // 3. Guard against extra song-title words (e.g. requesting "Follow Me" must not pick "Follow Me Down")
        const extraContentWords = candCoreWords.filter(
          (w) =>
            !origWordSet.has(w) &&
            !artistWordSet.has(w) &&
            !METADATA_WORDS.has(w) &&
            !TITLE_STOPWORDS.has(w) &&
            !/^\d{4}$/.test(w) &&
            !/^\d{1,2}$/.test(w)
        );
        if (!isExactCoreMatch && origWords.length <= 3 && extraContentWords.length > 0) {
          continue;
        }
        if (!isExactCoreMatch && extraContentWords.length >= 3) {
          continue;
        }

        // 4. Strict whole-word artist match when artist is known
        let matchedArtistWords = 0;
        if (artistWords.length > 0) {
          matchedArtistWords = artistWords.filter((w) => candCombinedWordSet.has(w)).length;
          const minArtist = artistWords.length <= 2 ? artistWords.length : Math.ceil(artistWords.length * 0.75);
          if (matchedArtistWords < minArtist) {
            continue;
          }
        }

        let score = matchedAllWords * 15 + matchedArtistWords * 20;
        if (isExactCoreMatch) score += 120;
        else if (hasExactPhrase) score += 80;
        score -= extraContentWords.length * 30;

        if (candArtistNorm && origNormArtist && candArtistNorm.includes(origNormArtist)) {
          score += 35;
        }
        if (candTitleNorm.includes('official audio')) score += 40;
        else if (candTitleNorm.includes('audio')) score += 25;
        else if (candTitleNorm.includes('official music video') || candTitleNorm.includes('official video')) {
          score += 20;
        } else if (candTitleNorm.includes('lyric')) {
          score += 15;
        }

        if (expectedDuration && expectedDuration > 30 && c.duration) {
          const diff = Math.abs(c.duration - expectedDuration);
          if (diff <= 15) score += 25;
          else if (diff <= 35) score += 12;
          else if (diff > 90) score -= 20;
        }

        scored.push({ id: vid, score });
      }

      scored.sort((a, b) => b.score - a.score);
      return scored;
    };

    const tryResolveCandidates = async (scored: Array<{ id: string; score: number }>): Promise<string | null> => {
      for (const cand of scored.slice(0, 4)) {
        try {
          const verifiedUrl = await this.performCompanionStreamRace(cand.id, excludeOrigin);
          if (verifiedUrl && verifiedUrl.includes('/videoplayback')) {
            return verifiedUrl;
          }
        } catch {
          // Try next candidate
        }
      }
      return null;
    };

    // Pass 1: search specifically for official audio of this exact song & artist
    const query1 = cleanArtist
      ? `${cleanArtist} ${origCoreTitle} official audio`
      : `${origCoreTitle} official audio`;
    const candidates1 = await this.searchYouTubeLive(query1, 1);
    if (candidates1.length > 0) {
      const scored1 = scoreAndFilterCandidates(candidates1);
      const url1 = await tryResolveCandidates(scored1);
      if (url1) return url1;
    }

    // Pass 2: broader search (official music video / lyric video / clean upload) with the same strict filter
    const query2 = cleanArtist ? `${cleanArtist} ${origCoreTitle}` : origCoreTitle;
    const candidates2 = await this.searchYouTubeLive(query2, 1);
    if (candidates2.length > 0) {
      const scored2 = scoreAndFilterCandidates(candidates2);
      const url2 = await tryResolveCandidates(scored2);
      if (url2) return url2;
    }

    return null;
  }

  private async performCompanionStreamRace(
    youtubeId: string,
    excludeOrigin?: string
  ): Promise<string | null> {
    // Only race itag=251 (WebM/Opus) on browsers that actually support it; on iOS Safari use itag=140 only
    const supportsOpus =
      typeof document !== 'undefined' &&
      !!document.createElement('audio').canPlayType('audio/webm; codecs="opus"');

    // Deterministic starting offset for even load-balancing across all 5 companion nodes
    const offset =
      Math.abs(
        youtubeId.split('').reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
      ) % this.COMPANION_NODES.length;

    const orderedNodes: string[] = [];
    for (let i = 0; i < this.COMPANION_NODES.length; i++) {
      const node = this.COMPANION_NODES[(offset + i) % this.COMPANION_NODES.length];
      if (excludeOrigin && node.includes(excludeOrigin)) continue;
      orderedNodes.push(node);
    }

    if (orderedNodes.length === 0) return null;

    const wave1Endpoints = orderedNodes
      .slice(0, 2)
      .map((node) => this.getDirectStreamUrl(youtubeId, 140, node));

    const wave2Endpoints: string[] = orderedNodes
      .slice(2)
      .map((node) => this.getDirectStreamUrl(youtubeId, 140, node));
    if (supportsOpus && orderedNodes.length > 0) {
      wave2Endpoints.push(this.getDirectStreamUrl(youtubeId, 251, orderedNodes[0]));
    }

    const controllers: AbortController[] = [];
    let settled = false;

    const abortAll = () => {
      for (const c of controllers) {
        try {
          c.abort();
        } catch {}
      }
    };

    const probeEndpoint = async (endpoint: string, delayMs: number): Promise<string> => {
      if (delayMs > 0) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            if (settled) reject(new Error('Already resolved'));
            else resolve();
          }, delayMs);
          if (settled) {
            clearTimeout(timer);
            reject(new Error('Already resolved'));
          }
        });
      }

      if (settled) throw new Error('Already resolved');

      const controller = new AbortController();
      controllers.push(controller);
      const timeoutId = setTimeout(() => controller.abort(), 9000);

      try {
        // Simple GET (zero custom headers -> zero CORS OPTIONS preflight) follows 302 to verified videoplayback URL
        const res = await fetch(endpoint, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (
          res.ok &&
          res.url &&
          (contentType.includes('audio') ||
            contentType.includes('mp4') ||
            contentType.includes('webm') ||
            contentType.includes('octet-stream'))
        ) {
          const verifiedUrl = res.url;
          if (res.body) {
            res.body.cancel().catch(() => {});
          }
          controller.abort();
          return verifiedUrl;
        }
        throw new Error(`Invalid stream response (${res.status}) from ${endpoint}`);
      } catch (err) {
        clearTimeout(timeoutId);
        throw err;
      }
    };

    try {
      // Staggered race: 2 nodes immediately; remaining 3 nodes + Opus kick in at 1800ms if wave 1 hasn't won yet
      const allProbes = [
        ...wave1Endpoints.map((ep) => probeEndpoint(ep, 0)),
        ...wave2Endpoints.map((ep) => probeEndpoint(ep, 1800)),
      ];

      const winningUrl = await Promise.any(allProbes);
      settled = true;
      abortAll();
      return winningUrl;
    } catch {
      settled = true;
      abortAll();
      return null;
    }
  }

  /**
   * Fetch SponsorBlock segments
   */
  async getSponsorSegments(videoId: string): Promise<SponsorSegment[]> {
    if (!videoId || videoId.startsWith('audius_')) {
      return [];
    }

    try {
      const categories = encodeURIComponent('["sponsor","intro","outro","music_offtopic"]');
      const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${videoId}&categories=${categories}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return [];
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map((seg: any) => ({
          start: seg.segment[0],
          end: seg.segment[1],
          category: seg.category,
        }));
      }
    } catch {
      // Ignore SponsorBlock error
    }
    return [];
  }
}

export const streamResolver = new StreamResolver();
