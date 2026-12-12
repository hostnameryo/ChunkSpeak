import { USVoiceName } from "../types/chunk";

export interface SpeakOptions {
  voice: USVoiceName;
  speed: number;
  mode: "chunk" | "example";
  preferBrowserSpeech?: boolean;
  onStart?: (engine: "gemini" | "browser") => void;
  onEnd?: () => void;
}

const audioUrlCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();

let currentAudio: HTMLAudioElement | null = null;
let currentPlayId = 0;

function makeKey(text: string, voice: USVoiceName, mode: "chunk" | "example") {
  return `${voice}:${mode}:${text.trim()}`;
}

export function stopAllAudio() {
  currentPlayId += 1;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

async function fetchGeminiAudioUrl(
  text: string,
  voice: USVoiceName,
  mode: "chunk" | "example"
): Promise<string | null> {
  const key = makeKey(text, voice, mode);
  const cached = audioUrlCache.get(key);
  if (cached) {
    return cached;
  }

  const inflight = inflightRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim(), voice, mode }),
      });

      if (!response.ok) {
        return null;
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        return null;
      }

      const url = URL.createObjectURL(blob);
      audioUrlCache.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

export function prefetchAmericanAudio(
  text: string,
  voice: USVoiceName,
  mode: "chunk" | "example"
) {
  if (!text.trim()) return;
  void fetchGeminiAudioUrl(text, voice, mode);
}

function pickAmericanBrowserVoice(preferredVoice: USVoiceName): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  const usVoices = voices.filter(
    (v) =>
      v.lang.toLowerCase() === "en-us" ||
      v.lang.toLowerCase() === "en_us" ||
      v.name.includes("US") ||
      v.name.includes("United States")
  );

  if (usVoices.length === 0) {
    return voices.find((v) => v.lang.toLowerCase().startsWith("en")) ?? null;
  }

  // Try matching gender/tone preference with common US voices
  const maleHints = ["Aaron", "Alex", "Guy", "Christopher", "Eric", "Andrew", "Matthew", "Daniel"];
  const femaleHints = ["Samantha", "Ava", "Aria", "Jenny", "Google US English", "Victoria", "Allison"];

  const hints = preferredVoice === "Puck" ? maleHints : femaleHints;
  for (const hint of hints) {
    const match = usVoices.find((v) => v.name.includes(hint));
    if (match) return match;
  }

  return usVoices[0];
}

function playBrowserSpeech(
  text: string,
  voice: USVoiceName,
  speed: number,
  playId: number,
  onStart?: (engine: "gemini" | "browser") => void,
  onEnd?: () => void
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnd?.();
      resolve();
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = speed;

    const selectedVoice = pickAmericanBrowserVoice(voice);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onstart = () => {
      if (currentPlayId === playId) {
        onStart?.("browser");
      }
    };
    utterance.onend = () => {
      if (currentPlayId === playId) {
        onEnd?.();
      }
      resolve();
    };
    utterance.onerror = () => {
      if (currentPlayId === playId) {
        onEnd?.();
      }
      resolve();
    };

    window.speechSynthesis.speak(utterance);
  });
}

export async function speakAmericanText(
  text: string,
  options: SpeakOptions
): Promise<"gemini" | "browser" | "cancelled"> {
  stopAllAudio();
  const playId = currentPlayId;
  const cleanText = text.trim();
  if (!cleanText) {
    options.onEnd?.();
    return "cancelled";
  }

  if (!options.preferBrowserSpeech) {
    const audioUrl = await fetchGeminiAudioUrl(
      cleanText,
      options.voice,
      options.mode
    );

    if (currentPlayId !== playId) {
      return "cancelled";
    }

    if (audioUrl) {
      return new Promise((resolve) => {
        const audio = new Audio(audioUrl);
        audio.playbackRate = options.speed;
        currentAudio = audio;

        audio.onplay = () => {
          if (currentPlayId === playId) {
            options.onStart?.("gemini");
          }
        };
        audio.onended = () => {
          if (currentAudio === audio) {
            currentAudio = null;
          }
          if (currentPlayId === playId) {
            options.onEnd?.();
          }
          resolve("gemini");
        };
        audio.onerror = () => {
          if (currentAudio === audio) {
            currentAudio = null;
          }
          if (currentPlayId === playId) {
            void playBrowserSpeech(
              cleanText,
              options.voice,
              options.speed,
              playId,
              options.onStart,
              options.onEnd
            ).then(() => resolve("browser"));
          } else {
            resolve("cancelled");
          }
        };

        audio.play().catch(() => {
          if (currentPlayId === playId) {
            void playBrowserSpeech(
              cleanText,
              options.voice,
              options.speed,
              playId,
              options.onStart,
              options.onEnd
            ).then(() => resolve("browser"));
          } else {
            resolve("cancelled");
          }
        });
      });
    }
  }

  await playBrowserSpeech(
    cleanText,
    options.voice,
    options.speed,
    playId,
    options.onStart,
    options.onEnd
  );
  return "browser";
}
