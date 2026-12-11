/** A viewport belongs to one document. A hidden tab can never present a routine frame,
 * even if the last overlay released the surface while the tab was in the background. */
interface Surface {
  readonly ownerDocument: Pick<Document, "hidden">;
}

const holds = new WeakMap<Surface, number>();

/** @param surface - One canvas covered by an inert overlay. Its engine, camera, input
 * ownership, pending uploads and resize handlers stay mounted.
 * @returns An idempotent release for this overlay. Another overlay may still own a hold. */
export function suspendPresentation(surface: Surface) {
  holds.set(surface, (holds.get(surface) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (holds.get(surface) ?? 1) - 1;
    if (remaining) holds.set(surface, remaining);
    else holds.delete(surface);
  };
}

/** @param surface - Canvas about to paint, looked up by identity without a DOM traversal.
 * @param required - A first-frame or explicit camera barrier a caller is awaiting.
 * @returns Whether the renderer should submit work on this engine tick. The engine keeps
 * ticking while suspended so a normal resume never integrates an overlay's entire lifetime. */
export function shouldPresent(surface: Surface, required = false): boolean {
  return required || (!holds.has(surface) && !surface.ownerDocument.hidden);
}
