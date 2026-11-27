import React, { useState } from 'react';
import { audioManager } from '../engine/audioManager';
import type { HudSnapshot, MobileInputState, WeaponId, WingId } from '../types/game';

interface MedievalHUDProps {
  hud: HudSnapshot;
  inputRef: React.MutableRefObject<MobileInputState>;
  onStartGame: (wing?: WingId) => void;
  onStartCutscene: () => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onChooseEnding: (choice: 'reclaim' | 'absorb') => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleInspector?: () => void;
}

const WEAPONS: { id: WeaponId; label: string; keyNum: string; icon: string; isSunblade?: boolean }[] = [
  { id: 'sword', label: 'Blade', keyNum: '1', icon: './assets/ui/ui_weapon_sword.png' },
  { id: 'scythe', label: 'Scythe', keyNum: '2', icon: './assets/ui/ui_weapon_scythe.png' },
  { id: 'trident', label: 'Trident', keyNum: '3', icon: './assets/ui/ui_weapon_trident.png' },
  { id: 'staff', label: 'Staff', keyNum: '4', icon: './assets/ui/ui_weapon_staff.png' },
  { id: 'sunblade', label: 'Sunblade', keyNum: '5', icon: './assets/ui/ui_weapon_sword.png', isSunblade: true },
];

const WING_LABELS: Record<WingId, string> = {
  sanctuary: 'Castle Sanctuary',
  farmlands: 'Wing I: Farmlands',
  grove: 'Wing II: Whispering Grove',
  foundry: 'Wing III: Obsidian Foundry',
  throne: 'Grand Eclipse Gate',
};

const SEAL_ICONS = [
  { src: './assets/ui/ui_gem_amber.png', label: 'Farmlands Seal' },
  { src: './assets/ui/ui_gem_green.png', label: 'Grove Seal' },
  { src: './assets/ui/ui_gem_blue.png', label: 'Foundry Seal' },
];

export const MedievalHUD: React.FC<MedievalHUDProps> = ({
  hud,
  inputRef,
  onStartGame,
  onStartCutscene,
  onSelectWeapon,
  onChooseEnding,
  onRestart,
  onReturnTitle,
  onToggleInspector,
}) => {
  const [muted, setMuted] = useState(() => audioManager.getState().muted);
  const [showHelp, setShowHelp] = useState(false);
  const [showWarp, setShowWarp] = useState(false);

  const toggleMute = () => {
    const next = audioManager.toggleMute();
    setMuted(next);
    if (!next) audioManager.playSfx('ui_click');
  };

  const bindTouch = (
    key: keyof MobileInputState,
    sfx?: 'sword_swing' | 'ghost_dash' | 'parry_clang'
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      inputRef.current[key] = true;
      if (sfx) audioManager.playSfx(sfx);
    },
    onPointerUp: () => {
      inputRef.current[key] = false;
    },
    onPointerLeave: () => {
      inputRef.current[key] = false;
    },
    onPointerCancel: () => {
      inputRef.current[key] = false;
    },
  });

  // === 1. TITLE SCREEN ===
  if (hud.screen === 'title') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-black/90 p-4 text-amber-100 select-none">
        {/* Top-right discreet audio & debug */}
        <div className="fixed top-3 right-3 flex items-center gap-2">
          <button
            onClick={toggleMute}
            className="rounded border border-amber-500/40 bg-slate-950/80 px-2.5 py-1 text-xs font-serif text-amber-200 active:scale-95"
          >
            {muted ? 'Audio: OFF' : 'Audio: ON'}
          </button>
          {onToggleInspector && (
            <button
              onClick={onToggleInspector}
              className="rounded border border-slate-600/50 bg-slate-950/70 px-2 py-1 text-[10px] font-mono text-slate-400 active:scale-95"
            >
              F2
            </button>
          )}
        </div>

        {/* Main Gothic Title Panel */}
        <div className="relative flex w-full max-w-md flex-col items-center px-8 py-7 text-center">
          <img
            src="./assets/ui/ui_panel_dark.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-fill opacity-95 drop-shadow-[0_12px_30px_rgba(0,0,0,0.9)]"
          />

          <div className="relative z-10 flex flex-col items-center">
            <img
              src="./assets/chars/chars_ghost_idle.png"
              alt="Ghost Hero"
              className="mb-1 h-20 w-20 object-contain drop-shadow-[0_0_16px_rgba(56,189,248,0.65)]"
            />
            <h1 className="font-serif text-3xl font-bold tracking-widest text-amber-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] sm:text-4xl">
              LITTLE GHOSTREACH
            </h1>
            <p className="mt-1 mb-5 text-xs tracking-[0.22em] text-cyan-300/80 uppercase">
              Reclaim Your Mortal Vessel
            </p>

            {/* Play Button */}
            <GothicPlateButton
              variant="gold"
              label="BEGIN JOURNEY"
              onClick={() => {
                audioManager.playSfx('ui_click');
                onStartCutscene();
              }}
            />

            <div className="mt-2.5 flex w-full justify-center gap-2">
              <GothicPlateButton
                variant="stone"
                label={showWarp ? 'HIDE WARP' : 'WING WARP'}
                compact
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  setShowWarp((v) => !v);
                }}
              />
              <GothicPlateButton
                variant="stone"
                label="HOW TO PLAY"
                compact
                onClick={() => {
                  audioManager.playSfx('ui_scroll');
                  setShowHelp(true);
                }}
              />
            </div>

            {showWarp && (
              <div className="mt-3 grid w-full grid-cols-2 gap-1.5 rounded border border-amber-500/30 bg-black/60 p-2">
                {(Object.keys(WING_LABELS) as WingId[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => {
                      audioManager.playSfx('portal_open');
                      onStartGame(w);
                    }}
                    className="rounded border border-cyan-500/30 bg-slate-900/85 px-2 py-1.5 text-[11px] font-serif text-cyan-200 hover:border-amber-400/60 active:scale-95"
                  >
                    {WING_LABELS[w]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {showHelp && <HowToPlayScroll onClose={() => setShowHelp(false)} />}
      </div>
    );
  }

  // === 2. INTRO CUTSCENE ===
  if (hud.screen === 'cutscene') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/85 p-4 select-none">
        <div className="relative flex w-full max-w-lg flex-col items-center px-10 py-9 text-center text-stone-900">
          <img
            src="./assets/ui/ui_scroll.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_12px_32px_rgba(0,0,0,0.9)]"
          />
          <div className="relative z-10 flex flex-col items-center">
            <h2 className="mb-2 font-serif text-xl font-bold tracking-wider text-amber-950">
              THE ECLIPSE CURSE
            </h2>
            <p className="mb-5 max-w-sm font-serif text-sm leading-relaxed text-stone-800">
              Under the Violet Eclipse, Seraphina tore your spirit from your mortal body and sealed
              it behind three cursed wings. Shatter the three Crystal Seals—and decide what becomes
              of the curse.
            </p>
            <GothicPlateButton
              variant="gold"
              label="ENTER SANCTUARY"
              onClick={() => {
                audioManager.playSfx('portal_open');
                onStartGame('sanctuary');
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // === 3. DUAL ENDING CHOICE ===
  if (hud.screen === 'ending_choice') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4 select-none">
        <div className="relative flex w-full max-w-lg flex-col items-center px-9 py-8 text-center text-amber-100">
          <img
            src="./assets/ui/ui_panel_dark.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-fill"
          />
          <div className="relative z-10 flex flex-col items-center">
            <h2 className="font-serif text-2xl font-bold tracking-wider text-amber-200">
              THE CRYSTAL STASIS SHATTERS
            </h2>
            <p className="mt-2 mb-5 max-w-sm font-serif text-xs leading-relaxed text-slate-300">
              Your mortal vessel lies before you, while the Violet Eclipse pulses above. Choose your
              fate.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <GothicPlateButton
                variant="gold"
                label="RECLAIM BODY"
                compact
                onClick={() => {
                  audioManager.playSfx('victory');
                  onChooseEnding('reclaim');
                }}
              />
              <GothicPlateButton
                variant="stone"
                label="ABSORB CURSE"
                compact
                onClick={() => {
                  audioManager.playSfx('seal_unlock');
                  onChooseEnding('absorb');
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 4. VICTORY / GAME OVER ===
  if (hud.screen === 'victory' || hud.screen === 'gameover') {
    const isVictory = hud.screen === 'victory';
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-4 select-none">
        <div className="relative flex w-full max-w-md flex-col items-center px-9 py-8 text-center text-amber-100">
          <img
            src="./assets/ui/ui_panel_dark.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-fill"
          />
          <div className="relative z-10 flex flex-col items-center">
            {isVictory && (
              <img
                src="./assets/chars/chars_hero_victory.png"
                alt="Victory"
                className="mb-2 h-20 w-20 object-contain drop-shadow-[0_0_16px_rgba(251,191,36,0.6)]"
              />
            )}
            <h2
              className={`font-serif text-3xl font-bold tracking-widest ${
                isVictory ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              {isVictory ? 'VESSEL RECLAIMED' : 'SPIRIT SHATTERED'}
            </h2>
            <p className="mt-1 mb-5 text-xs text-slate-300">
              {isVictory
                ? 'The curse fades over Ghostreach.'
                : 'Your spirit drifts back toward the Sanctuary.'}
            </p>
            <div className="flex gap-2.5">
              <GothicPlateButton
                variant="gold"
                label={isVictory ? 'PLAY AGAIN' : 'RISE AGAIN'}
                compact
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  onRestart();
                }}
              />
              <GothicPlateButton
                variant="stone"
                label="TITLE"
                compact
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  onReturnTitle();
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === 5. ACTIVE IN-GAME HUD ===
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4 select-none">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Crown Portrait + Hearts + Dash Gauge + Relics */}
        <div className="flex items-start gap-2">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16">
            <img
              src="./assets/chars/chars_ghost_idle.png"
              alt="Hero"
              className="h-10 w-10 object-contain"
            />
            <img
              src="./assets/ui/ui_frame_crown.png"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
          </div>

          <div className="flex flex-col gap-1 pt-0.5">
            {/* Hearts */}
            <div className="flex items-center gap-0.5">
              {Array.from({ length: hud.maxHp }).map((_, i) => (
                <img
                  key={i}
                  src={i < hud.hp ? './assets/ui/ui_heart_full.png' : './assets/ui/ui_heart_empty.png'}
                  alt=""
                  className="h-5 w-5 object-contain drop-shadow sm:h-6 sm:w-6"
                />
              ))}
            </div>

            {/* Ghost Dash Gauge */}
            <div className="relative h-4 w-28 sm:w-36">
              <div className="absolute inset-y-1 left-1.5 right-1.5 overflow-hidden rounded-full bg-slate-950/90">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-100"
                  style={{ width: `${Math.max(0, Math.min(100, hud.dashCharge))}%` }}
                />
              </div>
              <img
                src="./assets/ui/ui_bar_small_under_crown.png"
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
              />
            </div>

            {/* Relics */}
            {(hud.relics.windStride || hud.relics.goldenHeart) && (
              <div className="flex items-center gap-1 pt-0.5">
                {hud.relics.windStride && (
                  <img
                    src="./assets/env/env_pickup_feather.png"
                    alt="Wind Stride"
                    title="Wind Stride Relic"
                    className="h-5 w-5 object-contain drop-shadow-[0_0_6px_rgba(56,189,248,0.7)]"
                  />
                )}
                {hud.relics.goldenHeart && (
                  <img
                    src="./assets/env/env_pickup_heart_gold.png"
                    alt="Golden Heart"
                    title="Golden Heart Relic"
                    className="h-5 w-5 object-contain drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]"
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Top-Center: Spiked Boss Health Bar */}
        {hud.boss?.active && (
          <div className="hidden max-w-md flex-1 flex-col items-center sm:flex">
            <span className="mb-0.5 font-serif text-xs font-bold tracking-widest text-amber-200 uppercase drop-shadow">
              {hud.boss.name}
            </span>
            <div className="relative h-6 w-full max-w-sm">
              <div className="absolute inset-y-1.5 left-3 right-3 overflow-hidden bg-slate-950/90">
                <div
                  className="h-full bg-gradient-to-r from-rose-800 via-red-600 to-amber-500 transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))}%`,
                  }}
                />
              </div>
              <img
                src="./assets/ui/ui_bar_spiked.png"
                alt=""
                className="pointer-events-none absolute inset-0 h-full w-full object-fill"
              />
            </div>
          </div>
        )}

        {/* Top-Right: 3 Crystal Seals + Wing + Utility Buttons */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5">
            {/* Three Crystal Seals */}
            <div className="flex items-center gap-1 rounded border border-amber-500/25 bg-slate-950/65 px-2 py-1">
              {SEAL_ICONS.map((seal, idx) => (
                <img
                  key={seal.label}
                  src={seal.src}
                  alt={seal.label}
                  className={`h-5 w-5 object-contain transition-opacity sm:h-6 sm:w-6 ${
                    hud.sealsCollected[idx]
                      ? 'opacity-100 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                      : 'opacity-25 grayscale'
                  }`}
                />
              ))}
            </div>

            <button
              onClick={toggleMute}
              className="pointer-events-auto rounded border border-amber-500/35 bg-slate-950/80 px-2 py-1 text-[11px] font-serif text-amber-200 active:scale-95"
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              onClick={() => {
                audioManager.playSfx('ui_scroll');
                setShowHelp(true);
              }}
              className="pointer-events-auto rounded border border-amber-500/35 bg-slate-950/80 px-2 py-1 text-[11px] font-serif text-amber-200 active:scale-95"
            >
              ?
            </button>
          </div>
          <span className="font-serif text-[10px] tracking-widest text-amber-200/75 uppercase drop-shadow">
            {WING_LABELS[hud.wing]}
          </span>
        </div>
      </div>

      {/* BOTTOM BAR: Mobile Touch Controls + 1-5 Weapon Hotbar */}
      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left: Movement Rings */}
        <div className="pointer-events-auto flex items-center gap-2">
          <TouchRingButton label="◀" size="lg" {...bindTouch('left')} />
          <TouchRingButton label="▶" size="lg" {...bindTouch('right')} />
        </div>

        {/* Bottom-Center: 1-5 Weapon Hotbar */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
          {WEAPONS.map((w) => {
            const active = hud.activeWeapon === w.id;
            return (
              <button
                key={w.id}
                onClick={() => {
                  audioManager.playSfx('ui_click');
                  onSelectWeapon(w.id);
                }}
                className={`relative flex h-11 w-11 items-center justify-center transition-transform active:scale-95 sm:h-13 sm:w-13 ${
                  active ? 'scale-110 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]' : 'opacity-75'
                }`}
              >
                <img
                  src="./assets/ui/ui_slot_frame.png"
                  alt=""
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                />
                <img
                  src={w.icon}
                  alt={w.label}
                  className={`relative z-10 h-7 w-7 object-contain ${
                    w.isSunblade ? 'brightness-125 sepia saturate-200 drop-shadow-[0_0_6px_#f59e0b]' : ''
                  }`}
                />
                <span className="absolute right-1 bottom-0.5 z-20 font-mono text-[9px] font-bold text-amber-200 drop-shadow">
                  {w.keyNum}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Right: Combat & Mobility Rings */}
        <div className="pointer-events-auto grid grid-cols-2 gap-1.5">
          <TouchRingButton label="PARRY" size="sm" accent="amber" {...bindTouch('parry', 'parry_clang')} />
          <TouchRingButton label="DASH" size="sm" accent="cyan" {...bindTouch('dash', 'ghost_dash')} />
          <TouchRingButton label="JUMP" size="sm" {...bindTouch('jump')} />
          <TouchRingButton label="ATK" size="sm" accent="rose" {...bindTouch('attack', 'sword_swing')} />
        </div>
      </div>

      {showHelp && <HowToPlayScroll onClose={() => setShowHelp(false)} />}
    </div>
  );
};

// === INTERNAL SUB-COMPONENTS ===

const GothicPlateButton: React.FC<{
  variant: 'gold' | 'stone';
  label: string;
  compact?: boolean;
  onClick: () => void;
}> = ({ variant, label, compact = false, onClick }) => (
  <button
    onClick={onClick}
    className={`relative flex items-center justify-center font-serif font-bold tracking-wider transition-transform active:scale-95 ${
      compact ? 'h-10 min-w-[120px] px-4 text-xs' : 'h-12 min-w-[210px] px-6 text-sm'
    } ${variant === 'gold' ? 'text-amber-950' : 'text-amber-100'}`}
  >
    <img
      src={variant === 'gold' ? './assets/ui/ui_plate_gold.png' : './assets/ui/ui_plate_stone.png'}
      alt=""
      className="pointer-events-none absolute inset-0 h-full w-full object-fill"
    />
    <span className="relative z-10 drop-shadow-sm">{label}</span>
  </button>
);

const TouchRingButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    label: string;
    size: 'sm' | 'lg';
    accent?: 'cyan' | 'amber' | 'rose';
  }
> = ({ label, size, accent, ...rest }) => {
  const accentText =
    accent === 'cyan'
      ? 'text-cyan-200'
      : accent === 'amber'
        ? 'text-amber-200'
        : accent === 'rose'
          ? 'text-rose-200'
          : 'text-slate-100';

  return (
    <button
      {...rest}
      className={`relative flex items-center justify-center transition-transform active:scale-90 ${
        size === 'lg' ? 'h-14 w-14 text-base' : 'h-12 w-12 text-[10px]'
      }`}
    >
      <img
        src="./assets/ui/ui_ring_bronze.png"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]"
      />
      <span className={`relative z-10 font-serif font-bold tracking-wider ${accentText}`}>
        {label}
      </span>
    </button>
  );
};

const HowToPlayScroll: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
    <div className="relative flex w-full max-w-md flex-col items-center px-9 py-8 text-stone-900">
      <img
        src="./assets/ui/ui_scroll.png"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-fill"
      />
      <div className="relative z-10 flex w-full flex-col items-center text-center">
        <h3 className="mb-3 font-serif text-lg font-bold tracking-wider text-amber-950">
          CONTROLS & COMBAT
        </h3>
        <ul className="mb-4 space-y-1.5 text-left font-serif text-xs text-stone-800">
          <li>• <b>Move / Jump:</b> A / D + Space (or Bronze Rings)</li>
          <li>• <b>Attack:</b> J (switches slash with Weapons 1–5)</li>
          <li>• <b>Ghost Dash:</b> Shift (pass through dark orbs)</li>
          <li>• <b>Golden Parry:</b> K (reflects projectiles for 2x CRIT)</li>
        </ul>
        <GothicPlateButton
          variant="stone"
          label="CLOSE"
          compact
          onClick={() => {
            audioManager.playSfx('ui_click');
            onClose();
          }}
        />
      </div>
    </div>
  </div>
); 
