import React, { useEffect, useRef } from 'react';
import { GhostreachEngine, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/gameState';
import type { HudSnapshot, MobileInputState, WeaponId, WingId } from '../types/game';

interface GameCanvasProps {
  wing: WingId;
  activeWeapon: WeaponId;
  runKey: number;
  inputRef: React.MutableRefObject<MobileInputState>;
  paused?: boolean;
  onHudChange: (patch: Partial<HudSnapshot>) => void;
  onGameOver: () => void;
  onEndingTrigger: () => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  wing,
  activeWeapon,
  runKey,
  inputRef,
  paused = false,
  onHudChange,
  onGameOver,
  onEndingTrigger,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GhostreachEngine | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Create engine once
  if (!engineRef.current) {
    engineRef.current = new GhostreachEngine({
      onHudChange,
      onGameOver,
      onEndingTrigger,
    });
  }

  // Keep callbacks fresh
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.callbacks = { onHudChange, onGameOver, onEndingTrigger };
    }
  }, [onHudChange, onGameOver, onEndingTrigger]);

  // Sync weapon selection from HUD
  useEffect(() => {
    engineRef.current?.setWeapon(activeWeapon);
  }, [activeWeapon]);

  // Sync wing warp or restart from HUD
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.wing !== wing || eng.ended) {
      eng.resetRun(wing);
    }
  }, [wing, runKey]);

  // 60 FPS requestAnimationFrame loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const engine = engineRef.current;
      if (engine) {
        if (!pausedRef.current) {
          engine.update(dt, inputRef.current);
        }
        engine.render(ctx);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [inputRef]);

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black select-none">
      <canvas
        ref={canvasRef}
        width={WORLD_WIDTH}
        height={WORLD_HEIGHT}
        className="max-h-full max-w-full aspect-video object-contain touch-none"
      />
    </div>
  );
};
