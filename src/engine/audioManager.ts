export const SFX_MANIFEST = {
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
  boar_grunt: './assets/audio/sfx_boar_grunt.mp3',
  boar_charge: './assets/audio/sfx_boar_charge.mp3',
  grove_slam: './assets/audio/sfx_grove_slam.mp3',
  forge_hammer: './assets/audio/sfx_forge_hammer.mp3',
  witch_cast: './assets/audio/sfx_witch_cast.mp3',
  witch_vanish: './assets/audio/sfx_witch_vanish.mp3',
  enemy_defeat: './assets/audio/sfx_enemy_defeat.mp3',
  door_locked: './assets/audio/sfx_door_locked.mp3',
  portal_open: './assets/audio/sfx_portal_open.mp3',
  crystal_shatter: './assets/audio/sfx_crystal_shatter.mp3',
  relic_pickup: './assets/audio/sfx_relic_pickup.mp3',
  heart_heal: './assets/audio/sfx_heart_heal.mp3',
  seal_unlock: './assets/audio/sfx_seal_unlock.mp3',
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

class AudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Set<string>();
  private lastPlayed = new Map<string, number>();

  private ambSource: AudioBufferSourceNode | null = null;
  private ambGain: GainNode | null = null;
  private currentAmb: AmbienceKey | null = null;
  private pendingAmb: AmbienceKey | null = null;

  private initialized = false;
  private muted = false;
  private sfxVolume = 0.85;
  private ambVolume = 0.45;
  public lastError = '';

  init() {
    if (this.initialized) return;
    this.initialized = true;

    const unlock = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch((err) => {
          this.lastError = `Resume failed: ${String(err)}`;
        });
      }
      if (this.pendingAmb) {
        const key = this.pendingAmb;
        this.pendingAmb = null;
        this.playAmbience(key);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (!this.muted) this.ctx.resume().catch(() => {});
    });
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.lastError = 'No AudioContext support';
        return null;
      }
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return cached;
    if (this.loading.has(url)) return null;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    this.loading.add(url);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        this.lastError = `HTTP ${res.status}: ${url}`;
        return null;
      }
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      this.buffers.set(url, decoded);
      return decoded;
    } catch (err) {
      this.lastError = `Load err (${url}): ${String(err)}`;
      return null;
    } finally {
      this.loading.delete(url);
    }
  }

  playSfx(key: SfxKey, options?: { volume?: number; cooldownMs?: number }) {
    if (this.muted) return;
    const now = performance.now();
    if (now - (this.lastPlayed.get(key) ?? 0) < (options?.cooldownMs ?? 40)) return;
    this.lastPlayed.set(key, now);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const url = SFX_MANIFEST[key];
    const playBuf = (buf: AudioBuffer) => {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      gain.gain.value = Math.max(0, Math.min(1, this.sfxVolume * (options?.volume ?? 1)));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
    };

    const cached = this.buffers.get(url);
    if (cached) playBuf(cached);
    else this.loadBuffer(url).then((buf) => buf && playBuf(buf));
  }

  playAmbience(key: AmbienceKey, _fadeMs = 500) {
    if (this.currentAmb === key && this.ambSource) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') {
      this.pendingAmb = key;
      return;
    }

    this.currentAmb = key;
    const url = AMB_MANIFEST[key];
    this.loadBuffer(url).then((buf) => {
      if (!buf || this.currentAmb !== key || !this.ctx) return;
      if (this.ambSource) {
        try { this.ambSource.stop(); } catch {}
      }
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      src.loop = true;
      gain.gain.value = this.muted ? 0 : this.ambVolume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
      this.ambSource = src;
      this.ambGain = gain;
    });
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ambGain) this.ambGain.gain.value = this.muted ? 0 : this.ambVolume;
    return this.muted;
  }

  getState() {
    return {
      sfxVolume: this.sfxVolume,
      ambienceVolume: this.ambVolume,
      muted: this.muted,
      currentAmbience: this.currentAmb,
      lastError: this.lastError,
    };
  }
}

export const audioManager = new AudioManager();
