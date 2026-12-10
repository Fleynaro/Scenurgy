/** Versioned, cosmetic-only preference payload; never part of a World save. */
interface Appearance {
  /** High contrast overrides decorative token values. */
  readonly contrast: boolean;
  /** User-requested reduced motion; OS preference always remains respected. */
  readonly motion: boolean;
}

const storageKey = "scenurgy.appearance.v1";

/**
 * Read persisted preferences defensively: a broken or unavailable localStorage
 * must not prevent the user from entering the menu.
 * @returns Validated cosmetic settings, or neutral defaults.
 */
function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(storageKey);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (typeof value === "object" && value !== null &&
        "contrast" in value && typeof value.contrast === "boolean" &&
        "motion" in value && typeof value.motion === "boolean") {
      return { contrast: value.contrast, motion: value.motion };
    }
  } catch {
    // Storage can be blocked by privacy mode. Continue with neutral defaults.
  }
  return { contrast: false, motion: false };
}

/** @param appearance - Validated values applied to semantic CSS tokens. */
function applyAppearance(appearance: Appearance): void {
  document.documentElement.dataset.contrast = appearance.contrast ? "high" : "normal";
  document.documentElement.dataset.motion = appearance.motion ? "reduced" : "system";
}

/** Wire native dialog behavior and restore opener focus after every close path. */
function initializeShell(): void {
  const opener = document.querySelector("#settings-open");
  const dialog = document.querySelector("#settings");
  const contrast = document.querySelector("#contrast");
  const motion = document.querySelector("#motion");
  const status = document.querySelector("#settings-status");
  if (!(opener instanceof HTMLButtonElement) || !(dialog instanceof HTMLDialogElement) ||
      !(contrast instanceof HTMLInputElement) || !(motion instanceof HTMLInputElement) ||
      !(status instanceof HTMLElement)) throw new Error("Missing shell controls");

  const initial = loadAppearance();
  applyAppearance(initial);
  contrast.checked = initial.contrast;
  motion.checked = initial.motion;

  const update = (): void => {
    const appearance: Appearance = { contrast: contrast.checked, motion: motion.checked };
    applyAppearance(appearance);
    try {
      localStorage.setItem(storageKey, JSON.stringify(appearance));
      status.textContent = "Preferences saved.";
    } catch {
      status.textContent = "Preferences apply for this session; storage is unavailable.";
    }
  };
  opener.addEventListener("click", () => { dialog.showModal(); contrast.focus(); });
  dialog.addEventListener("close", () => { opener.focus(); });
  contrast.addEventListener("change", update);
  motion.addEventListener("change", update);
}

initializeShell();
