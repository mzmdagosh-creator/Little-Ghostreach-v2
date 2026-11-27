import { getSprite, safeDrawSprite, type SpriteKey } from './spriteLoader';
import { audioManager, type SfxKey } from './audioManager';
import type { HudSnapshot, MobileInputState, WeaponId, WingId } from '../types/game';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const GROUND_Y = 624;

interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  sprite: SpriteKey;
}

interface Prop {
  x: number;
  y: number;
  h: number;
  sprite: SpriteKey;
}

interface Pickup {
  id: string;
  kind: 'feather' | 'heart' | 'seal';
  sealIndex?: 0 | 1 | 2;
  x: number;
  y: number;
  sprite: SpriteKey;
  collected: boolean;
  bobOffset: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  fromPlayer: boolean;
  reflected: boolean;
  sprite: SpriteKey;
  life: number;
}

interface Vfx {
  x: number;
  y: number;
  size: number;
  sprite: SpriteKey;
  life: number;
  maxLife: number;
  flipX?: boolean;
  grow?: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Enemy {
  id: string;
  kind: 'boar' | 'alpha_boar' | 'witch';
  name: string;
  isBoss: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  facingLeft: boolean;
  state: 'idle' | 'run' | 'charge' | 'cast' | 'vanish' | 'stunned' | 'hurt';
  stateTimer: number;
  attackCooldown: number;
  hurtTimer: number;
  dead: boolean;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

const WEAPON_CONFIG: Record<
  WeaponId,
  {
    damage: number;
    range: number;
    cooldown: number;
    sfx: SfxKey;
    fx: SpriteKey;
    ranged?: boolean;
  }
> = {
  sword: { damage: 18, range: 96, cooldown: 0.28, sfx: 'sword_swing', fx: 'fx_slash_cyan_small' },
  scythe: { damage: 30, range: 130, cooldown: 0.48, sfx: 'scythe_slash', fx: 'fx_slash_cyan_large' },
  trident: { damage: 22, range: 145, cooldown: 0.34, sfx: 'trident_thrust', fx: 'fx_spray_water' },
  staff: { damage: 18, range: 110, cooldown: 0.4, sfx: 'staff_cast', fx: 'fx_orb_cyan', ranged: true },
  sunblade: { damage: 28, range: 118, cooldown: 0.36, sfx: 'fire_slash', fx: 'fx_slash_fire' },
};

const WING_THEMES: Record<
  WingId,
  {
    skyTop: string;
    skyBottom: string;
    moonColor: string;
    groundTile: SpriteKey;
    particleColor: string;
    ambience: 'sanctuary' | 'farmlands' | 'grove' | 'foundry' | 'boss_tension';
  }
> = {
  sanctuary: {
    skyTop: '#0b1024',
    skyBottom: '#1c2541',
    moonColor: '#67e8f9',
    groundTile: 'env_tile_stone_wall',
    particleColor: 'rgba(103, 232, 249, 0.45)',
    ambience: 'sanctuary',
  },
  farmlands: {
    skyTop: '#14111f',
    skyBottom: '#2d2336',
    moonColor: '#fbbf24',
    groundTile: 'env_tile_dirt_grass',
    particleColor: 'rgba(251, 191, 36, 0.35)',
    ambience: 'farmlands',
  },
  grove: {
    skyTop: '#081a1a',
    skyBottom: '#13312d',
    moonColor: '#4ade80',
    groundTile: 'env_tile_mossy_roots',
    particleColor: 'rgba(74, 222, 128, 0.45)',
    ambience: 'grove',
  },
  foundry: {
    skyTop: '#1d0a0a',
    skyBottom: '#3b1510',
    moonColor: '#fb923c',
    groundTile: 'env_tile_lava_grate',
    particleColor: 'rgba(251, 146, 60, 0.65)',
    ambience: 'foundry',
  },
  throne: {
    skyTop: '#160726',
    skyBottom: '#2d0f4a',
    moonColor: '#c084fc',
    groundTile: 'env_tile_stone_wall',
    particleColor: 'rgba(192, 132, 252, 0.55)',
    ambience: 'boss_tension',
  },
};

export interface GameCallbacks {
  onHudChange: (patch: Partial<HudSnapshot>) => void;
  onGameOver: () => void;
  onEndingTrigger: () => void;
}

export class GhostreachEngine {
  wing: WingId = 'sanctuary';
  activeWeapon: WeaponId = 'sword';

  // Player state
  player = {
    x: 160,
    y: GROUND_Y - 92,
    vx: 0,
    vy: 0,
    w: 58,
    h: 88,
    hp: 5,
    maxHp: 5,
    dashCharge: 100,
    facingLeft: false,
    onGround: false,
    jumpsLeft: 1,
    attackTimer: 0,
    attackCooldown: 0,
    dashTimer: 0,
    parryTimer: 0,
    parryCooldown: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    bobTime: 0,
  };

  sealsCollected: [boolean, boolean, boolean] = [false, false, false];
  relics = { windStride: false, goldenHeart: false };

  platforms: Platform[] = [];
  props: Prop[] = [];
  pickups: Pickup[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  vfx: Vfx[] = [];
  texts: FloatingText[] = [];
  particles: AmbientParticle[] = [];

  portal = { x: 1120, y: GROUND_Y - 175, w: 110, h: 175, unlocked: true };
  prevInput: MobileInputState = {
    left: false,
    right: false,
    jump: false,
    attack: false,
    dash: false,
    parry: false,
  };

  hitstopTimer = 0;
  shakeTimer = 0;
  shakeIntensity = 0;
  hudSyncTimer = 0;
  ended = false;
  callbacks: GameCallbacks;

  constructor(callbacks: GameCallbacks) {
    this.callbacks = callbacks;
    this.initParticles();
    this.loadWing('sanctuary');
  }

  private initParticles() {
    this.particles = Array.from({ length: 28 }, () => ({
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * GROUND_Y,
      vx: -14 + Math.random() * 28,
      vy: -22 - Math.random() * 18,
      size: 2 + Math.random() * 3,
      alpha: 0.25 + Math.random() * 0.55,
    }));
  }

  setWeapon(weapon: WeaponId) {
    this.activeWeapon = weapon;
    this.emitHud();
  }

  resetRun(targetWing: WingId = 'sanctuary') {
    this.player.maxHp = this.relics.goldenHeart ? 6 : 5;
    this.player.hp = this.player.maxHp;
    this.player.dashCharge = 100;
    this.ended = false;
    this.loadWing(targetWing);
  }

  loadWing(wing: WingId) {
    this.wing = wing;
    this.projectiles = [];
    this.vfx = [];
    this.texts = [];
    this.platforms = [];
    this.props = [];
    this.pickups = [];
    this.enemies = [];

    this.player.x = 120;
    this.player.y = GROUND_Y - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facingLeft = false;
    this.player.invulnTimer = 0.6;

    if (wing === 'sanctuary') {
      this.platforms = [
        { x: 320, y: 470, w: 220, h: 36, sprite: 'env_ledge_stone' },
        { x: 670, y: 390, w: 220, h: 36, sprite: 'env_ledge_stone' },
      ];
      this.props = [
        { x: 90, y: GROUND_Y, h: 120, sprite: 'env_candelabra' },
        { x: 260, y: 470, h: 95, sprite: 'env_torch_wall' },
        { x: 540, y: GROUND_Y, h: 145, sprite: 'env_column_broken' },
        { x: 760, y: GROUND_Y, h: 115, sprite: 'env_crystal_pedestal' },
        { x: 960, y: GROUND_Y, h: 120, sprite: 'env_candelabra' },
      ];
      this.portal = { x: 1110, y: GROUND_Y - 175, w: 110, h: 175, unlocked: true };
    } else if (wing === 'farmlands') {
      this.platforms = [
        { x: 280, y: 485, w: 240, h: 36, sprite: 'env_bridge_rope' },
        { x: 650, y: 410, w: 250, h: 36, sprite: 'env_bridge_rope' },
      ];
      this.props = [
        { x: 190, y: GROUND_Y, h: 95, sprite: 'env_fence_broken' },
        { x: 520, y: GROUND_Y, h: 95, sprite: 'env_fence_broken' },
        { x: 960, y: GROUND_Y, h: 115, sprite: 'env_torch_wall' },
      ];
      if (!this.relics.windStride) {
        this.pickups.push({
          id: 'wind_stride',
          kind: 'feather',
          x: 760,
          y: 350,
          sprite: 'env_pickup_feather',
          collected: false,
          bobOffset: 0,
        });
      }
      this.enemies.push(
        this.createEnemy('boar_1', 'boar', 'Feral Boar', 620, 70),
        this.createEnemy('alpha_1', 'alpha_boar', 'Barn Alpha', 940, 150, true)
      );
      this.portal = {
        x: 1120,
        y: GROUND_Y - 175,
        w: 110,
        h: 175,
        unlocked: this.sealsCollected[0],
      };
    } else if (wing === 'grove') {
      this.platforms = [
        { x: 250, y: 475, w: 230, h: 38, sprite: 'env_branch_mossy' },
        { x: 580, y: 380, w: 240, h: 38, sprite: 'env_branch_mossy' },
        { x: 890, y: 470, w: 200, h: 38, sprite: 'env_branch_mossy' },
      ];
      this.props = [
        { x: 160, y: GROUND_Y, h: 145, sprite: 'env_column_broken' },
        { x: 700, y: GROUND_Y, h: 115, sprite: 'env_torch_wall' },
      ];
      this.enemies.push(
        this.createEnemy('grove_boar', 'boar', 'Briar Boar', 580, 90),
        this.createEnemy('grove_witch', 'witch', 'Grove Hexer', 940, 155, true)
      );
      this.portal = {
        x: 1120,
        y: GROUND_Y - 175,
        w: 110,
        h: 175,
        unlocked: this.sealsCollected[1],
      };
    } else if (wing === 'foundry') {
      this.platforms = [
        { x: 270, y: 485, w: 230, h: 34, sprite: 'env_grate_iron' },
        { x: 600, y: 400, w: 250, h: 34, sprite: 'env_grate_iron' },
        { x: 920, y: 475, w: 190, h: 34, sprite: 'env_grate_iron' },
      ];
      this.props = [
        { x: 200, y: GROUND_Y, h: 115, sprite: 'env_torch_wall' },
        { x: 540, y: GROUND_Y, h: 120, sprite: 'env_candelabra' },
        { x: 880, y: GROUND_Y, h: 115, sprite: 'env_torch_wall' },
      ];
      if (!this.relics.goldenHeart) {
        this.pickups.push({
          id: 'golden_heart',
          kind: 'heart',
          x: 720,
          y: 340,
          sprite: 'env_pickup_heart_gold',
          collected: false,
          bobOffset: 1.5,
        });
      }
      this.enemies.push(
        this.createEnemy('forge_boar', 'alpha_boar', 'Ironhide Charger', 640, 140),
        this.createEnemy('forge_alpha', 'alpha_boar', 'Obsidian Juggernaut', 960, 190, true)
      );
      this.portal = {
        x: 1120,
        y: GROUND_Y - 175,
        w: 110,
        h: 175,
        unlocked: this.sealsCollected[2],
      };
    } else if (wing === 'throne') {
      this.platforms = [
        { x: 220, y: 465, w: 210, h: 34, sprite: 'env_ledge_stone' },
        { x: 850, y: 465, w: 210, h: 34, sprite: 'env_ledge_stone' },
      ];
      this.props = [
        { x: 140, y: GROUND_Y, h: 130, sprite: 'env_candelabra' },
        { x: 640, y: GROUND_Y, h: 175, sprite: 'env_throne_stone' },
        { x: 1120, y: GROUND_Y, h: 130, sprite: 'env_candelabra' },
      ];
      this.enemies.push(
        this.createEnemy('seraphina', 'witch', 'SERAPHINA, WITCH OF THE ECLIPSE', 940, 260, true)
      );
      this.portal = { x: 640, y: GROUND_Y - 165, w: 96, h: 165, unlocked: false };
    }

    audioManager.playAmbience(WING_THEMES[wing].ambience);
    this.emitHud();
  }

  private createEnemy(
    id: string,
    kind: Enemy['kind'],
    name: string,
    x: number,
    maxHp: number,
    isBoss = false
  ): Enemy {
    const h = kind === 'alpha_boar' ? 108 : kind === 'witch' ? 112 : 84;
    const w = kind === 'witch' ? 74 : Math.round(h * 1.15);
    return {
      id,
      kind,
      name,
      isBoss,
      x,
      y: GROUND_Y - h,
      vx: 0,
      vy: 0,
      w,
      h,
      hp: maxHp,
      maxHp,
      facingLeft: true,
      state: 'idle',
      stateTimer: 0.6,
      attackCooldown: 1.3,
      hurtTimer: 0,
      dead: false,
    };
  }

  update(dt: number, input: MobileInputState) {
    if (this.ended) return;

    // Hitstop freeze frame for juicy combat impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    this.updateParticles(dt);
    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickupsAndPortal(dt);
    this.updateVfx(dt);

    this.prevInput = { ...input };

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.12) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y < -10) {
        p.y = GROUND_Y - 10;
        p.x = Math.random() * WORLD_WIDTH;
      }
      if (p.x < 0) p.x = WORLD_WIDTH;
      if (p.x > WORLD_WIDTH) p.x = 0;
    }
  }

  private updatePlayer(dt: number, input: MobileInputState) {
    const p = this.player;
    p.bobTime += dt * 4;
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);

    // Recharge Ghost Dash
    const rechargeRate = this.relics.windStride ? 34 : 24;
    p.dashCharge = Math.min(100, p.dashCharge + rechargeRate * dt);

    const justJump = input.jump && !this.prevInput.jump;
    const justAttack = input.attack && !this.prevInput.attack;
    const justDash = input.dash && !this.prevInput.dash;
    const justParry = input.parry && !this.prevInput.parry;

    // Horizontal movement
    const moveSpeed = this.relics.windStride ? 390 : 340;
    if (p.dashTimer > 0) {
      p.vx = (p.facingLeft ? -1 : 1) * 760;
      p.vy = 0;
      if (Math.random() < 0.45) {
        this.spawnVfx(p.x + p.w / 2, p.y + p.h / 2, 56, 'fx_sparkles_blue', 0.22);
      }
    } else {
      let dir = 0;
      if (input.left) dir -= 1;
      if (input.right) dir += 1;
      if (dir !== 0) p.facingLeft = dir < 0;
      p.vx = dir * moveSpeed;

      // Gravity
      p.vy += 1550 * dt;
    }

    // Jump / Double Jump
    if (justJump && p.jumpsLeft > 0) {
      p.vy = -660;
      p.onGround = false;
      p.jumpsLeft--;
      audioManager.playSfx('ghost_dash', { volume: 0.45 });
      this.spawnVfx(p.x + p.w / 2, p.y + p.h, 52, 'fx_sparkles_blue', 0.25);
    }

    // Ghost Dash
    if (justDash && p.dashCharge >= 35 && p.dashTimer <= 0) {
      p.dashCharge -= 35;
      p.dashTimer = 0.2;
      p.invulnTimer = Math.max(p.invulnTimer, 0.28);
      audioManager.playSfx('ghost_dash');
      this.spawnVfx(p.x + p.w / 2, p.y + p.h / 2, 76, 'fx_burst_blue', 0.28);
      this.emitHud();
    }

    // Golden Parry
    if (justParry && p.parryCooldown <= 0) {
      p.parryTimer = 0.3;
      p.parryCooldown = 0.65;
      audioManager.playSfx('parry_clang', { volume: 0.55 });
      this.spawnVfx(p.x + p.w / 2, p.y + p.h / 2, 118, 'fx_ring_gold_rune', 0.32, false, 20);
    }

    // Weapon Attack
    if (justAttack && p.attackCooldown <= 0) {
      this.performPlayerAttack();
    }

    // Apply motion & platform collisions
    const prevBottom = p.y + p.h;
    p.x = Math.max(24, Math.min(WORLD_WIDTH - p.w - 24, p.x + p.vx * dt));
    p.y += p.vy * dt;
    p.onGround = false;

    // One-way ledges
    if (p.vy >= 0) {
      for (const plat of this.platforms) {
        const withinX = p.x + p.w - 10 > plat.x && p.x + 10 < plat.x + plat.w;
        if (withinX && prevBottom <= plat.y + 12 && p.y + p.h >= plat.y) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.jumpsLeft = this.relics.windStride ? 2 : 1;
        }
      }
    }

    // Ground floor
    if (p.y + p.h >= GROUND_Y) {
      p.y = GROUND_Y - p.h;
      p.vy = 0;
      p.onGround = true;
      p.jumpsLeft = this.relics.windStride ? 2 : 1;
    }
  }

  private performPlayerAttack() {
    const p = this.player;
    const cfg = WEAPON_CONFIG[this.activeWeapon];
    p.attackTimer = 0.22;
    p.attackCooldown = cfg.cooldown;
    audioManager.playSfx(cfg.sfx);

    const dir = p.facingLeft ? -1 : 1;
    const cx = p.x + p.w / 2 + dir * 48;
    const cy = p.y + p.h * 0.48;

    if (cfg.ranged) {
      this.projectiles.push({
        x: cx,
        y: cy,
        vx: dir * 640,
        vy: 0,
        radius: 22,
        damage: cfg.damage,
        fromPlayer: true,
        reflected: false,
        sprite: 'fx_orb_cyan',
        life: 1.6,
      });
      this.spawnVfx(cx, cy, 60, 'fx_sparkles_blue', 0.2);
      return;
    }

    // Melee slash VFX
    this.spawnVfx(cx + dir * 18, cy, cfg.range * 1.15, cfg.fx, 0.22, p.facingLeft);

    // Hitbox check against enemies
    const hitLeft = p.facingLeft ? p.x - cfg.range : p.x + p.w * 0.4;
    const hitRight = p.facingLeft ? p.x + p.w * 0.6 : p.x + p.w + cfg.range;
    const hitTop = p.y - 24;
    const hitBottom = p.y + p.h + 16;

    for (const e of this.enemies) {
      if (e.dead || e.state === 'vanish') continue;
      const overlaps =
        e.x + e.w > hitLeft && e.x < hitRight && e.y + e.h > hitTop && e.y < hitBottom;
      if (overlaps) {
        const isCrit = e.state === 'stunned';
        const dmg = isCrit ? cfg.damage * 2 : cfg.damage;
        this.damageEnemy(e, dmg, isCrit);
        if (this.activeWeapon === 'sunblade') {
          this.spawnVfx(e.x + e.w / 2, e.y + e.h / 2, 84, 'fx_sparks_orange', 0.3);
        }
      }
    }
  }

  private damageEnemy(e: Enemy, dmg: number, isCrit: boolean) {
    e.hp = Math.max(0, e.hp - dmg);
    e.hurtTimer = 0.2;
    this.hitstopTimer = isCrit ? 0.065 : 0.035;
    this.triggerShake(isCrit ? 9 : 4, 0.16);
    audioManager.playSfx('hit_impact');

    this.spawnVfx(
      e.x + e.w / 2,
      e.y + e.h / 2,
      isCrit ? 110 : 72,
      isCrit ? 'fx_burst_gold' : 'fx_burst_red',
      0.28
    );
    this.texts.push({
      x: e.x + e.w / 2,
      y: e.y - 10,
      text: isCrit ? `CRIT ${dmg}!` : `${dmg}`,
      color: isCrit ? '#fbbf24' : '#f8fafc',
      life: 0.75,
    });

    if (e.hp <= 0) {
      e.dead = true;
      audioManager.playSfx('enemy_defeat');
      this.spawnVfx(e.x + e.w / 2, e.y + e.h / 2, 135, 'fx_smoke_purple', 0.55, false, 40);
      this.onEnemyDefeated(e);
    }

    this.emitHud();
  }

  private onEnemyDefeated(e: Enemy) {
    const alive = this.enemies.some((en) => !en.dead);
    if (alive) return;

    if (this.wing === 'farmlands' && !this.sealsCollected[0]) {
      this.dropSeal(0, e.x + e.w / 2, 'ui_gem_amber');
    } else if (this.wing === 'grove' && !this.sealsCollected[1]) {
      this.dropSeal(1, e.x + e.w / 2, 'ui_gem_green');
    } else if (this.wing === 'foundry' && !this.sealsCollected[2]) {
      this.dropSeal(2, e.x + e.w / 2, 'ui_gem_blue');
    } else if (this.wing === 'throne') {
      audioManager.playSfx('crystal_shatter');
      this.spawnVfx(640, GROUND_Y - 90, 190, 'fx_burst_gold', 0.75, false, 60);
      this.ended = true;
      window.setTimeout(() => this.callbacks.onEndingTrigger(), 750);
    } else {
      this.portal.unlocked = true;
      audioManager.playSfx('portal_open');
    }
  }

  private dropSeal(index: 0 | 1 | 2, x: number, sprite: SpriteKey) {
    audioManager.playSfx('seal_unlock');
    this.pickups.push({
      id: `seal_${index}`,
      kind: 'seal',
      sealIndex: index,
      x: Math.max(140, Math.min(WORLD_WIDTH - 220, x)),
      y: GROUND_Y - 56,
      sprite,
      collected: false,
      bobOffset: 0,
    });
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    const pCenterX = p.x + p.w / 2;

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      e.stateTimer = Math.max(0, e.stateTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const eCenterX = e.x + e.w / 2;
      const dx = pCenterX - eCenterX;
      const dist = Math.abs(dx);

          if (e.stateTimer <= 0 || e.x <= 32 || e.x + e.w >= WORLD_WIDTH - 32) {
            e.state = 'idle';
            e.stateTimer = 0.75;
            e.attackCooldown = 1.6;
            e.vx = 0;
          }
        } else {
          e.facingLeft = dx < 0;
          if (dist < 480 && e.attackCooldown <= 0) {
            e.state = 'charge';
            e.stateTimer = 0.95;
            audioManager.playSfx('boar_grunt');
            audioManager.playSfx('boar_charge', { volume: 0.75 });
          } else if (dist > 140) {
            e.state = 'run';
            e.vx = (e.facingLeft ? -1 : 1) * (e.kind === 'alpha_boar' ? 145 : 120);
          } else {
            e.state = 'idle';
            e.vx = 0;
          }
        }
      } else if (e.kind === 'witch') {
        e.facingLeft = dx < 0;
        if (e.state === 'vanish') {
          if (e.stateTimer <= 0) {
            e.x = pCenterX > WORLD_WIDTH / 2 ? 190 : WORLD_WIDTH - 280;
            e.y = GROUND_Y - e.h;
            e.state = 'idle';
            e.stateTimer = 0.5;
            this.spawnVfx(e.x + e.w / 2, e.y + e.h / 2, 120, 'fx_smoke_purple', 0.4);
          }
        } else if (e.state === 'cast') {
          if (e.stateTimer <= 0) {
            e.state = 'idle';
            e.attackCooldown = e.isBoss ? 1.7 : 2.2;
          }
        } else if (dist < 170 && e.stateTimer <= 0) {
          e.state = 'vanish';
          e.stateTimer = 0.65;
          audioManager.playSfx('witch_vanish');
          this.spawnVfx(e.x + e.w / 2, e.y + e.h / 2, 120, 'fx_smoke_purple', 0.45);
        } else if (e.attackCooldown <= 0) {
          e.state = 'cast';
          e.stateTimer = 0.5;
          audioManager.playSfx('witch_cast');
          this.spawnVfx(e.x + e.w / 2, e.y + e.h / 2, 125, 'fx_ring_dark_flame', 0.4);

          const dir = e.facingLeft ? -1 : 1;
          this.projectiles.push({
            x: e.x + e.w / 2 + dir * 32,
            y: e.y + e.h * 0.45,
            vx: dir * (e.isBoss ? 410 : 340),
            vy: 0,
            radius: 22,
            damage: 1,
            fromPlayer: false,
            reflected: false,
            sprite: 'fx_orb_purple',
            life: 3.2,
          });
        }
      }

      e.x = Math.max(24, Math.min(WORLD_WIDTH - e.w - 24, e.x + e.vx * dt));
      e.y = GROUND_Y - e.h;

      // Contact collision with player
      if (e.state !== 'vanish' && e.state !== 'stunned') {
        const hit =
          p.x + p.w - 10 > e.x + 8 &&
          p.x + 10 < e.x + e.w - 8 &&
          p.y + p.h - 6 > e.y + 8 &&
          p.y + 6 < e.y + e.h;
        if (hit) {
          if (p.parryTimer > 0) {
            e.state = 'stunned';
            e.stateTimer = 1.65;
            e.vx = (e.x < p.x ? -1 : 1) * 260;
            p.invulnTimer = 0.45;
            this.hitstopTimer = 0.08;
            this.triggerShake(8, 0.2);
            audioManager.playSfx('parry_clang');
            this.spawnVfx(p.x + p.w / 2, p.y + p.h / 2, 125, 'fx_burst_gold', 0.35);
            this.texts.push({
              x: e.x + e.w / 2,
              y: e.y - 16,
              text: 'PARRIED!',
              color: '#fbbf24',
              life: 0.85,
            });
          } else {
            this.damagePlayer(1);
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    const p = this.player;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      if (proj.life <= 0 || proj.x < -40 || proj.x > WORLD_WIDTH + 40) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.fromPlayer) {
        for (const e of this.enemies) {
          if (e.dead || e.state === 'vanish') continue;
          const hit =
            proj.x + proj.radius > e.x &&
            proj.x - proj.radius < e.x + e.w &&
            proj.y + proj.radius > e.y &&
            proj.y - proj.radius < e.y + e.h;
          if (hit) {
            this.damageEnemy(e, proj.damage, proj.reflected);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      } else {
        const hitPlayer =
          proj.x + proj.radius > p.x &&
          proj.x - proj.radius < p.x + p.w &&
          proj.y + proj.radius > p.y &&
          proj.y - proj.radius < p.y + p.h;
        if (hitPlayer) {
          if (p.parryTimer > 0) {
            // Soul-Reflect!
            proj.fromPlayer = true;
            proj.reflected = true;
            proj.vx = -proj.vx * 1.65;
            proj.damage = 44;
            proj.sprite = 'fx_orb_gold';
            proj.life = 2.2;
            audioManager.playSfx('reflect_ping');
            this.hitstopTimer = 0.06;
            this.spawnVfx(proj.x, proj.y, 100, 'fx_burst_gold', 0.3);
            this.texts.push({
              x: proj.x,
              y: proj.y - 18,
              text: 'SOUL REFLECT!',
              color: '#38bdf8',
              life: 0.85,
            });
          } else if (p.invulnTimer <= 0) {
            this.damagePlayer(1);
            this.projectiles.splice(i, 1);
          }
        }
      }
    }
  }

  private damagePlayer(amount: number) {
    const p = this.player;
    if (p.invulnTimer > 0 || this.ended) return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 1.05;
    p.hurtTimer = 0.32;
    this.hitstopTimer = 0.05;
    this.triggerShake(10, 0.22);
    audioManager.playSfx('ghost_hurt');
    this.spawnVfx(p.x + p.w / 2, p.y + p.h / 2, 95, 'fx_burst_red', 0.3);
    this.emitHud();

    if (p.hp <= 0) {
      this.ended = true;
      audioManager.playSfx('gameover');
      this.callbacks.onGameOver();
    }
  }

  private updatePickupsAndPortal(dt: number) {
    const p = this.player;

    for (const item of this.pickups) {
      if (item.collected) continue;
      item.bobOffset += dt * 3.5;
      const dist = Math.hypot(p.x + p.w / 2 - item.x, p.y + p.h / 2 - item.y);
      if (dist < 58) {
        item.collected = true;
        if (item.kind === 'feather') {
          this.relics.windStride = true;
          audioManager.playSfx('relic_pickup');
          this.texts.push({ x: item.x, y: item.y - 20, text: 'WIND STRIDE!', color: '#67e8f9', life: 1.2 });
        } else if (item.kind === 'heart') {
          this.relics.goldenHeart = true;
          this.player.maxHp = 6;
          this.player.hp = 6;
          audioManager.playSfx('heart_heal');
          this.texts.push({ x: item.x, y: item.y - 20, text: 'GOLDEN HEART +1 HP', color: '#fbbf24', life: 1.2 });
        } else if (item.kind === 'seal' && item.sealIndex !== undefined) {
          this.sealsCollected[item.sealIndex] = true;
          this.portal.unlocked = true;
          audioManager.playSfx('portal_open');
          this.spawnVfx(item.x, item.y, 130, 'fx_burst_gold', 0.45);
          this.texts.push({ x: item.x, y: item.y - 24, text: 'CRYSTAL SEAL CLAIMED!', color: '#fbbf24', life: 1.4 });
        }
        this.emitHud();
      }
    }
    
    // Portal transition
    if (this.wing !== 'throne' && this.portal.unlocked) {
      const inPortal =
        p.x + p.w > this.portal.x + 20 &&
        p.x < this.portal.x + this.portal.w - 20 &&
        p.y + p.h > this.portal.y + 20;
      if (inPortal) {
        audioManager.playSfx('portal_open');
        this.loadWing(this.getNextWing());
      }
    }
  }

  private getNextWing(): WingId {
    if (this.wing === 'sanctuary') {
      if (!this.sealsCollected[0]) return 'farmlands';
      if (!this.sealsCollected[1]) return 'grove';
      if (!this.sealsCollected[2]) return 'foundry';
      return 'throne';
    }
    return 'sanctuary';
  }

  private updateVfx(dt: number) {
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      this.vfx[i].life -= dt;
      if (this.vfx[i].life <= 0) this.vfx.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      this.texts[i].y -= 36 * dt;
      this.texts[i].life -= dt;
      if (this.texts[i].life <= 0) this.texts.splice(i, 1);
    }
  }

  private spawnVfx(
    x: number,
    y: number,
    size: number,
    sprite: SpriteKey,
    duration: number,
    flipX = false,
    grow = 0
  ) {
    this.vfx.push({ x, y, size, sprite, life: duration, maxLife: duration, flipX, grow });
  }

  private triggerShake(intensity: number, duration: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
            }

  private emitHud() {
    const activeBoss = this.enemies.find((e) => e.isBoss && !e.dead) ?? null;
    this.callbacks.onHudChange({
      wing: this.wing,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      dashCharge: Math.round(this.player.dashCharge),
      activeWeapon: this.activeWeapon,
      sealsCollected: [...this.sealsCollected] as [boolean, boolean, boolean],
      relics: { ...this.relics },
      boss: activeBoss
        ? { active: true, name: activeBoss.name, hp: activeBoss.hp, maxHp: activeBoss.maxHp }
        : null,
    });
  }

  // === RENDER ===
  render(ctx: CanvasRenderingContext2D) {
    const theme = WING_THEMES[this.wing];

    ctx.save();
    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    // 1. Atmospheric Gothic Sky + Moon/Eclipse
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Moon / Eclipse glow
    const moonX = this.wing === 'throne' ? WORLD_WIDTH / 2 : 960;
    const moonY = 160;
    const glow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 210);
    glow.addColorStop(0, `${theme.moonColor}66`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(moonX - 220, moonY - 220, 440, 440);

    ctx.beginPath();
    ctx.arc(moonX, moonY, this.wing === 'throne' ? 62 : 44, 0, Math.PI * 2);
    ctx.fillStyle = this.wing === 'throne' ? '#090314' : theme.moonColor;
    ctx.fill();
    if (this.wing === 'throne') {
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#c084fc';
      ctx.stroke();
      }
        // Distant gothic arches silhouette
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let x = 40; x < WORLD_WIDTH; x += 220) {
      ctx.fillRect(x, 290, 36, GROUND_Y - 290);
      ctx.beginPath();
      ctx.arc(x + 110, 310, 92, Math.PI, 0);
      ctx.lineWidth = 22;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.stroke();
    }

    // Floating ambient particles
    ctx.fillStyle = theme.particleColor;
    for (const pt of this.particles) {
      ctx.globalAlpha = pt.alpha;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. Ground tiles
    const tile = 96;
    for (let x = 0; x < WORLD_WIDTH; x += tile) {
      safeDrawSprite(ctx, theme.groundTile, x, GROUND_Y, tile, tile);
    }

    // 3. Platforms
    for (const plat of this.platforms) {
      safeDrawSprite(ctx, plat.sprite, plat.x, plat.y, plat.w, plat.h);
    }

    // 4. Props
    for (const prop of this.props) {
      drawSpriteFitted(ctx, prop.sprite, prop.x, prop.y, prop.h);
    }

    // Throne room stasis hero
    if (this.wing === 'throne') {
      drawSpriteFitted(ctx, 'chars_hero_down', 640, GROUND_Y - 12, 82);
      if (!this.ended) {
        drawSpriteFitted(ctx, 'fx_ring_gold_rune', 640, GROUND_Y + 6, 130, { alpha: 0.55 });
      }
    }

    // 5. Portal / Locked Iron Door
    if (this.wing !== 'throne') {
      const portalSprite: SpriteKey = this.portal.unlocked ? 'env_portal_cyan' : 'env_door_iron';
      drawSpriteFitted(ctx, portalSprite, this.portal.x + this.portal.w / 2, GROUND_Y, 178);
    }

    // 6. Pickups
    for (const item of this.pickups) {
      if (item.collected) continue;
      const bob = Math.sin(item.bobOffset) * 8;
      drawSpriteFitted(ctx, item.sprite, item.x, item.y + 28 + bob, 54);
    }

    // 7. Enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      const key = this.getEnemySprite(e);
      const alpha = e.state === 'vanish' ? 0.35 : 1;
      drawSpriteFitted(ctx, key, e.x + e.w / 2, e.y + e.h, e.h, {
        flipX: !e.facingLeft,
        alpha,
      });

      // Small non-boss HP bar
      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = 64;
        const bx = e.x + e.w / 2 - bw / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(bx, e.y - 12, bw, 6);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(bx + 1, e.y - 11, (bw - 2) * (e.hp / e.maxHp), 4);
      }
    }

    // 8. Ghost Hero
    const p = this.player;
    const hover = p.onGround ? Math.sin(p.bobTime) * 4 : 0;
    const ghostKey: SpriteKey =
      p.hurtTimer > 0
        ? 'chars_ghost_hurt'
        : p.dashTimer > 0
          ? 'chars_ghost_dash'
          : p.attackTimer > 0
            ? 'chars_ghost_attack'
            : 'chars_ghost_idle';

    const blinkAlpha = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0 ? 0.5 : 1;
    drawSpriteFitted(ctx, ghostKey, p.x + p.w / 2, p.y + p.h + hover, p.h + 12, {
      flipX: p.facingLeft,
      alpha: blinkAlpha,
    });

    if (p.parryTimer > 0) {
      drawSpriteFitted(ctx, 'fx_ring_gold_rune', p.x + p.w / 2, p.y + p.h + 12, 124, { alpha: 0.85 });
    }

    // 9. Projectiles
    for (const proj of this.projectiles) {
      drawSpriteFitted(ctx, proj.sprite, proj.x, proj.y + proj.radius, proj.radius * 2.4);
    }

    // 10. Combat VFX
    for (const fx of this.vfx) {
      const progress = 1 - fx.life / fx.maxLife;
      const size = fx.size + (fx.grow ?? 0) * progress;
      drawSpriteFitted(ctx, fx.sprite, fx.x, fx.y + size / 2, size, {
        flipX: fx.flipX,
        alpha: Math.max(0, fx.life / fx.maxLife),
      });
    }

    // 11. Floating Damage / Status Texts
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 1.5);
      ctx.fillStyle = '#000000';
      ctx.fillText(t.text, t.x + 2, t.y + 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private getEnemySprite(e: Enemy): SpriteKey {
    if (e.kind === 'witch') {
      if (e.hurtTimer > 0) return 'chars_witch_hurt';
      if (e.state === 'vanish') return 'chars_witch_vanish';
      if (e.state === 'cast') return 'chars_witch_cast';
      return 'chars_witch_idle';
    }
    if (e.state === 'stunned') return 'chars_boar_stunned';
    if (e.state === 'charge') return 'chars_boar_charge';
    if (e.state === 'run') return 'chars_boar_run';
    return 'chars_boar_idle';
  }
}

/**
 * Draws a sprite anchored at (centerX, bottomY) preserving its true aspect ratio
 * so non-square PNGs never look stretched or squashed.
 */
function drawSpriteFitted(
  ctx: CanvasRenderingContext2D,
  key: SpriteKey,
  centerX: number,
  bottomY: number,
  targetHeight: number,
  options?: { flipX?: boolean; alpha?: number }
) {
  const entry = getSprite(key);
  let width = targetHeight;
  if (entry && entry.image.naturalWidth > 0 && entry.image.naturalHeight > 0) {
    width = targetHeight * (entry.image.naturalWidth / entry.image.naturalHeight);
  }
  safeDrawSprite(ctx, key, centerX - width / 2, bottomY - targetHeight, width, targetHeight, options);
      }
