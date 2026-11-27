import React, { useEffect, useRef } from 'react';
import { safeDrawSprite } from '../engine/spriteLoader';
import type { MobileInputState, WingId } from '../types/game';

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

interface GameCanvasProps {
  wing: WingId;
  inputRef: React.MutableRefObject<MobileInputState>;
  paused?: boolean;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ wing, inputRef, paused = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const player = {
      x: 240,
      y: 470,
      w: 96,
      h: 96,
      speed: 320,
      facingLeft: false,
      bobTimer: 0,
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused) {
        const input = inputRef.current;
        if (input.left) {
          player.x = Math.max(40, player.x - player.speed * dt);
          player.facingLeft = true;
        }
        if (input.right) {
          player.x = Math.min(CANVAS_WIDTH - player.w - 40, player.x + player.speed * dt);
          player.facingLeft = false;
        }
        player.bobTimer += dt * 3;
      }

      ctx.fillStyle = '#0c0f1a';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const tileSize = 96;
      const groundY = CANVAS_HEIGHT - tileSize;
      for (let x = 0; x < CANVAS_WIDTH; x += tileSize) {
        safeDrawSprite(ctx, 'env_tile_stone_wall', x, groundY, tileSize, tileSize);
      }

      safeDrawSprite(ctx, 'env_torch_wall', 140, groundY - 120, 64, 96);
      safeDrawSprite(ctx, 'env_portal_cyan', 980, groundY - 190, 140, 190);

      const bobOffset = Math.sin(player.bobTimer) * 6;
      const spriteKey = inputRef.current.attack
        ? 'chars_ghost_attack'
        : inputRef.current.dash
          ? 'chars_ghost_dash'
          : 'chars_ghost_idle';

      safeDrawSprite(ctx, spriteKey, player.x, player.y + bobOffset, player.w, player.h, {
        flipX: player.facingLeft,
      });

      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = '16px monospace';
      ctx.fillText(`WING: ${wing.toUpperCase()}`, 24, 34);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [wing, inputRef, paused]);

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="max-h-full max-w-full aspect-video object-contain touch-none"
      />
    </div>
  );
};
    
