import type { Track, YouTubeRelease } from '../types/music';
import { streamResolver } from './streamResolver';

class YouTubeReleaseService {
  private releaseCache = new Map<string, YouTubeRelease>();
  private searchCache = new Map<string, YouTubeRelease[]>();
  private nextPageState = new Map<
    string,
    {
      albumsNext?: string;
      albumsBase?: string;
      playlistsNext?: string;
      playlistsBase?: string;
      playlistsQuery?: string;
    }
  >();

  private normalizeDedupKey(item: YouTubeRelease): string {
    const normTitle = (item.title || '')
      .toLowerCase()
      .replace(/[^\w\s]/gi, '')
      .trim();
    const normArtist = (item.artist || '')
      .toLowerCase()
      .replace(/[^\w\s]/gi, '')
      .trim();
    return normTitle ? `${normTitle}::${normArtist}` : '';
  }

  private mergeUniqueReleases(
    existing: YouTubeRelease[],
    incoming: YouTubeRelease[]
  ): YouTubeRelease[] {
    const merged: YouTubeRelease[] = [...existing];
    const seenIds = new Set<string>(existing.map((r) => r.id));
    const seenKeys = new Set<string>(
      existing.map((r) => this.normalizeDedupKey(r)).filter(Boolean)
    );

    for (const item of incoming) {
      if (!item.id || seenIds.has(item.id)) continue;
      const dedupKey = this.normalizeDedupKey(item);
      if (dedupKey && seenKeys.has(dedupKey)) continue;

      seenIds.add(item.id);
      if (dedupKey) seenKeys.add(dedupKey);
      merged.push(item);
    }

    return merged;
  }

  /**
   * Search for official YouTube Music Releases / Albums / Discography
   */
  async searchReleases(query: string): Promise<YouTubeRelease[]> {
    const term = query.trim();
    if (!term) return [];

    const cacheKey = term.toLowerCase();
    if (this.searchCache.has(cacheKey)) {
      return this.searchCache.get(cacheKey)!;
    }

    // 1. Try local dev middleware if running on Vite dev server (fetches official channel /releases tab)
    try {
      const devRes = await fetch(`/api/yt/releases?q=${encodeURIComponent(term)}`, {
        signal: AbortSignal.timeout(5500),
      });
      if (devRes.ok) {
        const devData = await devRes.json();
        if (Array.isArray(devData) && devData.length > 0) {
          this.searchCache.set(cacheKey, devData);
          devData.forEach((r) => this.releaseCache.set(r.id, r));
          return devData;
        }
      }
    } catch {
      // Ignored in static/production
    }

    // 2. High-speed parallel extraction across Official Music Albums + Channel Releases + Album/OST Playlists
    try {
      const [albumsRes, fromChannel, playlistsRes] = await Promise.all([
        this.fetchPipedMusicAlbums(term).catch(() => ({
          items: [] as YouTubeRelease[],
          nextpage: undefined,
          base: undefined,
        })),
        this.fetchChannelReleasesInvidious(term).catch(() => [] as YouTubeRelease[]),
        this.fetchPipedAlbumPlaylists(term).catch(() => ({
          items: [] as YouTubeRelease[],
          nextpage: undefined,
          base: undefined,
          query: term,
        })),
      ]);

      this.nextPageState.set(cacheKey, {
        albumsNext: albumsRes.nextpage,
        albumsBase: albumsRes.base,
        playlistsNext: playlistsRes.nextpage,
        playlistsBase: playlistsRes.base,
        playlistsQuery: playlistsRes.query,
      });

      // Interleave top official music albums with channel discography & album/OST playlists
      // so both official releases AND classic OST/album editions appear right away
      const officialAlbums = albumsRes.items;
      const playlistAlbums = playlistsRes.items;
      const combined: YouTubeRelease[] = [
        ...fromChannel,
        ...officialAlbums.slice(0, 6),
        ...playlistAlbums.slice(0, 6),
        ...officialAlbums.slice(6),
        ...playlistAlbums.slice(6),
      ];

      const merged = this.mergeUniqueReleases([], combined);

      if (merged.length > 0) {
        this.searchCache.set(cacheKey, merged);
        merged.forEach((r) => this.releaseCache.set(r.id, r));
        return merged;
      }
    } catch (e) {
      console.warn('YouTube release search error:', e);
    }

    return [];
  }

  hasMoreReleases(query: string): boolean {
    const state = this.nextPageState.get(query.trim().toLowerCase());
    return Boolean(state && (state.albumsNext || state.playlistsNext));
  }

  /**
   * Load the next page of official albums & album playlists for a previous search
   */
  async loadMoreReleases(query: string): Promise<YouTubeRelease[]> {
    const term = query.trim();
    if (!term) return [];
    const cacheKey = term.toLowerCase();
    const state = this.nextPageState.get(cacheKey);
    if (!state || (!state.albumsNext && !state.playlistsNext)) return [];

    const existing = this.searchCache.get(cacheKey) || [];
    const incoming: YouTubeRelease[] = [];

    const fetchNext = async (
      base: string,
      q: string,
      filter: 'music_albums' | 'playlists',
      nextpage: string
    ): Promise<{ items: YouTubeRelease[]; nextpage?: string }> => {
      const url = `${base}/nextpage/search?nextpage=${encodeURIComponent(
        nextpage
      )}&q=${encodeURIComponent(q)}&filter=${filter}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Piped nextpage HTTP ${res.status}`);
      const data = await res.json();
      const items = this.parsePipedItems(data.items || [], term, filter === 'playlists');
      return {
        items,
        nextpage: typeof data.nextpage === 'string' && data.nextpage ? data.nextpage : undefined,
      };
    };

    const [moreAlbums, morePlaylists] = await Promise.all([
      state.albumsNext && state.albumsBase
        ? fetchNext(state.albumsBase, term, 'music_albums', state.albumsNext).catch(() => ({
            items: [] as YouTubeRelease[],
            nextpage: undefined,
          }))
        : Promise.resolve({ items: [] as YouTubeRelease[], nextpage: undefined }),
      state.playlistsNext && state.playlistsBase
        ? fetchNext(
            state.playlistsBase,
            state.playlistsQuery || term,
            'playlists',
            state.playlistsNext
          ).catch(() => ({
            items: [] as YouTubeRelease[],
            nextpage: undefined,
          }))
        : Promise.resolve({ items: [] as YouTubeRelease[], nextpage: undefined }),
    ]);

    this.nextPageState.set(cacheKey, {
      ...state,
      albumsNext: moreAlbums.nextpage,
      playlistsNext: morePlaylists.nextpage,
    });

    incoming.push(...moreAlbums.items, ...morePlaylists.items);

    const updated = this.mergeUniqueReleases(existing, incoming);
    const newlyAdded = updated.slice(existing.length);
    this.searchCache.set(cacheKey, updated);
    newlyAdded.forEach((r) => this.releaseCache.set(r.id, r));
    return newlyAdded;
  }

  private parsePipedItems(
    items: any[],
    fallbackArtist: string,
    filterSmallPlaylists: boolean
  ): YouTubeRelease[] {
    const releases: YouTubeRelease[] = [];
    for (const it of items) {
      if (!it.url || !it.name) continue;
      const listId = it.url.includes('list=')
        ? it.url.split('list=')[1].split('&')[0]
        : '';
      if (!listId) continue;

      const count = typeof it.videos === 'number' && it.videos > 0 ? it.videos : undefined;
      if (filterSmallPlaylists && !listId.startsWith('OLAK5uy_') && count !== undefined && count < 3) {
        continue;
      }

      const cleanName = (it.name || '').replace(/^Album\s*[-–:]\s*/i, '').trim();
      const yearMatch = cleanName.match(/[\(\[]\s*(\d{4})\s*[\)\]]/);
      let thumb = it.thumbnail || '';
      if (thumb.includes('hqdefault.jpg')) {
        thumb = thumb.replace('hqdefault.jpg', 'maxresdefault.jpg');
      }

      releases.push({
        id: listId,
        title: cleanName,
        artist: it.uploaderName || fallbackArtist,
        year: yearMatch ? yearMatch[1] : undefined,
        thumbnail: thumb || `https://i.ytimg.com/vi/${listId}/hqdefault.jpg`,
        trackCount: count,
        type: 'album',
        url: it.url,
      });
    }
    return releases;
  }

  /**
   * Search for artist channel and extract the complete discography from its /releases tab
   */
  private async fetchChannelReleasesInvidious(term: string): Promise<YouTubeRelease[]> {
    const sUrl = `https://yt.chocolatemoo53.com/api/v1/search?q=${encodeURIComponent(term)}&type=channel`;
    const sRes = await fetch(sUrl, { signal: AbortSignal.timeout(4500) });
    if (!sRes.ok) throw new Error(`Channel search HTTP ${sRes.status}`);
    const channels = await sRes.json();
    if (!Array.isArray(channels) || channels.length === 0) return [];

    const qNorm = term.toLowerCase().trim();
    const best =
      channels.find((c: any) => {
        const a = (c.author || '').toLowerCase();
        return (c.authorVerified && a.includes(qNorm)) || a === qNorm;
      }) ||
      channels.find((c: any) => (c.author || '').toLowerCase().includes(qNorm)) ||
      channels[0];

    if (!best || !best.authorId) return [];

    const rUrl = `https://yt.chocolatemoo53.com/api/v1/channels/${best.authorId}/releases`;
    const rRes = await fetch(rUrl, { signal: AbortSignal.timeout(5000) });
    if (!rRes.ok) throw new Error(`Channel releases HTTP ${rRes.status}`);
    const rData = await rRes.json();
    const playlists = rData.playlists || [];

    return playlists
      .filter((p: any) => p.playlistId)
      .map((p: any) => {
        const title = (p.title || '').replace(/^Album\s*[-–:]\s*/i, '').trim();
        const yearMatch = title.match(/[\(\[]\s*(\d{4})\s*[\)\]]/);
        const count = typeof p.videoCount === 'number' ? p.videoCount : undefined;
        let thumb = p.playlistThumbnail || `https://i.ytimg.com/vi/${p.playlistId}/hqdefault.jpg`;
        if (thumb.includes('hqdefault.jpg')) {
          thumb = thumb.replace('hqdefault.jpg', 'maxresdefault.jpg');
        }

        return {
          id: p.playlistId,
          title,
          artist: p.author || best.author || term,
          year: yearMatch ? yearMatch[1] : undefined,
          thumbnail: thumb,
          trackCount: count,
          type: count === 1 ? 'single' : 'album',
          url: `https://www.youtube.com/playlist?list=${p.playlistId}`,
        };
      });
  }

  /**
   * Race Piped CORS instances with filter=music_albums
   */
  private async fetchPipedMusicAlbums(
    term: string
  ): Promise<{ items: YouTubeRelease[]; nextpage?: string; base?: string }> {
    const pipedBases = [
      'https://api.piped.private.coffee',
      'https://pipedapi.ducks.party',
    ];

    return await Promise.any(
      pipedBases.map(async (base) => {
        const url = `${base}/search?q=${encodeURIComponent(term)}&filter=music_albums`;
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 8500);
        try {
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(tid);
          if (!res.ok) throw new Error(`Piped HTTP ${res.status}`);
          const data = await res.json();
          const albums = this.parsePipedItems(data.items || [], term, false);
          if (albums.length === 0) throw new Error('No albums parsed');
          return {
            items: albums,
            nextpage:
              typeof data.nextpage === 'string' && data.nextpage ? data.nextpage : undefined,
            base,
          };
        } catch (e) {
          clearTimeout(tid);
          throw e;
        }
      })
    );
  }

  /**
   * Complementary Piped playlist search for soundtracks (OST), full albums & editions
   * that YouTube Music's strict `music_albums` filter sometimes misses or returns empty on some nodes.
   */
  private async fetchPipedAlbumPlaylists(
    term: string
  ): Promise<{ items: YouTubeRelease[]; nextpage?: string; base?: string; query: string }> {
    const query = /\b(album|álbum|ost|soundtrack|bso|discograf)/i.test(term)
      ? term
      : `${term} album`;
    const pipedBases = [
      'https://api.piped.private.coffee',
      'https://pipedapi.ducks.party',
    ];

    return await Promise.any(
      pipedBases.map(async (base) => {
        const url = `${base}/search?q=${encodeURIComponent(query)}&filter=playlists`;
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 7500);
        try {
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(tid);
          if (!res.ok) throw new Error(`Piped playlists HTTP ${res.status}`);
          const data = await res.json();
          const releases = this.parsePipedItems(data.items || [], term, true);
          if (releases.length === 0) throw new Error('No album playlists parsed');
          return {
            items: releases,
            nextpage:
              typeof data.nextpage === 'string' && data.nextpage ? data.nextpage : undefined,
            base,
            query,
          };
        } catch (e) {
          clearTimeout(tid);
          throw e;
        }
      })
    );
  }

  /**
   * Fetch full tracklist and details for an official YouTube Release / Album
   */
  async getReleaseDetails(
    releaseId: string,
    fallbackMeta?: Partial<YouTubeRelease>
  ): Promise<YouTubeRelease | null> {
    const cached = this.releaseCache.get(releaseId);
    if (cached && cached.tracks && cached.tracks.length > 0) {
      return cached;
    }

    // 1. Try local dev middleware if running on Vite dev server
    try {
      const devRes = await fetch(
        `/api/yt/release-tracks?id=${encodeURIComponent(releaseId)}`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (devRes.ok) {
        const devData: YouTubeRelease = await devRes.json();
        if (devData && devData.tracks && devData.tracks.length > 0) {
          this.releaseCache.set(releaseId, devData);
          return devData;
        }
      }
    } catch {
      // Ignored
    }

    // 2. High-speed parallel race across verified Invidious playlist endpoints
    const invidiousInstances = [
      'https://yt.chocolatemoo53.com',
      'https://inv.nadeko.net',
      'https://invidious.nerdvpn.de',
      'https://inv.tux.pizza',
      'https://invidious.f5.si',
    ];

    const parseInvidiousPlaylist = async (
      res: Response
    ): Promise<YouTubeRelease> => {
      if (!res.ok) throw new Error(`Invidious HTTP ${res.status}`);
      const data = await res.json();
      const vids = data.videos || [];
      if (!Array.isArray(vids) || vids.length === 0) {
        throw new Error('No tracks found in playlist');
      }

      const albumTitle =
        (data.title || fallbackMeta?.title || '')
          .replace(/^Album\s*[-–:]\s*/i, '')
          .trim() || 'Álbum Oficial';

      const albumArtist =
        data.author || fallbackMeta?.artist || 'Artista Oficial';

      const tracks: Track[] = vids
        .filter((v: any) => v.videoId && v.title)
        .map((v: any) => {
          const vidId = v.videoId;
          const dur = v.lengthSeconds || 210;
          return {
            id: vidId,
            title: v.title,
            artist: v.author || albumArtist,
            album: albumTitle,
            duration: dur,
            thumbnail:
              v.videoThumbnails?.[0]?.url ||
              fallbackMeta?.thumbnail ||
              `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
            source: 'youtube' as const,
            youtubeId: vidId,
          };
        });

      return {
        id: releaseId,
        title: albumTitle,
        artist: albumArtist,
        year: fallbackMeta?.year,
        thumbnail:
          fallbackMeta?.thumbnail ||
          data.playlistThumbnail ||
          `https://i.ytimg.com/vi/${tracks[0]?.id}/hqdefault.jpg`,
        trackCount: tracks.length,
        type: 'album',
        tracks,
      };
    };

    try {
      const details = await Promise.any(
        invidiousInstances.map(async (base) => {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), 6000);
          try {
            const res = await fetch(`${base}/api/v1/playlists/${releaseId}`, {
              signal: controller.signal,
            });
            clearTimeout(tid);
            return await parseInvidiousPlaylist(res);
          } catch (e) {
            clearTimeout(tid);
            throw e;
          }
        })
      );

      if (details) {
        this.releaseCache.set(releaseId, details);
        return details;
      }
    } catch (e) {
      console.warn('Invidious album tracks race error:', e);
    }

    // 3. Race Piped playlist instances as fallback
    const pipedInstances = [
      'https://api.piped.private.coffee',
      'https://pipedapi.ducks.party',
    ];

    const parsePipedPlaylist = async (res: Response): Promise<YouTubeRelease> => {
      if (!res.ok) throw new Error(`Piped HTTP ${res.status}`);
      const data = await res.json();
      const streams = data.relatedStreams || [];
      if (!Array.isArray(streams) || streams.length === 0) {
        throw new Error('No tracks found in Piped playlist');
      }

      const albumTitle =
        (data.name || fallbackMeta?.title || '')
          .replace(/^Album\s*[-–:]\s*/i, '')
          .trim() || 'Álbum Oficial';

      const albumArtist =
        data.uploader || fallbackMeta?.artist || 'Artista Oficial';

      const tracks: Track[] = streams
        .filter((s: any) => s.url && s.title)
        .map((s: any) => {
          const vidId = s.url.includes('v=') ? s.url.split('v=')[1].split('&')[0] : s.url.replace('/watch?v=', '');
          const dur = typeof s.duration === 'number' ? s.duration : 210;
          return {
            id: vidId,
            title: s.title,
            artist: s.uploaderName || albumArtist,
            album: albumTitle,
            duration: dur,
            thumbnail: s.thumbnail || fallbackMeta?.thumbnail || `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`,
            source: 'youtube' as const,
            youtubeId: vidId,
          };
        });

      return {
        id: releaseId,
        title: albumTitle,
        artist: albumArtist,
        year: fallbackMeta?.year,
        thumbnail: fallbackMeta?.thumbnail || data.bannerUrl || tracks[0]?.thumbnail || '',
        trackCount: tracks.length,
        type: 'album',
        tracks,
      };
    };

    try {
      const pipedDetails = await Promise.any(
        pipedInstances.map(async (base) => {
          const controller = new AbortController();
          const tid = setTimeout(() => controller.abort(), 6000);
          try {
            const res = await fetch(`${base}/playlists/${releaseId}`, {
              signal: controller.signal,
            });
            clearTimeout(tid);
            return await parsePipedPlaylist(res);
          } catch (e) {
            clearTimeout(tid);
            throw e;
          }
        })
      );

      if (pipedDetails) {
        this.releaseCache.set(releaseId, pipedDetails);
        return pipedDetails;
      }
    } catch (e) {
      console.warn('Piped playlist fallback error:', e);
    }

    // 4. Ultimate fallback: Search tracks using query artist + album title
    try {
      const searchTerms = `${fallbackMeta?.artist || ''} ${fallbackMeta?.title || releaseId}`.trim();
      if (searchTerms) {
        const found = await streamResolver.search(searchTerms, 'youtube', 1);
        if (found && found.length > 0) {
          const albumTitle = fallbackMeta?.title || 'Álbum Oficial';
          const albumArtist = fallbackMeta?.artist || 'Artista Oficial';
          const tracks: Track[] = found.slice(0, 16).map((t) => ({
            ...t,
            album: albumTitle,
            artist: t.artist || albumArtist,
          }));
          const fallbackRelease: YouTubeRelease = {
            id: releaseId,
            title: albumTitle,
            artist: albumArtist,
            year: fallbackMeta?.year,
            thumbnail: fallbackMeta?.thumbnail || tracks[0]?.thumbnail || '',
            trackCount: tracks.length,
            type: 'album',
            tracks,
          };
          this.releaseCache.set(releaseId, fallbackRelease);
          return fallbackRelease;
        }
      }
    } catch (e) {
      console.warn('Search fallback error for album tracks:', e);
    }

    return null;
  }
}

export const youtubeReleaseService = new YouTubeReleaseService();
