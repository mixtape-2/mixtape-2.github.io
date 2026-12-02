import type { RadioStation, Track } from '../types/music';

const API_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
];

export interface RadioCountryOption {
  code: string;
  label: string;
}

export interface RadioGenreOption {
  tag: string;
  label: string;
}

export const RADIO_COUNTRIES: RadioCountryOption[] = [
  { code: '', label: 'Todos los países' },
  { code: 'ES', label: 'España' },
  { code: 'GB', label: 'Reino Unido' },
  { code: 'US', label: 'Estados Unidos' },
  { code: 'AR', label: 'Argentina' },
  { code: 'MX', label: 'México' },
  { code: 'CO', label: 'Colombia' },
  { code: 'CL', label: 'Chile' },
  { code: 'FR', label: 'Francia' },
  { code: 'IT', label: 'Italia' },
  { code: 'DE', label: 'Alemania' },
  { code: 'PT', label: 'Portugal' },
  { code: 'BR', label: 'Brasil' },
  { code: 'IE', label: 'Irlanda' },
  { code: 'JP', label: 'Japón' },
];

export const RADIO_GENRES: RadioGenreOption[] = [
  { tag: '', label: 'Todos los tipos' },
  { tag: 'rock', label: 'Rock' },
  { tag: 'classic rock', label: 'Rock Clásico' },
  { tag: 'news', label: 'Noticias' },
  { tag: 'talk', label: 'Tertulia / Talk' },
  { tag: 'sports', label: 'Deportes' },
  { tag: 'pop', label: 'Pop' },
  { tag: 'indie', label: 'Indie' },
  { tag: 'metal', label: 'Heavy / Metal' },
  { tag: 'jazz', label: 'Jazz' },
  { tag: 'blues', label: 'Blues' },
  { tag: 'classical', label: 'Clásica' },
  { tag: '80s', label: 'Años 80' },
  { tag: '90s', label: 'Años 90' },
  { tag: 'electronic', label: 'Electrónica' },
  { tag: 'chillout', label: 'Chillout' },
];

export const CURATED_RADIO_SUGGESTIONS: RadioStation[] = [
  {
    id: 'curated_ser',
    name: 'Cadena SER',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/CADENASER.mp3',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['noticias', 'deportes', 'talk', 'españa'],
    codec: 'MP3',
    bitrate: 128,
    hls: false,
    homepage: 'https://cadenaser.com',
  },
  {
    id: 'curated_cope',
    name: 'COPE Nacional',
    url: 'https://net1-cope-flucast.flumotion.com/cope/net1.mp3',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['noticias', 'deportes', 'talk', 'españa'],
    codec: 'MP3',
    bitrate: 128,
    hls: false,
    homepage: 'https://www.cope.es',
  },
  {
    id: 'curated_ondacero',
    name: 'Onda Cero',
    url: 'https://atres-live.ondacero.es/live/ondacero/bitrate_1.m3u8',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['noticias', 'deportes', 'talk', 'españa'],
    codec: 'AAC',
    bitrate: 128,
    hls: true,
    homepage: 'https://www.ondacero.es',
  },
  {
    id: 'curated_rne1',
    name: 'RNE Radio Nacional',
    url: 'https://rtvelivestream.akamaized.net/rtvesec/rne/rne_r1_main.m3u8',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['noticias', 'cultura', 'pública', 'españa'],
    codec: 'AAC',
    bitrate: 128,
    hls: true,
    homepage: 'https://www.rtve.es/radio',
  },
  {
    id: 'curated_radio3',
    name: 'Radio 3 (RNE)',
    url: 'https://rtvelivestream.akamaized.net/rtvesec/rne/rne_r3_main.m3u8',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['indie', 'rock', 'alternativa', 'cultura'],
    codec: 'AAC',
    bitrate: 128,
    hls: true,
    homepage: 'https://www.rtve.es/radio/radio3',
  },
  {
    id: 'curated_radioclasica',
    name: 'Radio Clásica (RNE)',
    url: 'https://rtvelivestream.akamaized.net/rtvesec/rne/rne_r2_main.m3u8',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['clásica', 'música clásica', 'ópera'],
    codec: 'AAC',
    bitrate: 128,
    hls: true,
    homepage: 'https://www.rtve.es/radio/radioclasica',
  },
  {
    id: 'curated_radio5',
    name: 'Radio 5 Todo Noticias',
    url: 'https://rtvelivestream.akamaized.net/rtvesec/rne/rne_r5_madrid_main.m3u8',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['noticias', 'información', '24h'],
    codec: 'AAC',
    bitrate: 128,
    hls: true,
    homepage: 'https://www.rtve.es/radio/radio5',
  },
  {
    id: 'curated_los40_classic',
    name: 'LOS40 Classic',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_CLASSIC.mp3',
    country: 'Spain',
    countryCode: 'ES',
    language: 'spanish',
    tags: ['80s', '90s', 'pop', 'rock'],
    codec: 'MP3',
    bitrate: 128,
    hls: false,
    homepage: 'https://los40.com',
  },
];

export interface RadioSearchParams {
  name?: string;
  countryCode?: string;
  tag?: string;
  language?: string;
  limit?: number;
}

class RadioService {
  private mirrorIndex = 0;
  private cache = new Map<string, { data: RadioStation[]; expiresAt: number }>();

  private async fetchFromMirror(path: string): Promise<any> {
    let lastErr: any = null;
    for (let attempt = 0; attempt < API_MIRRORS.length; attempt++) {
      const idx = (this.mirrorIndex + attempt) % API_MIRRORS.length;
      const base = API_MIRRORS[idx];
      try {
        const res = await fetch(`${base}${path}`, {
          signal: AbortSignal.timeout(7500),
          headers: {
            Accept: 'application/json',
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.mirrorIndex = idx;
        return await res.json();
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Radio Browser API unavailable');
  }

  private normalizeStation(raw: any): RadioStation | null {
    if (!raw) return null;
    const streamUrl = String(raw.url_resolved || raw.url || '').trim();
    // Enforce HTTPS to avoid Mixed Content blocking in PWA
    if (!streamUrl.toLowerCase().startsWith('https://')) return null;

    const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
    if (!name || name.length < 2) return null;

    const tags = String(raw.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 1 && t.length < 28)
      .slice(0, 4);

    const faviconRaw = String(raw.favicon || '').trim();
    const favicon = faviconRaw.toLowerCase().startsWith('https://') ? faviconRaw : undefined;

    return {
      id: String(raw.stationuuid || `rb_${btoa(streamUrl).slice(0, 16)}`),
      name,
      url: streamUrl,
      favicon,
      country: raw.country ? String(raw.country).trim() : undefined,
      countryCode: raw.countrycode ? String(raw.countrycode).trim().toUpperCase() : undefined,
      state: raw.state ? String(raw.state).trim() : undefined,
      language: raw.language ? String(raw.language).trim() : undefined,
      tags,
      codec: raw.codec ? String(raw.codec).trim().toUpperCase() : undefined,
      bitrate: typeof raw.bitrate === 'number' && raw.bitrate > 0 ? raw.bitrate : undefined,
      hls: raw.hls === 1 || /\.m3u8(\?|$|#)/i.test(streamUrl),
      homepage: raw.homepage ? String(raw.homepage).trim() : undefined,
    };
  }

  private deduplicateStations(stations: RadioStation[]): RadioStation[] {
    const seenUrls = new Set<string>();
    const seenNames = new Set<string>();
    const out: RadioStation[] = [];
    for (const st of stations) {
      const urlKey = st.url.toLowerCase().replace(/\/+$/, '');
      const nameKey = `${st.name.toLowerCase()}_${st.countryCode || ''}`;
      if (seenUrls.has(urlKey) || seenNames.has(nameKey)) continue;
      seenUrls.add(urlKey);
      seenNames.add(nameKey);
      out.push(st);
    }
    return out;
  }

  async searchStations(params: RadioSearchParams): Promise<RadioStation[]> {
    const name = (params.name || '').trim();
    const countryCode = (params.countryCode || '').trim().toUpperCase();
    const tag = (params.tag || '').trim().toLowerCase();
    const language = (params.language || '').trim().toLowerCase();
    const limit = params.limit || 60;

    const cacheKey = JSON.stringify({ name: name.toLowerCase(), countryCode, tag, language, limit });
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const qs = new URLSearchParams({
      hidebroken: 'true',
      order: 'clickcount',
      reverse: 'true',
      is_https: 'true',
      limit: String(Math.min(120, limit * 2)),
    });
    if (name) qs.set('name', name);
    if (countryCode) qs.set('countrycode', countryCode);
    if (tag) qs.set('tag', tag);
    if (language) qs.set('language', language);

    try {
      const rawList = await this.fetchFromMirror(`/json/stations/search?${qs.toString()}`);
      if (!Array.isArray(rawList)) return [];

      const normalized = rawList
        .filter((item) => item && (item.lastcheckok === undefined || item.lastcheckok === 1))
        .map((item) => this.normalizeStation(item))
        .filter((st): st is RadioStation => st !== null);

      const deduped = this.deduplicateStations(normalized).slice(0, limit);
      this.cache.set(cacheKey, {
        data: deduped,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
      return deduped;
    } catch (err) {
      console.warn('Radio search error:', err);
      return [];
    }
  }

  async getSuggestions(countryCode: string = 'ES'): Promise<RadioStation[]> {
    const apiResults = await this.searchStations({
      countryCode,
      limit: 24,
    });

    if (countryCode === 'ES' || !countryCode) {
      return this.deduplicateStations([...CURATED_RADIO_SUGGESTIONS, ...apiResults]).slice(0, 24);
    }

    return apiResults.length > 0 ? apiResults : CURATED_RADIO_SUGGESTIONS;
  }

  registerClick(stationId: string): void {
    if (!stationId || stationId.startsWith('curated_') || stationId.startsWith('custom_')) return;
    const base = API_MIRRORS[this.mirrorIndex];
    fetch(`${base}/json/url/${encodeURIComponent(stationId)}`, {
      signal: AbortSignal.timeout(4000),
    }).catch(() => {});
  }

  stationToTrack(station: RadioStation): Track {
    const metaParts: string[] = [];
    if (station.country) metaParts.push(station.country);
    if (station.tags && station.tags.length > 0) metaParts.push(station.tags.slice(0, 2).join(' · '));
    if (station.bitrate) metaParts.push(`${station.bitrate} kbps`);

    return {
      id: `radio_${station.id}`,
      title: station.name,
      artist: metaParts.length > 0 ? `Radio en directo · ${metaParts.join(' · ')}` : 'Radio en directo',
      album: station.country || 'Radio FM / Online',
      duration: 0,
      thumbnail: station.favicon || '',
      source: 'radio',
      audioUrl: station.url,
      isLive: true,
      radioStationId: station.id,
    };
  }
}

export const radioService = new RadioService();
