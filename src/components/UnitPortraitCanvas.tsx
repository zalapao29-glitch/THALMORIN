import { useEffect, useRef, useState } from 'react';
import { onSpriteAssetsReady } from '../game/spriteLoader';
import { Era, FactionId, UnitInstance, UnitSlot } from '../game/types';
import { drawUnitToken } from '../game/unitRenderer';

interface UnitPortraitCanvasProps {
  factionId: FactionId;
  era: Era;
  slot: UnitSlot;
  hp?: number;
  maxHp?: number;
  veterancy?: number;
  isMinion?: boolean;
  isRogue?: boolean;
  isVoid?: boolean;
  voidTier?: 'fiend' | 'dreadlord';
  size?: number;
}

export function UnitPortraitCanvas({
  factionId,
  era,
  slot,
  hp = 100,
  maxHp = 100,
  veterancy = 0,
  isMinion = false,
  isRogue = false,
  isVoid = false,
  voidTier,
  size = 56,
}: UnitPortraitCanvasProps) {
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
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const mockUnit: UnitInstance = {
      id: 'preview',
      factionId,
      isRogue,
      isVoid,
      voidTier,
      slot,
      col: 0,
      row: 0,
      hp,
      maxHp,
      attack: 10,
      defense: 10,
      range: 1,
      move: 2,
      movesLeft: 0,
      hasAttacked: true,
      kills: veterancy,
      veterancy,
      isMinion,
    };

    const portraitScale = slot === 'unique' ? size / 77 : size / 70;
    const baselineY = slot === 'unique' ? size * 0.77 : size * 0.74;
    drawUnitToken(ctx, size / 2, baselineY, mockUnit, era, false, 0, portraitScale, true);
  }, [factionId, era, slot, hp, maxHp, veterancy, isMinion, isRogue, isVoid, voidTier, size, spriteTick]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="shrink-0 rounded bg-[#0c1016] border border-[#2d3542]"
    />
  );
}
