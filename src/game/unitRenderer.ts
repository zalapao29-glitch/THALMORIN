import { ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from './factions';
import { HEX_WIDTH } from './hexMath';
import { getSpriteDimensions, getUnitSprite, isSpriteReady } from './spriteLoader';
import { Era, FactionId, UnitBlueprint, UnitInstance } from './types';

/**
 * Renders a large 2.5D tabletop wargame miniature (or PNG sprite from src/assets/sprites/)
 * centered at ground anchor (x, y), overlapping the top edge of its hex tile for 2.5D height.
 */
export function drawUnitToken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: UnitInstance,
  era: Era,
  isSelected: boolean,
  timeMs: number,
  scale = 1.0,
  isPortrait = false
) {
  const faction = FACTIONS[unit.factionId];
  const bp: UnitBlueprint = unit.isVoid
    ? {
        slot: unit.voidTier === 'dreadlord' ? 'ranged' : 'melee',
        name: unit.voidTier === 'dreadlord' ? 'Abyssal Dreadlord' : 'Void Fiend',
        roleLabel: unit.voidTier === 'dreadlord' ? 'Abyssal Sovereign' : 'Rift Ravager',
        isRanged: unit.voidTier === 'dreadlord',
        maxHp: unit.maxHp,
        attack: unit.attack,
        defense: unit.defense,
        range: unit.range,
        move: unit.move,
        cost: 0,
        flying: unit.voidTier === 'dreadlord',
        attackVisual: unit.voidTier === 'dreadlord' ? 'fire' : 'necrotic',
        silhouette: unit.voidTier === 'dreadlord' ? 'void_dreadlord' : 'void_fiend',
      }
    : unit.isRogue
    ? {
        slot: 'melee',
        name: 'Rogue Bandit',
        roleLabel: 'Outlaw Raider',
        isRanged: false,
        maxHp: unit.maxHp,
        attack: unit.attack,
        defense: unit.defense,
        range: unit.range,
        move: unit.move,
        cost: 0,
        attackVisual: 'sword',
        silhouette: 'rogue_bandit',
      }
    : getEffectiveBlueprint(unit.factionId, era, unit.slot);
  const unitColor = unit.isVoid ? '#a855f7' : unit.isRogue ? '#dc2626' : faction.color;
  const unitGlow = unit.isVoid ? '#f0abfc' : unit.isRogue ? '#f87171' : faction.colorGlow;
  const unitSoft = unit.isVoid
    ? 'rgba(168, 85, 247, 0.42)'
    : unit.isRogue
    ? 'rgba(220, 38, 38, 0.34)'
    : faction.colorSoft;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const bob = bp.flying ? Math.sin(timeMs * 0.0042 + unit.col * 1.3 + unit.row) * 2.5 : 0;

  // 1. Subtle Grounded Drop Shadow directly beneath the unit
  ctx.save();
  const contactGrad = ctx.createRadialGradient(0, 13, 2, 0, 13, 21);
  contactGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  contactGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  contactGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = contactGrad;
  ctx.beginPath();
  ctx.ellipse(1, 13.5, 20, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Sculpted Forged-Iron Baseplate & Faction Rim Glow
  ctx.save();
  ctx.translate(0, 12);
  const discGrad = ctx.createRadialGradient(-4, -2, 2, 0, 0, 19);
  discGrad.addColorStop(
    0,
    unit.isVoid ? '#3b0764' : unit.isRogue ? '#3f1515' : bp.isUnique ? '#6b5630' : '#46505e'
  );
  discGrad.addColorStop(
    0.65,
    unit.isVoid ? '#1e0536' : unit.isRogue ? '#1e0b0b' : bp.isUnique ? '#2e2414' : '#1d232d'
  );
  discGrad.addColorStop(1, '#090b10');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18.5, 7.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isSelected ? '#f5d78e' : bp.isUnique ? '#f5d78e' : unitColor;
  ctx.lineWidth = isSelected ? 2.2 : bp.isUnique ? 1.9 : 1.5;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.ellipse(0, -0.5, 15.5, 5.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Faction Rim Backlight Aura
  ctx.save();
  ctx.translate(0, bob);
  const aura = ctx.createRadialGradient(0, -7, 3, 0, -7, bp.isUnique ? 34 : 29);
  aura.addColorStop(0, bp.isUnique ? 'rgba(245, 215, 142, 0.36)' : unitSoft);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -7, bp.isUnique ? 34 : 29, 0, Math.PI * 2);
  ctx.fill();

  // 4. Individual PNG Sprite OR Multi-Layered Illustrated Miniature
  const externalSprite =
    unit.isRogue
      ? null
      : unit.isMinion
      ? getUnitSprite(unit.factionId, 1, 'melee', false)
      : getUnitSprite(unit.factionId, era, unit.slot, bp.isRanged);

  let spriteDrawH = 0;
  let drewSprite = false;
  if (isSpriteReady(externalSprite)) {
    const { width: natW, height: natH } = getSpriteDimensions(externalSprite);
    const scaleBoost = bp.isUnique ? 1.1 : 1.0;
    const maxW = HEX_WIDTH * 0.75 * scaleBoost;
    const maxH = 64 * scaleBoost;
    const aspect = natW / Math.max(1, natH);
    let drawW = maxW;
    let drawH = drawW / Math.max(0.1, aspect);
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    try {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(externalSprite, -drawW / 2, 12 - drawH, drawW, drawH);
      ctx.restore();
      spriteDrawH = drawH;
      drewSprite = true;
    } catch {
      ctx.restore();
      spriteDrawH = 0;
      drewSprite = false;
    }
  }
  if (!drewSprite) {
    drawMiniatureArtwork(
      ctx,
      unit.factionId,
      era,
      bp,
      unitColor,
      unitGlow,
      timeMs,
      unit.isMinion,
      unit.isRogue,
      unit.isVoid,
      unit.voidTier === 'dreadlord'
    );
  }
  ctx.restore();

  if (!isPortrait) {
    const uiTopY = spriteDrawH > 0 ? Math.min(-35, 12 - spriteDrawH - 7) : -35;

    // 5. Ready-to-Act Gold Diamond
    if (unit.movesLeft > 0 || !unit.hasAttacked) {
      ctx.save();
      ctx.fillStyle = '#f2d28a';
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.1;
      const dy = uiTopY + 5.5;
      ctx.beginPath();
      ctx.moveTo(19, dy - 4.5);
      ctx.lineTo(23.5, dy);
      ctx.lineTo(19, dy + 4.5);
      ctx.lineTo(14.5, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. Veterancy Chevrons
    if (unit.veterancy > 0) {
      ctx.save();
      ctx.fillStyle = '#f5c451';
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 0.9;
      for (let v = 0; v < Math.min(3, unit.veterancy); v++) {
        const vx = -18 + v * 5.2;
        const vy = uiTopY + 7;
        ctx.beginPath();
        ctx.moveTo(vx, vy - 2.8);
        ctx.lineTo(vx + 2.2, vy + 1.8);
        ctx.lineTo(vx, vy + 0.4);
        ctx.lineTo(vx - 2.2, vy + 1.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Crisp Segmented Unit HP Bar
    const barW = 32;
    const barH = 4.6;
    const bx = -barW / 2;
    const by = uiTopY;
    const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));

    ctx.fillStyle = '#07090d';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#1b212b';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = unitColor;
    ctx.fillRect(bx, by, barW * hpRatio, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx, by, barW * hpRatio, 1.4);

    // 8. Era Roman Crest (or Star for Unique Champions / ! for Rogue Bandits / V for Void) on Baseplate Left
    ctx.fillStyle = unit.isVoid
      ? '#260742'
      : unit.isRogue
      ? '#330b0b'
      : bp.isUnique
      ? '#2b200e'
      : '#0f141c';
    ctx.strokeStyle = unit.isVoid
      ? '#c084fc'
      : unit.isRogue
      ? '#ef4444'
      : bp.isUnique
      ? '#f5d78e'
      : '#8b7039';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-16.5, 10, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = unit.isVoid
      ? '#f5d0fe'
      : unit.isRogue
      ? '#fecaca'
      : bp.isUnique
      ? '#fef08a'
      : '#f0dec0';
    ctx.font = 'bold 6.5px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const crestLabel = unit.isVoid
      ? unit.voidTier === 'dreadlord'
        ? 'Ω'
        : 'V'
      : unit.isRogue
      ? '!'
      : unit.isMinion
      ? 'M'
      : bp.isUnique
      ? '★'
      : unit.slot === 'settler'
      ? 'S'
      : unit.slot === 'builder'
      ? 'B'
      : unit.slot === 'caravan'
      ? 'C'
      : unit.slot === 'trade_ship'
      ? 'T'
      : ERA_ROMAN[era];
    ctx.fillText(crestLabel, -16.5, 10.5);

    // 9. Glowing "PROMOTE!" Badge above promotion-ready unit
    if (unit.pendingPromotionChoices && !unit.isRogue) {
      const pulse = 0.65 + 0.35 * Math.sin(timeMs * 0.008);
      const label = 'PROMOTE!';
      const pillW = 48;
      const pillH = 12.5;
      const px = -pillW / 2;
      const py = by - pillH - 4.5;
      ctx.save();
      ctx.shadowColor = `rgba(250, 204, 21, ${pulse})`;
      ctx.shadowBlur = 9;
      ctx.fillStyle = '#2d1e07';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 3);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 7.2px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, py + pillH / 2 + 0.4);
      ctx.restore();
    } else if (unit.slot === 'builder' && unit.chargesLeft !== undefined) {
      // 9b. Builder Remaining Charges Badge (e.g. 3/3) above active/selected Builder
      const chargeText = `${unit.chargesLeft}/3`;
      const pillW = 24;
      const pillH = 11.5;
      const px = -pillW / 2;
      const py = by - pillH - 3.5;
      ctx.save();
      ctx.fillStyle = isSelected ? '#271e0f' : 'rgba(12, 16, 23, 0.92)';
      ctx.strokeStyle = isSelected ? '#f5d78e' : '#c59b49';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5d78e';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chargeText, 0, py + pillH / 2 + 0.4);
      ctx.restore();
    } else if (unit.activeTradeRouteId && !unit.isRogue) {
      // 9c. Active Trade Route Badge
      const isSea = unit.slot === 'trade_ship';
      const label = 'ROUTE';
      const pillW = 34;
      const pillH = 11;
      const px = -pillW / 2;
      const py = by - pillH - 3.5;
      ctx.save();
      ctx.fillStyle = isSea ? 'rgba(10, 32, 48, 0.92)' : 'rgba(34, 24, 9, 0.92)';
      ctx.strokeStyle = isSea ? '#38bdf8' : '#f5c85a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSea ? '#7dd3fc' : '#fde68a';
      ctx.font = '700 6.8px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, py + pillH / 2 + 0.4);
      ctx.restore();
    }

    // 10. Rooted Vine Snare Indicator around baseplate
    if (unit.rooted) {
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 12, 21.5, 9.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawMiniatureArtwork(
  ctx: CanvasRenderingContext2D,
  factionId: FactionId,
  era: Era,
  bp: UnitBlueprint,
  primary: string,
  glow: string,
  timeMs: number,
  isMinion?: boolean,
  isRogue?: boolean,
  isVoid?: boolean,
  isDreadlord?: boolean
) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isVoid) {
    drawVoidDemon(ctx, Boolean(isDreadlord), timeMs);
    return;
  }

  if (isRogue) {
    drawRogueBandit(ctx, primary, glow);
    return;
  }

  if (isMinion) {
    drawSkeletonWarrior(ctx, primary, glow, true);
    return;
  }

  if (bp.silhouette === 'civilian_settler') {
    drawSettlerWagon(ctx, primary, glow);
    return;
  }
  if (bp.silhouette === 'civilian_builder') {
    drawBuilderArtisan(ctx, primary, glow);
    return;
  }
  if (bp.silhouette === 'civilian_caravan') {
    drawMerchantCaravan(ctx, primary, glow);
    return;
  }
  if (bp.silhouette === 'civilian_tradeship') {
    drawTradeShip(ctx, primary, glow, timeMs);
    return;
  }

  const sil = bp.silhouette;

  switch (factionId) {
    case 'terran':
      if (sil === 'terran_sword') drawTerranKnight(ctx, primary, glow);
      else if (sil === 'terran_bow') drawTerranLongbow(ctx, primary, glow);
      else if (sil === 'terran_musket') drawTerranMusketeer(ctx, primary, glow);
      else if (sil === 'terran_cannon') drawBrassCannon(ctx, primary, glow);
      else if (sil === 'terran_steamtank') drawSteamTank(ctx, primary, glow);
      else if (sil === 'terran_airship') drawWarZeppelin(ctx, primary, glow);
      else if (sil === 'terran_mbt') drawModernTank(ctx, primary, glow);
      else if (sil === 'terran_jet') drawStrikeJet(ctx, primary, glow);
      else if (sil === 'terran_mech') drawCyberMech(ctx, primary, glow);
      else drawRailgunWalker(ctx, primary, glow);
      break;

    case 'sylvan':
      if (sil === 'sylvan_ranger') drawSylvanArcher(ctx, primary, glow);
      else if (sil === 'sylvan_treant') drawHornedTreant(ctx, primary, glow);
      else if (sil === 'sylvan_mage') drawArcaneMage(ctx, primary, glow, false);
      else if (sil === 'sylvan_golem') drawRuneGolem(ctx, primary, glow, '#4d7c0f');
      else if (sil === 'sylvan_spellblade') drawWingedSpellblade(ctx, primary, glow);
      else if (sil === 'sylvan_prism') drawFloatingCrystal(ctx, primary, glow, timeMs);
      else if (sil === 'sylvan_archmage') drawArcaneMage(ctx, primary, glow, true);
      else if (sil === 'sylvan_phoenix') drawBlazingPhoenix(ctx, primary, glow);
      else if (sil === 'sylvan_avatar') drawAstralAvatar(ctx, primary, glow);
      else drawCrystalCitadel(ctx, primary, glow);
      break;

    case 'devourer':
      if (sil === 'hive_ravager' || sil === 'hive_beetle') drawChitinBeast(ctx, primary, glow, sil === 'hive_beetle');
      else if (sil === 'hive_spitter') drawAcidSpitter(ctx, primary, glow);
      else if (sil === 'hive_screecher') drawWingedScreecher(ctx, primary, glow);
      else if (sil === 'hive_wyrm') drawGiantSandworm(ctx, primary, glow);
      else if (sil === 'hive_mortar' || sil === 'hive_sporebeast') drawBioArtillery(ctx, primary, glow, sil === 'hive_sporebeast');
      else if (sil === 'hive_kaiju') drawBioKaiju(ctx, primary, glow);
      else if (sil === 'hive_leviathan') drawWorldLeviathan(ctx, primary, glow);
      else drawBroodQueen(ctx, primary, glow);
      break;

    case 'ironforge':
      if (sil === 'dwarf_shield' || sil === 'dwarf_runeplate') drawDwarfWarrior(ctx, primary, glow, sil === 'dwarf_runeplate');
      else if (sil === 'dwarf_axethrower') drawDwarfAxeThrower(ctx, primary, glow);
      else if (sil === 'dwarf_mortar') drawDwarfMortar(ctx, primary, glow);
      else if (sil === 'dwarf_drill') drawDrillTank(ctx, primary, glow);
      else if (sil === 'dwarf_rail') drawArmoredLocomotive(ctx, primary, glow);
      else if (sil === 'dwarf_golem') drawRuneGolem(ctx, primary, glow, '#92400e');
      else if (sil === 'dwarf_thermal' || sil === 'dwarf_atom') drawHeavySiegeCannon(ctx, primary, glow, era === 5);
      else drawWalkingBastion(ctx, primary, glow);
      break;

    case 'necropolis':
      if (sil === 'necro_skeleton') drawSkeletonWarrior(ctx, primary, glow, false);
      else if (sil === 'necro_ghoul') drawArmoredGhoul(ctx, primary, glow);
      else if (sil === 'necro_banshee') drawWailingBanshee(ctx, primary, glow);
      else if (sil === 'necro_rider' || sil === 'necro_knight') drawDreadRider(ctx, primary, glow, era >= 4);
      else if (sil === 'necro_abom') drawFleshAbomination(ctx, primary, glow);
      else if (sil === 'necro_hearse') drawPlagueHearse(ctx, primary, glow);
      else if (sil === 'necro_dragon') drawBoneDragon(ctx, primary, glow);
      else if (sil === 'necro_citadel') drawSoulCitadel(ctx, primary, glow);
      else drawLichSovereign(ctx, primary, glow);
      break;

    case 'draconic':
      if (sil === 'drake_vanguard' || sil === 'drake_guard') drawDragonbornHalberd(ctx, primary, glow, era >= 3);
      else if (sil === 'drake_wyvern') drawDragonModel(ctx, primary, glow, 1);
      else if (sil === 'drake_knight') drawDreadRider(ctx, primary, glow, true, true);
      else if (sil === 'drake_pyro') drawFlamePyromancer(ctx, primary, glow);
      else if (sil === 'drake_fire' || sil === 'drake_cataclysm') drawDragonModel(ctx, primary, glow, 2);
      else if (sil === 'drake_storm') drawDragonModel(ctx, primary, glow, 3, '#38bdf8');
      else if (sil === 'drake_worldeater') drawDragonModel(ctx, primary, glow, 4);
      else drawPrimordialAvatar(ctx, primary, glow);
      break;
  }
}

/* ============================================================================
 * TERRAN EMPIRE MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawTerranKnight(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.fillStyle = primary;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.lineTo(-14, 12);
  ctx.lineTo(12, 12);
  ctx.lineTo(9, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const plate = ctx.createLinearGradient(-9, -10, 9, 10);
  plate.addColorStop(0, '#e2e8f0');
  plate.addColorStop(0.5, '#64748b');
  plate.addColorStop(1, '#334155');
  ctx.fillStyle = plate;
  ctx.fillRect(-7, -8, 14, 15);
  ctx.strokeRect(-7, -8, 14, 15);
  ctx.beginPath();
  ctx.arc(-9, -6, 4.5, 0, Math.PI * 2);
  ctx.arc(9, -6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-2, -22);
  ctx.quadraticCurveTo(-12, -28, -14, -18);
  ctx.quadraticCurveTo(-8, -16, -2, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(0, -14, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-3.5, -14);
  ctx.lineTo(3.5, -14);
  ctx.stroke();

  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(10, 3);
  ctx.lineTo(18, -19);
  ctx.stroke();
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = '#e2be73';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(7, -1);
  ctx.lineTo(14, 2);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-16, -8);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-4, 4);
  ctx.lineTo(-10, 12);
  ctx.lineTo(-16, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(-10, -5);
  ctx.lineTo(-7, 1);
  ctx.lineTo(-10, 6);
  ctx.lineTo(-13, 1);
  ctx.closePath();
  ctx.fill();
}

function drawTerranLongbow(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#78350f';
  ctx.save();
  ctx.translate(-7, -8);
  ctx.rotate(-0.3);
  ctx.fillRect(-2.5, -6, 5, 13);
  ctx.strokeRect(-2.5, -6, 5, 13);
  ctx.restore();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-8, 11);
  ctx.lineTo(-6, -8);
  ctx.lineTo(6, -8);
  ctx.lineTo(8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, -13, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(0, -21);
  ctx.lineTo(6, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(4, -3, 15, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(4, -18);
  ctx.lineTo(1, -3);
  ctx.lineTo(4, 12);
  ctx.stroke();
  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(1, -3);
  ctx.lineTo(20, -3);
  ctx.stroke();
}

function drawTerranMusketeer(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-7, -8);
  ctx.lineTo(7, -8);
  ctx.lineTo(10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.lineTo(6, 7);
  ctx.stroke();

  ctx.fillStyle = '#e2c7a8';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -12, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-11, -14);
  ctx.lineTo(0, -21);
  ctx.lineTo(11, -14);
  ctx.lineTo(6, -12);
  ctx.lineTo(-6, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#e2be73';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-5, 2);
  ctx.lineTo(10, -5);
  ctx.stroke();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5, -3);
  ctx.lineTo(20, -10);
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(20, -10, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawBrassCannon(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.lineTo(-2, 1);
  ctx.lineTo(4, 5);
  ctx.lineTo(-12, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(-2, -1);
  ctx.rotate(-0.32);
  const brass = ctx.createLinearGradient(0, -5, 0, 5);
  brass.addColorStop(0, '#fcd34d');
  brass.addColorStop(0.5, '#d97706');
  brass.addColorStop(1, '#78350f');
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.moveTo(-9, -4.5);
  ctx.lineTo(17, -3.2);
  ctx.lineTo(17, 3.2);
  ctx.lineTo(-9, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#451a03';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-2, 5, 8.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(-2, 5);
    ctx.lineTo(-2 + Math.cos(a) * 8, 5 + Math.sin(a) * 8);
    ctx.stroke();
  }
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(-2, 5, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-14, 11, 2.5, 0, Math.PI * 2);
  ctx.arc(-10, 11, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSteamTank(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-10, -19, 5, 11);
  ctx.strokeRect(-10, -19, 5, 11);
  ctx.fillStyle = 'rgba(203,213,225,0.45)';
  ctx.beginPath();
  ctx.arc(-8, -22, 3, 0, Math.PI * 2);
  ctx.fill();

  const iron = ctx.createLinearGradient(-15, -10, 15, 10);
  iron.addColorStop(0, '#64748b');
  iron.addColorStop(1, '#1e293b');
  ctx.fillStyle = iron;
  ctx.beginPath();
  ctx.roundRect(-16, -8, 30, 14, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -8, 8, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(6, -11, 15, 4);
  ctx.strokeRect(6, -11, 15, 4);

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-18, 4, 36, 9, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  for (let tx = -13; tx <= 13; tx += 6.5) {
    ctx.beginPath();
    ctx.arc(tx, 8.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWarZeppelin(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-14, -9);
  ctx.lineTo(-22, -18);
  ctx.lineTo(-10, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const hull = ctx.createLinearGradient(0, -21, 0, -2);
  hull.addColorStop(0, '#94a3b8');
  hull.addColorStop(0.6, '#475569');
  hull.addColorStop(1, '#1e293b');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.ellipse(0, -11, 20, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-16, -13, 32, 4);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-9, -1, 18, 6);
  ctx.strokeRect(-9, -1, 18, 6);
  ctx.fillStyle = glow;
  ctx.fillRect(-6, 1, 3, 2);
  ctx.fillRect(3, 1, 3, 2);
}

function drawModernTank(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-17, 5);
  ctx.lineTo(-13, -3);
  ctx.lineTo(15, -3);
  ctx.lineTo(18, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-10, -3);
  ctx.lineTo(-6, -11);
  ctx.lineTo(8, -11);
  ctx.lineTo(11, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(8, -9, 16, 3);
  ctx.strokeRect(8, -9, 16, 3);

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-18, 4, 36, 8, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.fillRect(-14, 7, 28, 1.5);
}

function drawStrikeJet(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.lineTo(-22, -2);
  ctx.lineTo(-14, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(21, -4);
  ctx.lineTo(-10, -17);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-13, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(22, -4);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-14, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(5, -5, 5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCyberMech(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-10, -1, 6, 13);
  ctx.strokeRect(-10, -1, 6, 13);
  ctx.fillRect(4, -1, 6, 13);
  ctx.strokeRect(4, -1, 6, 13);

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-14, -17);
  ctx.lineTo(14, -17);
  ctx.lineTo(10, 1);
  ctx.lineTo(-10, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-5, -23, 10, 6);
  ctx.strokeRect(-5, -23, 10, 6);
  ctx.fillStyle = glow;
  ctx.fillRect(-3.5, -21, 7, 2.2);
  ctx.beginPath();
  ctx.arc(0, -8, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-19, -15, 5, 13);
  ctx.strokeRect(-19, -15, 5, 13);
  ctx.fillRect(14, -15, 5, 13);
  ctx.strokeRect(14, -15, 5, 13);
}

function drawRailgunWalker(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#1e293b';
  [-13, -5, 5, 13].forEach((lx) => {
    ctx.beginPath();
    ctx.moveTo(lx * 0.6, 0);
    ctx.lineTo(lx, 13);
    ctx.lineTo(lx + (lx < 0 ? -3 : 3), 13);
    ctx.lineTo(lx * 0.6 + 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 15, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-2, -20, 24, 4);
  ctx.strokeRect(-2, -20, 24, 4);
  ctx.fillRect(-2, -13, 24, 4);
  ctx.strokeRect(-2, -13, 24, 4);

  ctx.fillStyle = glow;
  for (let cx = 4; cx <= 16; cx += 6) {
    ctx.fillRect(cx, -20, 2.2, 11);
  }
}

/* ============================================================================
 * SYLVAN HIGHBORN MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawSylvanArcher(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-6, -10);
  ctx.lineTo(6, -10);
  ctx.lineTo(10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-5, -8, 10, 15);
  ctx.strokeRect(-5, -8, 10, 15);

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-7, -11);
  ctx.lineTo(0, -23);
  ctx.lineTo(7, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#e2be73';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(6, -18);
  ctx.quadraticCurveTo(17, -9, 10, -2);
  ctx.quadraticCurveTo(17, 5, 6, 13);
  ctx.stroke();
  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(1, -2);
  ctx.lineTo(18, -2);
  ctx.stroke();
}

function drawHornedTreant(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#5c4033';
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.lineTo(-8, -14);
  ctx.lineTo(8, -14);
  ctx.lineTo(13, 12);
  ctx.lineTo(4, 9);
  ctx.lineTo(0, 13);
  ctx.lineTo(-4, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(-9, -15, 6, 0, Math.PI * 2);
  ctx.arc(9, -15, 6, 0, Math.PI * 2);
  ctx.arc(0, -20, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#4a3228';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.lineTo(-17, 2);
  ctx.moveTo(9, -8);
  ctx.lineTo(17, 2);
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-3, -10, 1.8, 0, Math.PI * 2);
  ctx.arc(3, -10, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawArcaneMage(ctx: CanvasRenderingContext2D, primary: string, glow: string, isArchmage: boolean) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  if (isArchmage) {
    ctx.strokeStyle = '#e2be73';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -6, 19, 7, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = primary;
  ctx.strokeStyle = '#090b0f';
  ctx.beginPath();
  ctx.moveTo(-11, 13);
  ctx.lineTo(-6, -10);
  ctx.lineTo(6, -10);
  ctx.lineTo(11, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#e2be73';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.lineTo(0, 2);
  ctx.lineTo(7, -8);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -14, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isArchmage) {
    ctx.fillStyle = '#f2d28a';
    ctx.beginPath();
    ctx.moveTo(-5, -18);
    ctx.lineTo(-3, -24);
    ctx.lineTo(0, -20);
    ctx.lineTo(3, -24);
    ctx.lineTo(5, -18);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(11, 12);
  ctx.lineTo(11, -18);
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(11, -20, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawRuneGolem(ctx: CanvasRenderingContext2D, primary: string, glow: string, stoneHex: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = stoneHex;
  ctx.fillRect(-11, 1, 7, 12);
  ctx.strokeRect(-11, 1, 7, 12);
  ctx.fillRect(4, 1, 7, 12);
  ctx.strokeRect(4, 1, 7, 12);

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-15, -16);
  ctx.lineTo(15, -16);
  ctx.lineTo(11, 2);
  ctx.lineTo(-11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-20, -12, 6, 15);
  ctx.strokeRect(-20, -12, 6, 15);
  ctx.fillRect(14, -12, 6, 15);
  ctx.strokeRect(14, -12, 6, 15);

  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(-5, -6);
  ctx.lineTo(0, 0);
  ctx.lineTo(5, -6);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.fillRect(-3, -20, 6, 3);
}

function drawWingedSpellblade(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-21, -21);
  ctx.lineTo(-13, -1);
  ctx.closePath();
  ctx.moveTo(4, -8);
  ctx.lineTo(21, -21);
  ctx.lineTo(13, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-6, -10, 12, 18);
  ctx.strokeRect(-6, -10, 12, 18);
  ctx.fillStyle = primary;
  ctx.fillRect(-4, -8, 8, 12);

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(0, -14, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = glow;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 3);
  ctx.lineTo(19, -18);
  ctx.stroke();
}

function drawFloatingCrystal(ctx: CanvasRenderingContext2D, primary: string, glow: string, timeMs: number) {
  ctx.save();
  ctx.translate(0, -6);
  ctx.rotate(timeMs * 0.0015);
  ctx.strokeStyle = '#e2be73';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(10, -7);
  ctx.lineTo(0, 10);
  ctx.lineTo(-10, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(4, -7);
  ctx.lineTo(0, 10);
  ctx.closePath();
  ctx.fill();
}

function drawBlazingPhoenix(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  const fire = ctx.createLinearGradient(-20, -20, 20, 5);
  fire.addColorStop(0, '#f59e0b');
  fire.addColorStop(0.5, '#ef4444');
  fire.addColorStop(1, primary);
  ctx.fillStyle = fire;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-22, -20);
  ctx.lineTo(-16, -4);
  ctx.lineTo(-20, 5);
  ctx.lineTo(0, 2);
  ctx.lineTo(20, 5);
  ctx.lineTo(16, -4);
  ctx.lineTo(22, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, -5, 5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawAstralAvatar(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -15, 11, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(-22, -19);
  ctx.lineTo(-13, 4);
  ctx.closePath();
  ctx.moveTo(0, -8);
  ctx.lineTo(22, -19);
  ctx.lineTo(13, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-7, 11);
  ctx.lineTo(-5, -13);
  ctx.lineTo(5, -13);
  ctx.lineTo(7, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(11, 13);
  ctx.lineTo(11, -24);
  ctx.stroke();
}

function drawCrystalCitadel(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(-17, -2);
  ctx.lineTo(17, -2);
  ctx.lineTo(0, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-13, -15, 6, 13);
  ctx.strokeRect(-13, -15, 6, 13);
  ctx.fillRect(7, -15, 6, 13);
  ctx.strokeRect(7, -15, 6, 13);

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(0, -27);
  ctx.lineTo(6, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/* ============================================================================
 * THE DEVOURER HIVE MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawChitinBeast(ctx: CanvasRenderingContext2D, primary: string, glow: string, isBeetle: boolean) {
  ctx.strokeStyle = '#3b0764';
  ctx.lineWidth = 2.8;
  [-1, 1].forEach((dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 6, 0);
    ctx.lineTo(dir * 16, -4);
    ctx.lineTo(dir * 18, 9);
    ctx.moveTo(dir * 5, 4);
    ctx.lineTo(dir * 14, 7);
    ctx.lineTo(dir * 13, 14);
    ctx.stroke();
  });

  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, -3, isBeetle ? 13 : 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(-5, -13);
  ctx.lineTo(-13, -23);
  ctx.lineTo(-1, -14);
  ctx.moveTo(5, -13);
  ctx.lineTo(13, -23);
  ctx.lineTo(1, -14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#bef264';
  ctx.beginPath();
  ctx.arc(-4, -3, 1.8, 0, Math.PI * 2);
  ctx.arc(4, -3, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawAcidSpitter(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#84cc16';
  ctx.beginPath();
  ctx.ellipse(-6, 1, 9, 8, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(5, -5, 8, 6, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(12, -8, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawWingedScreecher(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.fillStyle = '#581c87';
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(-21, -20);
  ctx.lineTo(-14, 3);
  ctx.closePath();
  ctx.moveTo(0, -5);
  ctx.lineTo(21, -20);
  ctx.lineTo(14, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, -4, 5.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -15, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawGiantSandworm(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#44403c';
  ctx.beginPath();
  ctx.ellipse(0, 10, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? primary : '#6b21a8';
    ctx.beginPath();
    ctx.ellipse(Math.sin(i * 0.7) * 3, 6 - i * 6, 10 - i * 0.8, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.arc(0, -16, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -16, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBioArtillery(ctx: CanvasRenderingContext2D, primary: string, glow: string, isSpore: boolean) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, 1, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSpore ? '#84cc16' : glow;
  [-8, 0, 8].forEach((px) => {
    ctx.beginPath();
    ctx.arc(px, -10, isSpore ? 5.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

function drawBioKaiju(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#3b0764';
  ctx.fillRect(-15, 2, 6, 11);
  ctx.strokeRect(-15, 2, 6, 11);
  ctx.fillRect(-5, 3, 6, 10);
  ctx.strokeRect(-5, 3, 6, 10);
  ctx.fillRect(5, 3, 6, 10);
  ctx.strokeRect(5, 3, 6, 10);
  ctx.fillRect(11, 1, 6, 11);
  ctx.strokeRect(11, 1, 6, 11);

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, -3, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a3e635';
  for (let sx = -12; sx <= 8; sx += 6) {
    ctx.beginPath();
    ctx.moveTo(sx - 2, -10);
    ctx.lineTo(sx, -22);
    ctx.lineTo(sx + 3, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(14, -7, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawWorldLeviathan(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-23, -18);
  ctx.lineTo(-17, 4);
  ctx.closePath();
  ctx.moveTo(0, -4);
  ctx.lineTo(23, -18);
  ctx.lineTo(17, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(0, -3, 10, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -15, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBroodQueen(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawWorldLeviathan(ctx, primary, glow);
  ctx.strokeStyle = '#bef264';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -19);
  ctx.lineTo(-8, -26);
  ctx.moveTo(4, -19);
  ctx.lineTo(8, -26);
  ctx.stroke();
}

/* ============================================================================
 * IRONFORGE DWARVES MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawDwarfWarrior(ctx: CanvasRenderingContext2D, primary: string, glow: string, isRunePlate: boolean) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = isRunePlate ? primary : '#475569';
  ctx.fillRect(-10, -8, 20, 18);
  ctx.strokeRect(-10, -8, 20, 18);

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(-7, -9);
  ctx.lineTo(0, 6);
  ctx.lineTo(7, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(0, -13, 6, Math.PI, 0);
  ctx.lineTo(6, -9);
  ctx.lineTo(-6, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2d28a';
  ctx.beginPath();
  ctx.moveTo(-6, -13);
  ctx.lineTo(-13, -20);
  ctx.lineTo(-4, -16);
  ctx.moveTo(6, -13);
  ctx.lineTo(13, -20);
  ctx.lineTo(4, -16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-18, -10, 10, 21);
  ctx.strokeRect(-18, -10, 10, 21);

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(12, 7);
  ctx.lineTo(12, -16);
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.fillRect(6, -20, 12, 7);
  ctx.strokeRect(6, -20, 12, 7);
}

function drawDwarfAxeThrower(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawDwarfWarrior(ctx, primary, glow, false);
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(15, -14, 5, -0.7, 0.7);
  ctx.fill();
}

function drawDwarfMortar(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#475569';
  ctx.fillRect(-15, 2, 30, 10);
  ctx.strokeRect(-15, 2, 30, 10);

  ctx.save();
  ctx.translate(0, 2);
  ctx.rotate(-0.6);
  ctx.fillStyle = primary;
  ctx.fillRect(-6, -18, 12, 18);
  ctx.strokeRect(-6, -18, 12, 18);
  ctx.fillStyle = glow;
  ctx.fillRect(-4, -18, 8, 3);
  ctx.restore();
}

function drawDrillTank(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-18, -8, 26, 19, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-15, -6, 18, 8);
  ctx.strokeRect(-15, -6, 18, 8);

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(8, -8);
  ctx.lineTo(24, 1);
  ctx.lineTo(8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(12, -5);
  ctx.lineTo(12, 7);
  ctx.moveTo(17, -2);
  ctx.lineTo(17, 4);
  ctx.stroke();
}

function drawArmoredLocomotive(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-19, 4, 38, 8);
  ctx.strokeRect(-19, 4, 38, 8);

  ctx.fillStyle = primary;
  ctx.fillRect(-16, -9, 28, 13);
  ctx.strokeRect(-16, -9, 28, 13);
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(12, -5);
  ctx.lineTo(20, 6);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-8, -15, 24, 4);
  ctx.strokeRect(-8, -15, 24, 4);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-10, -13, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeavySiegeCannon(ctx: CanvasRenderingContext2D, primary: string, glow: string, isAtom: boolean) {
  drawDwarfMortar(ctx, primary, glow);
  if (isAtom) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, -14, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWalkingBastion(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-13, 2, 9, 12);
  ctx.strokeRect(-13, 2, 9, 12);
  ctx.fillRect(4, 2, 9, 12);
  ctx.strokeRect(4, 2, 9, 12);

  ctx.fillStyle = '#475569';
  ctx.fillRect(-16, -18, 32, 21);
  ctx.strokeRect(-16, -18, 32, 21);

  ctx.fillStyle = primary;
  [-16, -6, 4, 12].forEach((bx) => {
    ctx.fillRect(bx, -23, 5, 5);
    ctx.strokeRect(bx, -23, 5, 5);
  });

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -8, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(14, -13, 10, 3.5);
  ctx.strokeRect(14, -13, 10, 3.5);
}

/* ============================================================================
 * THE NECROPOLIS MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawSkeletonWarrior(ctx: CanvasRenderingContext2D, primary: string, glow: string, isMinion: boolean) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(-13, 12);
  ctx.lineTo(-3, 9);
  ctx.lineTo(4, 13);
  ctx.lineTo(11, 10);
  ctx.lineTo(7, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-5, -7, 10, 14);
  ctx.strokeRect(-5, -7, 10, 14);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  for (let ry = -4; ry <= 3; ry += 3.5) {
    ctx.beginPath();
    ctx.moveTo(-4, ry);
    ctx.lineTo(4, ry);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#090b0f';
  ctx.beginPath();
  ctx.arc(0, -14, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-2, -14, 1.4, 0, Math.PI * 2);
  ctx.arc(2, -14, 1.4, 0, Math.PI * 2);
  ctx.fill();

  if (!isMinion) {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(9, 10);
    ctx.lineTo(13, -18);
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(13, -18);
    ctx.quadraticCurveTo(22, -14, 17, -6);
    ctx.lineTo(12, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 5);
    ctx.lineTo(14, -12);
    ctx.stroke();
  }
}

function drawArmoredGhoul(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(-5, -10, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -2);
  ctx.lineTo(18, -9);
  ctx.moveTo(8, 3);
  ctx.lineTo(18, 1);
  ctx.stroke();
}

function drawWailingBanshee(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  ctx.fillStyle = primary;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(15, -5, 11, 13);
  ctx.lineTo(3, 8);
  ctx.lineTo(-4, 14);
  ctx.lineTo(-12, 9);
  ctx.quadraticCurveTo(-14, -6, 0, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-2, -11, 1.5, 0, Math.PI * 2);
  ctx.arc(2, -11, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawDreadRider(
  ctx: CanvasRenderingContext2D,
  primary: string,
  glow: string,
  armored: boolean,
  drakeMount = false
) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = drakeMount ? '#7f1d1d' : armored ? '#334155' : '#cbd5e1';
  ctx.beginPath();
  ctx.ellipse(0, 4, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-12, 8, 3.5, 7);
  ctx.fillRect(8, 8, 3.5, 7);
  ctx.beginPath();
  ctx.moveTo(11, 2);
  ctx.lineTo(20, -6);
  ctx.lineTo(18, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-5, -13, 10, 14);
  ctx.strokeRect(-5, -13, 10, 14);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, -17, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = glow;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-6, -3);
  ctx.lineTo(21, -21);
  ctx.stroke();
}

function drawFleshAbomination(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.ellipse(0, -2, 15, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(8, 6);
  ctx.stroke();
  ctx.fillStyle = primary;
  ctx.fillRect(11, -15, 6, 18);
  ctx.strokeRect(11, -15, 6, 18);
}

function drawPlagueHearse(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-16, -10, 32, 16);
  ctx.strokeRect(-16, -10, 32, 16);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.lineTo(0, -19);
  ctx.lineTo(14, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-10, 8, 5, 0, Math.PI * 2);
  ctx.arc(10, 8, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBoneDragon(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawDragonModel(ctx, '#cbd5e1', glow, 2, glow);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -3, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSoulCitadel(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawCrystalCitadel(ctx, '#334155', glow);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -9, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawLichSovereign(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawArcaneMage(ctx, '#1e293b', glow, true);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -14, 3, 0, Math.PI * 2);
  ctx.fill();
}

/* ============================================================================
 * DRACONIC ASCENDANCY MINIATURES (Eras 1-5)
 * ========================================================================== */

function drawDragonbornHalberd(ctx: CanvasRenderingContext2D, primary: string, glow: string, goldenGuard: boolean) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  ctx.fillStyle = goldenGuard ? '#d97706' : primary;
  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-7, -10);
  ctx.lineTo(7, -10);
  ctx.lineTo(10, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(0, -14, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2d28a';
  ctx.beginPath();
  ctx.moveTo(-4, -18);
  ctx.lineTo(-10, -25);
  ctx.lineTo(-1, -19);
  ctx.moveTo(4, -18);
  ctx.lineTo(10, -25);
  ctx.lineTo(1, -19);
  ctx.fill();

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(11, 13);
  ctx.lineTo(11, -21);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(11, -24);
  ctx.lineTo(19, -15);
  ctx.lineTo(11, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-2, -14, 1.3, 0, Math.PI * 2);
  ctx.arc(2, -14, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawFlamePyromancer(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawArcaneMage(ctx, primary, '#f59e0b', false);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(11, -20, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawDragonModel(
  ctx: CanvasRenderingContext2D,
  primary: string,
  glow: string,
  tier: 1 | 2 | 3 | 4,
  breathOverride?: string
) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.4;
  const wingSpan = 16 + tier * 2.2;
  const breath = breathOverride ?? '#fbbf24';

  ctx.strokeStyle = primary;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(-16, 15, -20, 4);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-2, -5);
  ctx.lineTo(-wingSpan, -22);
  ctx.lineTo(-wingSpan * 0.75, -6);
  ctx.lineTo(-wingSpan * 0.5, 3);
  ctx.closePath();
  ctx.moveTo(2, -5);
  ctx.lineTo(wingSpan, -22);
  ctx.lineTo(wingSpan * 0.75, -6);
  ctx.lineTo(wingSpan * 0.5, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, -2, 6.5 + tier * 0.6, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-5, -12);
  ctx.lineTo(0, -22);
  ctx.lineTo(5, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = breath;
  ctx.beginPath();
  ctx.arc(0, -17, 2.4 + tier * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

/* ============================================================================
 * CIVILIAN UNITS: SETTLER & BUILDER (All Factions)
 * ========================================================================== */

function drawSettlerWagon(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;

  // Pioneer banner pole at rear
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.lineTo(-12, -26);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-12, -25);
  ctx.lineTo(-2, -21);
  ctx.lineTo(-12, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wagon timber bed
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-13, 0, 23, 7);
  ctx.strokeRect(-13, 0, 23, 7);

  // Arched canvas wagon canopy
  const canvasGrad = ctx.createLinearGradient(0, -17, 0, 1);
  canvasGrad.addColorStop(0, '#f5f0e1');
  canvasGrad.addColorStop(1, '#cbbba0');
  ctx.fillStyle = canvasGrad;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.quadraticCurveTo(-13, -17, -1, -17);
  ctx.quadraticCurveTo(10, -17, 10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Faction trim ribbon over canopy
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-1, -16.5);
  ctx.lineTo(-1, 0);
  ctx.stroke();

  // Spoked wagon wheels
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  for (const wx of [-8, 5]) {
    ctx.fillStyle = '#452a14';
    ctx.beginPath();
    ctx.arc(wx, 8, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d6b472';
    ctx.beginPath();
    ctx.arc(wx, 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pioneer guide at front with lantern
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(10, -7, 7, 15, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#eab676';
  ctx.beginPath();
  ctx.arc(13.5, -11, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wide pioneer hat
  ctx.fillStyle = '#5c3a1d';
  ctx.beginPath();
  ctx.ellipse(13.5, -13.5, 5.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm lantern glow
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(18, -3, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBuilderArtisan(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;

  // Blueprint & tool pack on back
  ctx.fillStyle = '#78502b';
  ctx.fillRect(-11, -10, 8, 13);
  ctx.strokeRect(-11, -10, 8, 13);

  // Rolled parchment scroll sticking out of pack
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(-10, -15, 4, 6);
  ctx.strokeRect(-10, -15, 4, 6);

  // Artisan tunic + leather work apron
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-6, -9, 13, 19, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#854d0e';
  ctx.fillRect(-4, -5, 9, 14);
  ctx.strokeRect(-4, -5, 9, 14);

  // Head + brass-rimmed builder helm
  ctx.fillStyle = '#e5b887';
  ctx.beginPath();
  ctx.arc(0.5, -14, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(0.5, -15.5, 5, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass goggles glint
  ctx.fillStyle = glow;
  ctx.fillRect(-2.5, -15, 2.3, 1.8);
  ctx.fillRect(1.2, -15, 2.3, 1.8);

  // Heavy Master-Hammer held high
  ctx.strokeStyle = '#5c3a1d';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(6, 5);
  ctx.lineTo(14, -17);
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  ctx.save();
  ctx.translate(14, -18);
  ctx.rotate(0.35);
  ctx.fillRect(-5.5, -3.5, 11, 6.5);
  ctx.strokeRect(-5.5, -3.5, 11, 6.5);
  ctx.restore();
}


function drawMerchantCaravan(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.25;

  // Rear merchant banner pole
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.lineTo(-14, -24);
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-14, -23);
  ctx.lineTo(-5, -19.5);
  ctx.lineTo(-14, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Heavy merchant timber cart bed
  ctx.fillStyle = '#714423';
  ctx.fillRect(-15, 0, 18, 6.5);
  ctx.strokeRect(-15, 0, 18, 6.5);

  // Stacked merchant crates, spice sacks & coin chest
  ctx.fillStyle = '#b47438';
  ctx.fillRect(-13, -8, 8, 8);
  ctx.strokeRect(-13, -8, 8, 8);

  ctx.fillStyle = '#d6a354';
  ctx.fillRect(-5, -6, 6.5, 6);
  ctx.strokeRect(-5, -6, 6.5, 6);

  // Curved cloth merchant canopy over rear
  ctx.fillStyle = '#efe5ce';
  ctx.beginPath();
  ctx.moveTo(-15, -5);
  ctx.quadraticCurveTo(-8, -16, 1, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Faction color trim band across canopy
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-8, -10.5);
  ctx.lineTo(-8, -5);
  ctx.stroke();

  // Brass spoked cart wheels
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  for (const wx of [-11, -1]) {
    ctx.fillStyle = '#472b14';
    ctx.beginPath();
    ctx.arc(wx, 7.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5c85a';
    ctx.beginPath();
    ctx.arc(wx, 7.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hitch shafts connecting to pack mule
  ctx.strokeStyle = '#6b4222';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(3, 2.5);
  ctx.lineTo(10, 1);
  ctx.stroke();

  // Pack mule / beast of burden leading the caravan
  ctx.fillStyle = '#7c5334';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.ellipse(12, 1, 6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Mule legs
  ctx.fillRect(8.5, 3.5, 2, 5.5);
  ctx.fillRect(14, 3.5, 2, 5.5);

  // Saddle pack with faction blanket
  ctx.fillStyle = primary;
  ctx.fillRect(9.5, -3.5, 5, 3.5);
  ctx.strokeRect(9.5, -3.5, 5, 3.5);

  // Mule neck & head + ears
  ctx.fillStyle = '#7c5334';
  ctx.beginPath();
  ctx.moveTo(15, -0.5);
  ctx.lineTo(19.5, -5.5);
  ctx.lineTo(21, -3);
  ctx.lineTo(16.5, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm swinging golden lantern on wagon front
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(4, -5.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawTradeShip(
  ctx: CanvasRenderingContext2D,
  primary: string,
  glow: string,
  timeMs: number
) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.25;

  // Water wake ripple under keel
  const wake = Math.sin(timeMs * 0.004) * 0.8;
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 8.5, 19 + wake, 5.2, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Wooden caravel hull
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.25;
  ctx.fillStyle = '#6b4222';
  ctx.beginPath();
  ctx.moveTo(-17, -1);
  ctx.lineTo(-13, 8.5);
  ctx.lineTo(12, 8.5);
  ctx.lineTo(18, -3);
  ctx.lineTo(12, -1);
  ctx.lineTo(-12, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Forecastle / Aft deck trim
  ctx.fillStyle = '#9a683a';
  ctx.fillRect(-15, -3.5, 7, 3);
  ctx.strokeRect(-15, -3.5, 7, 3);

  // Gold & cargo chests on deck
  ctx.fillStyle = '#eab308';
  ctx.fillRect(5, -3, 5, 2.8);
  ctx.strokeRect(5, -3, 5, 2.8);

  // Faction hull stripe
  ctx.strokeStyle = primary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-13, 3.5);
  ctx.lineTo(13, 3.5);
  ctx.stroke();

  // Tall mainmast & bowsprit
  ctx.strokeStyle = '#4a2c15';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-1, 1);
  ctx.lineTo(-1, -26);
  ctx.moveTo(14, -1);
  ctx.lineTo(22, -6);
  ctx.stroke();

  // Billowing square main sail
  const billow = Math.sin(timeMs * 0.0035) * 1.4;
  const sailGrad = ctx.createLinearGradient(-9, -22, 9, -4);
  sailGrad.addColorStop(0, '#fcf6e6');
  sailGrad.addColorStop(1, '#d8cba8');
  ctx.fillStyle = sailGrad;
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-10, -21);
  ctx.lineTo(9, -21);
  ctx.quadraticCurveTo(11 + billow, -12, 8, -4);
  ctx.lineTo(-9, -4);
  ctx.quadraticCurveTo(-7 + billow * 0.5, -12, -10, -21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Faction diamond merchant emblem on sail
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(0, -16.5);
  ctx.lineTo(4.2, -12.5);
  ctx.lineTo(0, -8.5);
  ctx.lineTo(-4.2, -12.5);
  ctx.closePath();
  ctx.fill();

  // Masthead pennant
  const flap = Math.sin(timeMs * 0.007) * 1.8;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-1, -26);
  ctx.lineTo(-10, -23.5 + flap);
  ctx.lineTo(-1, -21.5);
  ctx.closePath();
  ctx.fill();

  // Glowing stern lantern
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-15, -5.5, 2.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawPrimordialAvatar(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  drawDragonModel(ctx, primary, glow, 4, '#fef08a');
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -13, 12, 0, Math.PI * 2);
  ctx.stroke();
}

function drawRogueBandit(ctx: CanvasRenderingContext2D, primary: string, glow: string) {
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.3;

  // Tattered dark-crimson outlaw cloak
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.moveTo(-11, 11);
  ctx.lineTo(-7, -10);
  ctx.lineTo(7, -10);
  ctx.lineTo(12, 11);
  ctx.lineTo(4, 8);
  ctx.lineTo(-3, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson chest sash & leather tunic
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-5.5, -8, 11, 17, 2.5);
  ctx.fill();
  ctx.stroke();

  // Hooded head & glowing red eyes
  ctx.fillStyle = '#27272a';
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.quadraticCurveTo(0, -24, 6, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(-2, -13, 1.3, 0, Math.PI * 2);
  ctx.arc(2, -13, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Jagged bandit scimitar / cleaver
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(7, 3);
  ctx.quadraticCurveTo(16, -6, 14, -18);
  ctx.stroke();

  // Small spiked iron buckler
  ctx.fillStyle = '#3f3f46';
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-9, 1, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawVoidDemon(
  ctx: CanvasRenderingContext2D,
  isDreadlord: boolean,
  timeMs: number
) {
  const pulse = 0.78 + 0.22 * Math.sin(timeMs * 0.007);
  ctx.strokeStyle = '#07040c';
  ctx.lineWidth = 1.35;

  // Bat-like abyssal shadow wings (larger for Dreadlord)
  const wingSpan = isDreadlord ? 21 : 14;
  const wingTop = isDreadlord ? -24 : -15;
  ctx.fillStyle = '#1f0836';
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-wingSpan, wingTop);
  ctx.lineTo(-wingSpan + 5, -1);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(4, -8);
  ctx.lineTo(wingSpan, wingTop);
  ctx.lineTo(wingSpan - 5, -1);
  ctx.lineTo(8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wing crimson-violet veins
  ctx.strokeStyle = `rgba(217, 70, 239, ${0.55 * pulse})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(-wingSpan + 3, wingTop + 3);
  ctx.moveTo(4, -6);
  ctx.lineTo(wingSpan - 3, wingTop + 3);
  ctx.stroke();

  // Jagged obsidian torso & lower wisps
  ctx.strokeStyle = '#07040c';
  ctx.lineWidth = 1.35;
  ctx.fillStyle = isDreadlord ? '#3b0764' : '#2e1065';
  ctx.beginPath();
  ctx.moveTo(-8, -11);
  ctx.lineTo(8, -11);
  ctx.lineTo(10, 10);
  ctx.lineTo(3, 6);
  ctx.lineTo(0, 12);
  ctx.lineTo(-3, 6);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing molten Abyssal Rift Core on chest
  ctx.fillStyle = isDreadlord ? '#fb7185' : '#e879f9';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(3.5, -3.5);
  ctx.lineTo(0, 1);
  ctx.lineTo(-3.5, -3.5);
  ctx.closePath();
  ctx.fill();

  // Horned demonic head & glowing eyes
  ctx.fillStyle = '#180529';
  ctx.beginPath();
  ctx.arc(0, -15, isDreadlord ? 6 : 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Curved Void Horns
  ctx.fillStyle = isDreadlord ? '#fda4af' : '#c084fc';
  ctx.beginPath();
  ctx.moveTo(-4, -17);
  ctx.quadraticCurveTo(-11, -24, -7, -30);
  ctx.quadraticCurveTo(-5, -23, -2, -19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(4, -17);
  ctx.quadraticCurveTo(11, -24, 7, -30);
  ctx.quadraticCurveTo(5, -23, 2, -19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDreadlord ? '#fef08a' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(-2, -15, 1.3, 0, Math.PI * 2);
  ctx.arc(2, -15, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Weapon: Dreadlord Arcane Doom-Staff OR Void Fiend Claw-Blades
  if (isDreadlord) {
    ctx.strokeStyle = '#581c87';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(11, 10);
    ctx.lineTo(13, -23);
    ctx.stroke();

    ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(13, -24, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 2);
    ctx.lineTo(15, -10);
    ctx.moveTo(-8, 2);
    ctx.lineTo(-15, -8);
    ctx.stroke();
  }
}
