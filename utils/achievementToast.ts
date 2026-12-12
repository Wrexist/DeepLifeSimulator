// `import type` — AchievementData is an interface. A value import forms a require
// cycle with the component (which imports this util), avoided by erasing it.
import type { AchievementData } from '@/components/anim/AchievementToast';

// Global reference to the achievement toast component
let achievementToastRef: any = null;

export const setAchievementToastRef = (ref: any) => {
  achievementToastRef = ref;
};

/** Optional identity for the toast's thumb: the id (art lookup), the art, the rarity hue. */
export type AchievementToastExtra = Pick<AchievementData, 'id' | 'art' | 'rarity'>;

export const showAchievementToast = (
  title: string,
  category: string,
  reward: number,
  extra?: AchievementToastExtra,
) => {
  // The AchievementToast is a hard-branded "ACHIEVEMENT UNLOCKED!" popup with a gem
  // reward chip. Only GENUINE achievements may use it, and every real catalog
  // achievement carries a positive gem reward. Tips, warnings, celebrations,
  // milestones, reminders, suggestions, generic feedback messages, and legacy
  // 0-reward pseudo-"achievement" entries all pass reward <= 0 — they must NOT
  // hijack this popup (they belong in the notification/toast channel). This is the
  // robust, copy-agnostic gate: reward > 0 distinguishes a real achievement.
  if (achievementToastRef && reward > 0) {
    const achievementData: AchievementData = {
      title,
      category,
      reward,
      ...(extra ?? {}),
    };
    achievementToastRef.show(achievementData);
  }
};

export const showSecretAchievementToast = (title: string, reward: number) => {
  if (achievementToastRef) {
    const achievementData: AchievementData = {
      title: `🎉 Secret: ${title}`,
      category: 'secret',
      reward,
    };
    achievementToastRef.show(achievementData);
  }
};
/**
 * The MEDIUM celebration tier: a level-up banner.
 *
 * Deliberately bypasses the `reward > 0` gate above, which exists to stop
 * tips and generic messages hijacking the branded ACHIEVEMENT popup. A
 * level-up is a genuine progression milestone with its own wording ("LEVEL
 * UP!") and glyph, so it earns the banner without pretending to be an
 * achievement. It carries no gem reward, which is exactly why it cannot go
 * through `showAchievementToast`.
 */
export const showLevelUpToast = (title: string, detail?: string, category: string = 'work') => {
  if (!achievementToastRef) return;
  achievementToastRef.show({
    title,
    category,
    reward: 0,
    kind: 'levelup',
    detail,
  } as AchievementData);
};
