import { useCallback, useEffect, useState } from "react";
import { AudioSettings, MasteryLevel, StudyProgress } from "../types/chunk";

const PROGRESS_KEY = "chunkspeak_us_progress_v1";
const AUDIO_SETTINGS_KEY = "chunkspeak_us_audio_v1";

const DEFAULT_PROGRESS: StudyProgress = {
  mastery: {},
  favorites: [],
  studiedCount: 0,
  lastStudiedIds: [],
};

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  voice: "Kore",
  speed: 1,
  autoPlayOnFlip: true,
  preferBrowserSpeech: false,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function useStudyProgress() {
  const [progress, setProgress] = useState<StudyProgress>(() =>
    readJson<StudyProgress>(PROGRESS_KEY, DEFAULT_PROGRESS)
  );

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    readJson<AudioSettings>(AUDIO_SETTINGS_KEY, DEFAULT_AUDIO_SETTINGS)
  );

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  useEffect(() => {
    try {
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(audioSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [audioSettings]);

  const setChunkMastery = useCallback((id: number, level: MasteryLevel) => {
    setProgress((prev) => {
      const nextHistory = [
        id,
        ...prev.lastStudiedIds.filter((item) => item !== id),
      ].slice(0, 30);

      return {
        ...prev,
        mastery: {
          ...prev.mastery,
          [id]: level,
        },
        studiedCount: prev.studiedCount + 1,
        lastStudiedIds: nextHistory,
      };
    });
  }, []);

  const toggleFavorite = useCallback((id: number) => {
    setProgress((prev) => {
      const exists = prev.favorites.includes(id);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((item) => item !== id)
          : [...prev.favorites, id],
      };
    });
  }, []);

  const resetProgress = useCallback(() => {
    setProgress(DEFAULT_PROGRESS);
  }, []);

  const updateAudioSettings = useCallback(
    (patch: Partial<AudioSettings>) => {
      setAudioSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  return {
    progress,
    audioSettings,
    setChunkMastery,
    toggleFavorite,
    resetProgress,
    updateAudioSettings,
  };
}
