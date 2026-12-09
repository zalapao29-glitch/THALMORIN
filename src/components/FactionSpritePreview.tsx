import { useEffect, useRef, useState } from 'react';
import {
  getCitySprite,
  getSpriteDimensions,
  getUnitSprite,
  isSpriteReady,
  onSpriteAssetsReady,
} from '../game/spriteLoader';
import { FactionId } from '../game/types';

interface FactionSpritePreviewProps {
  factionId: FactionId;
  glowColor: string;
  softColor: string;
  size?: number;
}

export function FactionSpritePreview({
  factionId,
  glowColor,
  softColor,
  size = 52,
}: FactionSpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spriteTick, setSpriteTick] = useState(0);

  useEffect(() => {
    return onSpriteAssetsReady(() => {
      setSpriteTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Subtle radial faction glow inside the preview frame
    const bg = ctx.createRadialGradient(size / 2, size * 0.56, 2, size / 2, size * 0.56, size * 0.55);
    bg.addColorStop(0, softColor);
    bg.addColorStop(1, 'rgba(9, 11, 15, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Prefer the uploaded Era 1 melee hero sprite, falling back to the faction city sprite
    const unitSprite = getUnitSprite(factionId, 1, 'melee', false);
    const citySprite = getCitySprite(factionId);
    const sprite = isSpriteReady(unitSprite)
      ? unitSprite
      : isSpriteReady(citySprite)
      ? citySprite
      : null;
    if (!sprite) return;

    const { width: natW, height: natH } = getSpriteDimensions(sprite);
    const maxDim = size * 0.84;
    const aspect = natW / Math.max(1, natH);

    let drawW = maxDim;
    let drawH = drawW / Math.max(0.1, aspect);
    if (drawH > maxDim) {
      drawH = maxDim;
      drawW = drawH * aspect;
    }

    const drawX = (size - drawW) / 2;
    const drawY = (size - drawH) / 2;

    try {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sprite, drawX, drawY, drawW, drawH);
      ctx.restore();
    } catch {
      ctx.restore();
    }
  }, [factionId, glowColor, softColor, size, spriteTick]);

  return (
    <div
      className="shrink-0 rounded-xs bg-[#0b0e14] border border-[#594726] flex items-center justify-center overflow-hidden"
      style={{
        width: size,
        height: size,
        boxShadow: `inset 0 0 10px rgba(0, 0, 0, 0.75), 0 0 10px ${softColor}`,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block"
      />
    </div>
  );
}
