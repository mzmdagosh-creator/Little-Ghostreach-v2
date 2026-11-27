/**
 * Mobile-Safe Audio Manager for Little Ghostreach v2 (Vite + Cordova Android)
 * - Exact lowercase relative paths matching public/assets/audio/
 * - Unlocks Android WebView autoplay on first user gesture
 * - Smooth ambience crossfading + overlapping SFX playback
 * - Auto-pauses ambience when app goes to background (visibilitychange)
 */

export const SFX_MANIFEST = {
  // Combat & Ghost Hero
  sword_swing: './assets/audio/sfx_sword_swing.mp3',
  scythe_slash: './assets/audio/sfx_scythe_slash.mp3',
  trident_thrust: './assets/audio/sfx_trident_thrust.mp3',
  fire_slash: './assets/audio/sfx_fire_slash.mp3',
  staff_cast: './assets/audio/sfx_staff_cast.mp3',
  parry_clang: './assets/audio/sfx_parry_clang.mp3',
  reflect_ping: './assets/audio/sfx_reflect_ping.mp3',
  ghost_dash: './assets/audio/sfx_ghost_dash.mp3',
  hit_impact: './assets/audio/sfx_hit_impact.mp3',
  ghost_hurt: './assets/audio/sfx_ghost_hurt.mp3',

  // Enemies & Bosses
  boar_grunt: './assets/audio/sfx_boar_grunt.mp3',
  boar_charge: './assets/audio/sfx_boar_charge.mp3',
  grove_slam: './assets/audio/sfx_grove_slam.mp3',
  forge_hammer: './assets/audio/sfx_forge_hammer.mp3',
  witch_cast: './assets/audio/sfx_witch_cast.mp3',
  witch_vanish: './assets/audio/sfx_witch_vanish.mp3',
  enemy_defeat: './assets/audio/sfx_enemy_defeat.mp3',

  // World, Props & Pickups
  door_locked: './assets/audio/sfx_door_locked.mp3',
  portal_open: './assets/audio/sfx_portal_open.mp3',
  crystal_shatter: './assets/audio/sfx_crystal_shatter.mp3',
  relic_pickup: './assets/audio/sfx_relic_pickup.mp3',
  heart_heal: './assets/audio/sfx_heart_heal.mp3',
  seal_unlock: './assets/audio/sfx_seal_unlock.mp3',

  // UI & Game States
  ui_click: './assets/audio/sfx_ui_click.mp3',
  ui_scroll: './assets/audio/sfx_ui_scroll.mp3',
  victory: './assets/audio/sfx_victory.mp3',
  gameover: './assets/audio/sfx_gameover.mp3',
} as const;

export const AMB_MANIFEST = {
  sanctuary: './assets/audio/amb_sanctuary.mp3',
  eclipse: './assets/audio/amb_eclipse.mp3',
  farmlands: './assets/audio/amb_farmlands.mp3',
  grove: './assets/audio/amb_grove.mp3',
  foundry: './assets/audio/amb_foundry.mp3',
  boss_tension: './assets/audio/amb_boss_tension.mp3',
} as const;

export type SfxKey = keyof typeof SFX_MANIFEST;
export type AmbienceKey = keyof typeof AMB_MANIFEST;

const STORAGE_KEY = 'ghostreach_audio_prefs_v2';

interface AudioPrefs {
  sfxVolume: number;
  ambienceVolume: number;
  muted: boolean;
}

class AudioManager {
  private sfxPool = new Map<SfxKey, HTMLAudioElement[]>();
  private lastPlayedAt = new Map<SfxKey, number>();

  private currentAmbKey: AmbienceKey | null = null;
  private currentAmbAudio: HTMLAudioElement | null = null;
  private pendingAmbKey: AmbienceKey | null = null;
  private fadeTimer: number | null = null;

  private unlocked = false;
  private initialized = false;
  private prefs: AudioPrefs = {
    sfxVolume: 0.85,
    ambienceVolume: 0.45,
    muted: false,
  };

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.sfxVolume === 'number') this.prefs.sfxVolume = clamp01(parsed.sfxVolume);
      if (typeof parsed.ambienceVolume === 'number') this.prefs.ambienceVolume = clamp01(parsed.ambienceVolume);
      if (typeof parsed.muted === 'boolean') this.prefs.muted = parsed.muted;
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }

  private savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Call once on App mount. Preloads short SFX and attaches mobile unlock + visibility handlers.
   */
  init() {
    if (this.initialized) return;
    this.initialized = true;

    // Pre-warm a 1-slot pool for each SFX (expands up to 4 on overlapping playback)
    (Object.keys(SFX_MANIFEST) as SfxKey[]).forEach((key) => {
      const el = new Audio(SFX_MANIFEST[key]);
      el.preload = 'auto';
      this.sfxPool.set(key, [el]);
    });

    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      window.removeEventListener('click', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('keydown', unlock);

      // Prime one SFX node inside the gesture so Android WebView unlocks HTMLAudio
      const primer = this.sfxPool.get('ui_click')?.[0];
      if (primer) {
        primer.volume = 0.01;
        primer.play().then(() => {
          primer.pause();
          primer.currentTime = 0;
        }).catch(() => {});
      }

      if (this.pendingAmbKey) {
        const key = this.pendingAmbKey;
        this.pendingAmbKey = null;
        this.playAmbience(key, 500);
      }
    };

    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    // Pause ambience when user switches apps or locks Android screen
    document.addEventListener('visibilitychange', () => {
      if (!this.currentAmbAudio) return;
      if (document.hidden) {
        this.currentAmbAudio.pause();
      } else if (!this.prefs.muted && this.unlocked) {
        this.currentAmbAudio.play().catch(() => {});
      }
    });
  }

  /**
   * Plays a one-shot sound effect. Supports overlapping sounds and optional cooldown throttling.
   */
  playSfx(key: SfxKey, options?: { volume?: number; cooldownMs?: number }) {
    if (this.prefs.muted || this.prefs.sfxVolume <= 0) return;

    const now = performance.now();
    const cooldown = options?.cooldownMs ?? 40;
    const last = this.lastPlayedAt.get(key) ?? 0;
    if (now - last < cooldown) return;
    this.lastPlayedAt.set(key, now);

    let pool = this.sfxPool.get(key);
    if (!pool) {
      pool = [];
      this.sfxPool.set(key, pool);
    }

    // Reuse an idle audio node, or spawn another (up to 4 concurrent per sound)
    let node = pool.find((a) => a.paused || a.ended);
    if (!node) {
      if (pool.length < 4) {
        node = new Audio(SFX_MANIFEST[key]);
        pool.push(node);
      } else {
        node = pool[0];
        node.currentTime = 0;
      }
    } else {
      node.currentTime = 0;
    }

    const scale = options?.volume ?? 1;
    node.volume = clamp01(this.prefs.sfxVolume * scale);
    node.play().catch(() => {
      // Blocked before first user gesture; safe to ignore for one-shots
    });
  }

  /**
   * Smoothly crossfades into a looping non-musical ambience track.
   */
  playAmbience(key: AmbienceKey, fadeMs = 700) {
    if (this.currentAmbKey === key && this.currentAmbAudio && !this.currentAmbAudio.paused) {
      return;
    }

    if (!this.unlocked) {
      this.pendingAmbKey = key;
      return;
    }

    const oldAudio = this.currentAmbAudio;
    const nextAudio = new Audio(AMB_MANIFEST[key]);
    nextAudio.loop = true;
    nextAudio.preload = 'auto';
    nextAudio.volume = 0;

    this.currentAmbKey = key;
    this.currentAmbAudio = nextAudio;

    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }

    const targetVol = this.prefs.muted ? 0 : this.prefs.ambienceVolume;

    nextAudio
      .play()
      .then(() => {
        const steps = Math.max(1, Math.floor(fadeMs / 40));
        let step = 0;
        const startOldVol = oldAudio ? oldAudio.volume : 0;

        this.fadeTimer = window.setInterval(() => {
          step++;
          const t = Math.min(1, step / steps);
          if (this.currentAmbAudio === nextAudio) {
            nextAudio.volume = clamp01(targetVol * t);
          }
          if (oldAudio) {
            oldAudio.volume = clamp01(startOldVol * (1 - t));
          }
          if (t >= 1) {
            if (oldAudio) {
              oldAudio.pause();
              oldAudio.currentTime = 0;
            }
            if (this.fadeTimer !== null) {
              window.clearInterval(this.fadeTimer);
              this.fadeTimer = null;
            }
          }
        }, 40);
      })
      .catch(() => {
        this.pendingAmbKey = key;
      });
  }

  stopAmbience(fadeMs = 400) {
    const oldAudio = this.currentAmbAudio;
    this.currentAmbKey = null;
    this.currentAmbAudio = null;
    this.pendingAmbKey = null;

    if (!oldAudio) return;

    const startVol = oldAudio.volume;
    const steps = Math.max(1, Math.floor(fadeMs / 40));
    let step = 0;

    const timer = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      oldAudio.volume = clamp01(startVol * (1 - t));
      if (t >= 1) {
        oldAudio.pause();
        oldAudio.currentTime = 0;
        window.clearInterval(timer);
      }
    }, 40);
  }

  setSfxVolume(vol: number) {
    this.prefs.sfxVolume = clamp01(vol);
    this.savePrefs();
  }

  setAmbienceVolume(vol: number) {
    this.prefs.ambienceVolume = clamp01(vol);
    if (this.currentAmbAudio && !this.prefs.muted) {
      this.currentAmbAudio.volume = this.prefs.ambienceVolume;
    }
    this.savePrefs();
  }

  setMuted(muted: boolean) {
    this.prefs.muted = muted;
    if (this.currentAmbAudio) {
      this.currentAmbAudio.volume = muted ? 0 : this.prefs.ambienceVolume;
    }
    this.savePrefs();
  }

  toggleMute(): boolean {
    this.setMuted(!this.prefs.muted);
    return this.prefs.muted;
  }

  getState(): Readonly<AudioPrefs> & { currentAmbience: AmbienceKey | null } {
    return {
      ...this.prefs,
      currentAmbience: this.currentAmbKey,
    };
  }
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export const audioManager = new AudioManager();
  
