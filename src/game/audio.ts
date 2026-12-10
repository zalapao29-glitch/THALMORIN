import { soundEffects } from '../utils/soundEffects';
import { AttackVisualType, UnitSlot } from './types';

class SoundEngine {
  public get muted(): boolean {
    return soundEffects.muted;
  }

  public set muted(val: boolean) {
    soundEffects.muted = val;
  }

  public playUiClick() {
    soundEffects.playUiClick();
  }

  public playTurnStart() {
    soundEffects.playTurnStartChime();
  }

  public playMarch(slot?: UnitSlot) {
    soundEffects.playUnitFootsteps(slot);
  }

  public playCoins() {
    soundEffects.playGoldCoinsChime();
  }

  public playAttack(visual: AttackVisualType) {
    soundEffects.playAttackImpact(visual);
  }

  public playConstructionComplete() {
    soundEffects.playConstructionCompleteFanfare();
  }

  public playWonderComplete() {
    soundEffects.playWonderCompletedFanfare();
  }

  public playTechResearched() {
    soundEffects.playTechResearchedFanfare();
  }

  public playEraHorn() {
    soundEffects.playWarHornAlert();
  }

  public playWarDeclaration() {
    soundEffects.playWarDeclarationHorn();
  }

  public playCityCapture() {
    soundEffects.playCityCapture();
  }

  public playPromotion() {
    soundEffects.playPromotionChime();
  }

  public playRuinDiscovery() {
    soundEffects.playRuinDiscovery();
  }

  public playEndTurn() {
    soundEffects.playEndTurn();
  }
}

export const soundEngine = new SoundEngine();
