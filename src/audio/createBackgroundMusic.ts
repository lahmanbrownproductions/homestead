const MUSIC_VOLUME = 0.2;
const MUSIC_FADE_MS = 900;
const MUSIC_MUTED_KEY = "homestead.musicMuted";

export type BackgroundMusic = {
  isMuted(): boolean;
  start(): Promise<boolean>;
  stop(): void;
  toggleMuted(): Promise<boolean>;
};

export function createBackgroundMusic(src: string): BackgroundMusic {
  const audio = new Audio(src);
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0;

  let muted = localStorage.getItem(MUSIC_MUTED_KEY) === "true";
  let fadeTimer: number | null = null;

  const clearFade = () => {
    if (fadeTimer !== null) {
      window.clearInterval(fadeTimer);
      fadeTimer = null;
    }
  };

  const fadeTo = (targetVolume: number, onComplete?: () => void) => {
    clearFade();
    const startVolume = audio.volume;
    const startTime = performance.now();

    fadeTimer = window.setInterval(() => {
      const progress = Math.min(1, (performance.now() - startTime) / MUSIC_FADE_MS);
      audio.volume = startVolume + (targetVolume - startVolume) * progress;

      if (progress >= 1) {
        clearFade();
        onComplete?.();
      }
    }, 50);
  };

  const start = async () => {
    if (muted) {
      return false;
    }

    try {
      await audio.play();
      fadeTo(MUSIC_VOLUME);
      return true;
    } catch {
      return false;
    }
  };

  const stop = () => {
    fadeTo(0, () => {
      audio.pause();
    });
  };

  return {
    isMuted() {
      return muted;
    },
    start,
    stop,
    async toggleMuted() {
      muted = !muted;
      localStorage.setItem(MUSIC_MUTED_KEY, String(muted));

      if (muted) {
        stop();
        return true;
      }

      await start();
      return false;
    },
  };
}
