import { soundEffects } from '../utils/soundEffects';
import { AttackVisualType } from './types';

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

  public playMarch() {
    soundEffects.playUnitFootsteps();
  }

  public playCoins() {
    soundEffects.playGoldCoinsChime();
  }

  public playAttack(visual: AttackVisualType) {
    soundEffects.playAttackImpact(visual);
  }

  public playTechResearched() {
    soundEffects.playTechResearchedFanfare();
  }

  public playEraHorn() {
    soundEffects.playWarHornAlert();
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
