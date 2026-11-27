import React, { useEffect, useRef, useState } from 'react';
import { initSpriteLoader, getAllSpriteStatuses } from './engine/spriteLoader';
import { audioManager } from './engine/audioManager';
import { GameCanvas } from './components/GameCanvas';
import { MedievalHUD } from './components/MedievalHUD';
import type { HudSnapshot, MobileInputState, WeaponId, WingId } from './types/game';

const INITIAL_HUD: HudSnapshot = {
  screen: 'title',
  wing: 'sanctuary',
  hp: 5,
  maxHp: 5,
  dashCharge: 100,
  activeWeapon: 'sword',
  sealsCollected: [false, false, false],
  relics: { windStride: false, goldenHeart: false },
  boss: null,
};

export default function App() {
  const [runKey, setRunKey] = useState(0);
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 68 });
  const [ready, setReady] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const inputRef = useRef<MobileInputState>({
    left: false,
    right: false,
    jump: false,
    attack: false,
    dash: false,
    parry: false,
  });

  useEffect(() => {
    audioManager.init();
    initSpriteLoader((loaded, total) => {
      setLoadProgress({ loaded, total });
    }).then(() => {
      setReady(true);
      audioManager.playAmbience('sanctuary');
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') setShowInspector((v) => !v);
      if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = true;
      if (e.key === ' ' || e.key === 'w' || e.key === 'ArrowUp') inputRef.current.jump = true;
      if (e.key === 'j') inputRef.current.attack = true;
      if (e.key === 'Shift') inputRef.current.dash = true;
      if (e.key === 'k') inputRef.current.parry = true;
      if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const order: WeaponId[] = ['sword', 'scythe', 'trident', 'staff', 'sunblade'];
        setHud((prev) => ({ ...prev, activeWeapon: order[Number(e.key) - 1] }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = false;
      if (e.key === ' ' || e.key === 'w' || e.key === 'ArrowUp') inputRef.current.jump = false;
      if (e.key === 'j') inputRef.current.attack = false;
      if (e.key === 'Shift') inputRef.current.dash = false;
      if (e.key === 'k') inputRef.current.parry = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const enterWing = (wing: WingId = 'sanctuary') => {
    const ambMap: Record<WingId, 'sanctuary' | 'farmlands' | 'grove' | 'foundry' | 'eclipse'> = {
      sanctuary: 'sanctuary',
      farmlands: 'farmlands',
      grove: 'grove',
      foundry: 'foundry',
      throne: 'eclipse',
    };
    audioManager.playAmbience(ambMap[wing]);
    setHud((prev) => ({ ...prev, screen: 'playing', wing }));
  };

  if (!ready) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0c0f1a] font-serif text-amber-200">
        <p className="mb-2 text-xl tracking-widest">LITTLE GHOSTREACH</p>
        <p className="text-xs text-cyan-300/80">
          Loading assets... {loadProgress.loaded} / {loadProgress.total}
        </p>
      </div>
    );
  }

  const statuses = showInspector ? getAllSpriteStatuses() : [];
  const failedCount = statuses.filter((s) => s.status === 'failed').length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <GameCanvas
  wing={hud.wing}
  activeWeapon={hud.activeWeapon}
  runKey={runKey}
  inputRef={inputRef}
  paused={hud.screen !== 'playing' || showInspector}
  onHudChange={(patch) => setHud((prev) => ({ ...prev, ...patch }))}
  onGameOver={() => setHud((prev) => ({ ...prev, screen: 'gameover' }))}
  onEndingTrigger={() => setHud((prev) => ({ ...prev, screen: 'ending_choice' }))}
/>

      <MedievalHUD
        hud={hud}
        inputRef={inputRef}
        onStartCutscene={() => {
          audioManager.playAmbience('eclipse');
          setHud((prev) => ({ ...prev, screen: 'cutscene' }));
        }}
        onStartGame={(wing) => enterWing(wing ?? 'sanctuary')}
        onSelectWeapon={(weapon) => setHud((prev) => ({ ...prev, activeWeapon: weapon }))}
        onChooseEnding={() => setHud((prev) => ({ ...prev, screen: 'victory' }))}
        onRestart={() => {
          setRunKey((k) => k + 1);
          setHud({ ...INITIAL_HUD, screen: 'playing', wing: hud.wing });
        }}
        onReturnTitle={() => {
          audioManager.playAmbience('sanctuary');
          setHud(INITIAL_HUD);
        }}
        onToggleInspector={() => setShowInspector((v) => !v)}
      />

      {showInspector && (
        <div className="fixed inset-4 z-50 overflow-y-auto rounded-lg border border-slate-700 bg-slate-950/95 p-4 text-xs text-slate-200">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-bold text-amber-300">
              Asset Inspector — {statuses.length - failedCount}/{statuses.length} Loaded
              {failedCount > 0 ? ` (${failedCount} Failed)` : ''}
            </span>
            <button
              onClick={() => setShowInspector(false)}
              className="rounded bg-slate-800 px-2.5 py-1 text-slate-200"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {statuses.map((item) => (
              <div
                key={item.key}
                className={`rounded border px-2 py-1 ${
                  item.status === 'loaded'
                    ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300'
                    : 'border-rose-700/60 bg-rose-950/40 text-rose-300'
                }`}
              >
                <div className="truncate font-mono">{item.key}</div>
                <div className="text-[10px] opacity-70">{item.size}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
