/**
 * Crash-Proof Sprite & Asset Loader for Little Ghostreach v2 (Vite + Cordova Android)
 * - Exact lowercase relative paths matching public/assets/
 * - Safe canvas draw wrapper with naturalWidth > 0 guard
 */

export const SPRITE_MANIFEST = {
  // === FX (public/assets/fx/) ===
  fx_slash_cyan_small: './assets/fx/fx_slash_cyan_small.png',
  fx_slash_cyan_large: './assets/fx/fx_slash_cyan_large.png',
  fx_slash_fire: './assets/fx/fx_slash_fire.png',
  fx_slash_gold: './assets/fx/fx_slash_gold.png',
  fx_burst_gold: './assets/fx/fx_burst_gold.png',
  fx_ring_gold_rune: './assets/fx/fx_ring_gold_rune.png',
  fx_burst_blue: './assets/fx/fx_burst_blue.png',
  fx_spray_water: './assets/fx/fx_spray_water.png',
  fx_ring_dark_flame: './assets/fx/fx_ring_dark_flame.png',
  fx_orb_purple: './assets/fx/fx_orb_purple.png',
  fx_orb_cyan: './assets/fx/fx_orb_cyan.png',
  fx_orb_gold: './assets/fx/fx_orb_gold.png',
  fx_burst_red: './assets/fx/fx_burst_red.png',
  fx_sparks_orange: './assets/fx/fx_sparks_orange.png',
  fx_smoke_purple: './assets/fx/fx_smoke_purple.png',
  fx_sparkles_blue: './assets/fx/fx_sparkles_blue.png',

  // === MAIN CHARACTERS (public/assets/chars/) ===
  chars_ghost_idle: './assets/chars/chars_ghost_idle.png',
  chars_ghost_dash: './assets/chars/chars_ghost_dash.png',
  chars_ghost_attack: './assets/chars/chars_ghost_attack.png',
  chars_ghost_hurt: './assets/chars/chars_ghost_hurt.png',
  chars_hero_idle: './assets/chars/chars_hero_idle.png',
  chars_hero_down: './assets/chars/chars_hero_down.png',
  chars_hero_victory: './assets/chars/chars_hero_victory.png',
  chars_boar_idle: './assets/chars/chars_boar_idle.png',
  chars_boar_run: './assets/chars/chars_boar_run.png',
  chars_boar_charge: './assets/chars/chars_boar_charge.png',
  chars_boar_stunned: './assets/chars/chars_boar_stunned.png',
  chars_witch_idle: './assets/chars/chars_witch_idle.png',
  chars_witch_cast: './assets/chars/chars_witch_cast.png',
  chars_witch_vanish: './assets/chars/chars_witch_vanish.png',
  chars_witch_hurt: './assets/chars/chars_witch_hurt.png',

  // === UI & HUD (public/assets/ui/) ===
  ui_frame_crown: './assets/ui/ui_frame_crown.png',
  ui_bar_small_under_crown: './assets/ui/ui_bar_small_under_crown.png',
  ui_bar_spiked: './assets/ui/ui_bar_spiked.png',
  ui_scroll: './assets/ui/ui_scroll.png',
  ui_panel_dark: './assets/ui/ui_panel_dark.png',
  ui_heart_full: './assets/ui/ui_heart_full.png',
  ui_heart_empty: './assets/ui/ui_heart_empty.png',
  ui_gem_amber: './assets/ui/ui_gem_amber.png',
  ui_gem_green: './assets/ui/ui_gem_green.png',
  ui_gem_blue: './assets/ui/ui_gem_blue.png',
  ui_slot_frame: './assets/ui/ui_slot_frame.png',
  ui_orb_cyan: './assets/ui/ui_orb_cyan.png',
  ui_weapon_trident: './assets/ui/ui_weapon_trident.png',
  ui_weapon_scythe: './assets/ui/ui_weapon_scythe.png',
  ui_weapon_staff: './assets/ui/ui_weapon_staff.png',
  ui_weapon_sword: './assets/ui/ui_weapon_sword.png',
  ui_plate_gold: './assets/ui/ui_plate_gold.png',
  ui_plate_stone: './assets/ui/ui_plate_stone.png',
  ui_ring_bronze: './assets/ui/ui_ring_bronze.png',

  // === ENVIRONMENT, TILES & PROPS (public/assets/env/) ===
  env_tile_stone_wall: './assets/env/env_tile_stone_wall.png',
  env_tile_dirt_grass: './assets/env/env_tile_dirt_grass.png',
  env_tile_mossy_roots: './assets/env/env_tile_mossy_roots.png',
  env_tile_lava_grate: './assets/env/env_tile_lava_grate.png',
  env_ledge_stone: './assets/env/env_ledge_stone.png',
  env_bridge_rope: './assets/env/env_bridge_rope.png',
  env_branch_mossy: './assets/env/env_branch_mossy.png',
  env_grate_iron: './assets/env/env_grate_iron.png',
  env_door_iron: './assets/env/env_door_iron.png',
  env_portal_cyan: './assets/env/env_portal_cyan.png',
  env_crystal_pedestal: './assets/env/env_crystal_pedestal.png',
  env_throne_stone: './assets/env/env_throne_stone.png',
  env_pickup_feather: './assets/env/env_pickup_feather.png',
  env_pickup_heart_gold: './assets/env/env_pickup_heart_gold.png',
  env_torch_wall: './assets/env/env_torch_wall.png',
  env_candelabra: './assets/env/env_candelabra.png',
  env_column_broken: './assets/env/env_column_broken.png',
  env_fence_broken: './assets/env/env_fence_broken.png',
} as const;

export type SpriteKey = keyof typeof SPRITE_MANIFEST;

export interface SpriteEntry {
  key: SpriteKey;
  path: string;
  image: HTMLImageElement;
  status: 'loading' | 'loaded' | 'failed';
}

const registry: Partial<Record<SpriteKey, SpriteEntry>> = {};
let initPromise: Promise<void> | null = null;

export function initSpriteLoader(onProgress?: (loaded: number, total: number) => void): Promise<void> {
  if (initPromise) return initPromise;

  const keys = Object.keys(SPRITE_MANIFEST) as SpriteKey[];
  const total = keys.length;
  let settled = 0;

  initPromise = new Promise((resolve) => {
    if (total === 0) {
      resolve();
      return;
    }

    keys.forEach((key) => {
      const path = SPRITE_MANIFEST[key];
      const img = new Image();

      const entry: SpriteEntry = {
        key,
        path,
        image: img,
        status: 'loading',
      };
      registry[key] = entry;

      const finish = (status: 'loaded' | 'failed') => {
        entry.status = status;
        settled++;
        onProgress?.(settled, total);
        if (settled >= total) resolve();
      };

      img.onload = () => finish('loaded');
      img.onerror = () => {
        console.warn(`[SpriteLoader] Missing asset: ${path}`);
        finish('failed');
      };

      img.src = path;
    });
  });

  return initPromise;
}

export function getSprite(key: SpriteKey): SpriteEntry | undefined {
  return registry[key];
}

export function getAllSpriteStatuses() {
  return (Object.keys(SPRITE_MANIFEST) as SpriteKey[]).map((key) => {
    const entry = registry[key];
    return {
      key,
      path: entry?.path ?? SPRITE_MANIFEST[key],
      status: entry?.status ?? 'loading',
      size:
        entry && entry.image.naturalWidth > 0
          ? `${entry.image.naturalWidth}x${entry.image.naturalHeight}`
          : '0x0',
    };
  });
}

export function safeDrawSprite(
  ctx: CanvasRenderingContext2D,
  key: SpriteKey,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  options?: {
    flipX?: boolean;
    alpha?: number;
    fallbackColor?: string;
  }
) {
  const entry = registry[key];
  const flipX = options?.flipX ?? false;
  const alpha = options?.alpha ?? 1;
  const fallbackColor = options?.fallbackColor ?? '#38bdf8';

  ctx.save();
  if (alpha < 1) ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (entry && entry.status === 'loaded' && entry.image.complete && entry.image.naturalWidth > 0) {
    if (flipX) {
      ctx.translate(dx + dw / 2, dy + dh / 2);
      ctx.scale(-1, 1);
      ctx.drawImage(entry.image, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.drawImage(entry.image, dx, dy, dw, dh);
    }
  } else {
    ctx.fillStyle = `${fallbackColor}33`;
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = fallbackColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, dw, dh);
    ctx.fillStyle = '#ffffff';
    ctx.font = '10px monospace';
    ctx.fillText(key, dx + 4, dy + Math.min(14, dh / 2));
  }

  ctx.restore();
  }
