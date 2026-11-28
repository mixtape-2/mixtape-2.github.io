export interface TapeProgress {
  playlistId: string;
  playlistName: string;
  trackId: string;
  trackIndex: number;
  trackTitle: string;
  trackArtist: string;
  currentTime: number; // in seconds
  duration: number; // in seconds
  updatedAt: number; // timestamp
}

export interface TrackProgress {
  trackId: string;
  title?: string;
  artist?: string;
  currentTime: number; // in seconds
  duration: number; // in seconds
  updatedAt: number; // timestamp
}

const STORAGE_KEY = 'mixtape_tapes_progress';
const TRACK_STORAGE_KEY = 'mixtape_tracks_progress_v1';
const MAX_SAVED_TRACKS = 200;

export const tapeProgressService = {
  getAllProgress(): Record<string, TapeProgress> {
    if (typeof window === 'undefined') return {};
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  },

  getProgress(playlistId: string): TapeProgress | null {
    if (!playlistId) return null;
    const all = this.getAllProgress();
    const item = all[playlistId];
    if (!item) return null;

    // A playlist/album is considered interrupted if it has advanced beyond the first 4 seconds
    // or if the user is on track index 1 or greater.
    if (item.trackIndex === 0 && item.currentTime < 4) {
      return null;
    }
    return item;
  },

  saveProgress(progress: TapeProgress): void {
    if (!progress || !progress.playlistId) return;
    try {
      const all = this.getAllProgress();
      all[progress.playlistId] = {
        ...progress,
        updatedAt: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn('Error saving tape progress:', e);
    }
  },

  clearProgress(playlistId: string): void {
    if (!playlistId) return;
    try {
      const all = this.getAllProgress();
      if (all[playlistId]) {
        delete all[playlistId];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
      }
    } catch (e) {
      console.warn('Error clearing tape progress:', e);
    }
  },

  // ---- Universal per-track playback progress (songs, albums, concerts, videos) ----
  getAllTrackProgress(): Record<string, TrackProgress> {
    if (typeof window === 'undefined') return {};
    try {
      const data = localStorage.getItem(TRACK_STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  },

  getTrackProgress(trackId: string): TrackProgress | null {
    if (!trackId) return null;
    const all = this.getAllTrackProgress();
    const item = all[trackId];
    if (!item || item.currentTime < 4) return null;
    if (item.duration > 15 && item.duration - item.currentTime <= 8) return null;
    return item;
  },

  saveTrackProgress(
    trackId: string,
    currentTime: number,
    duration: number,
    title?: string,
    artist?: string
  ): void {
    if (!trackId || !isFinite(currentTime)) return;
    try {
      const all = this.getAllTrackProgress();
      // If finished (within last 8s of a track > 15s), clear so next play starts from 0:00
      if (duration > 15 && duration - currentTime <= 8) {
        if (all[trackId]) {
          delete all[trackId];
          localStorage.setItem(TRACK_STORAGE_KEY, JSON.stringify(all));
        }
        return;
      }
      if (currentTime < 4) return;

      all[trackId] = {
        trackId,
        title,
        artist,
        currentTime: Math.floor(currentTime),
        duration: Math.floor(duration || 0),
        updatedAt: Date.now(),
      };

      const entries = Object.entries(all);
      if (entries.length > MAX_SAVED_TRACKS) {
        entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
        const trimmed = Object.fromEntries(entries.slice(0, MAX_SAVED_TRACKS));
        localStorage.setItem(TRACK_STORAGE_KEY, JSON.stringify(trimmed));
      } else {
        localStorage.setItem(TRACK_STORAGE_KEY, JSON.stringify(all));
      }
    } catch (e) {
      console.warn('Error saving track progress:', e);
    }
  },

  clearTrackProgress(trackId: string): void {
    if (!trackId) return;
    try {
      const all = this.getAllTrackProgress();
      if (all[trackId]) {
        delete all[trackId];
        localStorage.setItem(TRACK_STORAGE_KEY, JSON.stringify(all));
      }
    } catch (e) {
      console.warn('Error clearing track progress:', e);
    }
  },
};
