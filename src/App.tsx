import React, { useEffect, useRef, useState } from 'react';
import { initSpriteLoader, getAllSpriteStatuses } from './engine/spriteLoader';
import { audioManager } from './engine/audioManager';
import { GameCanvas } from './components/GameCanvas';
import type { MobileInputState, WingId } from './types/game';

export default function App() {
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 68 });
  const [ready, setReady] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [wing] = useState<WingId>('sanctuary');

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
      if (e.key === 'j' || e.key === ' ') {
        inputRef.current.attack = true;
        audioManager.playSfx('sword_swing');
      }
      if (e.key === 'Shift') {
        inputRef.current.dash = true;
        audioManager.playSfx('ghost_dash');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = false;
      if (e.key === 'j' || e.key === ' ') inputRef.current.attack = false;
      if (e.key === 'Shift') inputRef.current.dash = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const bindTouch = (key: keyof MobileInputState, sfx?: 'sword_swing' | 'ghost_dash') => ({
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

  if (!ready) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0c0f1a] text-cyan-200">
        <p className="mb-2 text-lg font-semibold tracking-wider">LITTLE GHOSTREACH</p>
        <p className="text-sm opacity-75">
          Loading assets... {loadProgress.loaded} / {loadProgress.total}
        </p>
      </div>
    );
  }

  const statuses = showInspector ? getAllSpriteStatuses() : [];
  const failedCount = statuses.filter((s) => s.status === 'failed').length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <GameCanvas wing={wing} inputRef={inputRef} paused={showInspector} />

      {/* Top-right debug / audio check */}
      <div className="fixed top-3 right-3 z-40 flex gap-2">
        <button
          onClick={() => audioManager.playSfx('sword_swing')}
          className="rounded border border-cyan-500/40 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-cyan-200"
        >
          Test SFX
        </button>
        <button
          onClick={() => setShowInspector((v) => !v)}
          className="rounded border border-amber-500/40 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-amber-200"
        >
          Assets (F2)
        </button>
      </div>

      {/* Temporary mobile smoke-test controls (will be replaced by MedievalHUD) */}
      <div className="fixed inset-x-4 bottom-4 z-30 flex items-end justify-between pointer-events-none">
        <div className="flex gap-2 pointer-events-auto">
          <button
            {...bindTouch('left')}
            className="h-14 w-14 rounded-full border border-slate-500/50 bg-slate-900/70 text-lg text-white active:bg-cyan-700/70"
          >
            ◀
          </button>
          <button
            {...bindTouch('right')}
            className="h-14 w-14 rounded-full border border-slate-500/50 bg-slate-900/70 text-lg text-white active:bg-cyan-700/70"
          >
            ▶
          </button>
        </div>

        <div className="flex gap-2 pointer-events-auto">
          <button
            {...bindTouch('dash', 'ghost_dash')}
            className="h-14 w-14 rounded-full border border-cyan-400/50 bg-slate-900/70 text-xs font-bold text-cyan-200 active:bg-cyan-700/70"
          >
            DASH
          </button>
          <button
            {...bindTouch('attack', 'sword_swing')}
            className="h-14 w-14 rounded-full border border-amber-400/50 bg-slate-900/70 text-xs font-bold text-amber-200 active:bg-amber-700/70"
          >
            ATK
          </button>
        </div>
      </div>

      {/* Asset Inspector Overlay */}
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
            
