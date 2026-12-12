/** Optional camera-only choice exposed before a renderer opens a new
 * extension. Names and meanings remain with the renderer. No UI code
 * obtains a scene or the ability to change World requirements. */
export interface ExtensionChoice {
  readonly label: string;
  readonly hint: string;
  /** @returns The active preference, or undefined while pinned or busy. */
  read(): boolean | undefined;
  /** @param enabled - Explicit checkbox state. @returns Accepted state
   * or undefined if the original viewport no longer grants changes. */
  set(enabled: boolean): boolean | undefined;
}
const choices = new WeakMap<object, { readonly option: ExtensionChoice }>();

/** @param view - Exact public camera. @param option - Its local preference.
 * @returns Disposal binding that cannot clear a later choice. */
export function publishExtensionChoice(view: object, option: ExtensionChoice) {
  const bound = { option };
  choices.set(view, bound);
  return () => {
    if (choices.get(view) === bound) choices.delete(view);
  };
}

/** @param view - Current camera, not the active route's name. @returns A
 * presentation-only choice when this specific renderer installed one. */
export function extensionChoice(view: object | undefined) {
  return view && choices.get(view)?.option;
}
