/** Versioned cosmetic preferences shared by the menu and player routes. */
export interface Appearance {
  /** Strengthen borders and text against dark surfaces. */
  readonly contrast: boolean;
  /** Suppress interface movement independently of the system preference. */
  readonly motion: boolean;
}

const storageKey = "scenurgy.appearance.v1";

/** @param appearance - Validated local preferences. Applies them to the whole application. */
function applyAppearance(appearance: Appearance): void {
  document.documentElement.dataset.contrast = appearance.contrast ? "high" : "normal";
  document.documentElement.dataset.motion = appearance.motion ? "reduced" : "system";
}

/** Restore the last saved appearance on direct entry to any player route. */
export function applySavedAppearance(): void {
  let appearance: Appearance = { contrast: false, motion: false };
  try {
    const raw = localStorage.getItem(storageKey);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "contrast" in value &&
      typeof value.contrast === "boolean" &&
      "motion" in value &&
      typeof value.motion === "boolean"
    ) {
      appearance = { contrast: value.contrast, motion: value.motion };
    }
  } catch {
    // A privacy setting or corrupt preference must not prevent entry.
  }
  applyAppearance(appearance);
}

/** @returns The current session's settings, including changes made while storage was blocked. */
export function currentAppearance(): Appearance {
  const { contrast, motion } = document.documentElement.dataset;
  return { contrast: contrast === "high", motion: motion === "reduced" };
}

/**
 * @param appearance - Cosmetic settings chosen by the player.
 * @returns Whether they were also saved for future visits. Session changes take effect immediately.
 */
export function saveAppearance(appearance: Appearance): boolean {
  applyAppearance(appearance);
  try {
    localStorage.setItem(storageKey, JSON.stringify(appearance));
    return true;
  } catch {
    return false;
  }
}
