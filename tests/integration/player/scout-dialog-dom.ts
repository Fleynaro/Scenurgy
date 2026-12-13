import { bindScoutTerrain } from "../../../apps/client/player/scout-terrain-dialog";
import type { RetainedScoutControl } from "../../../apps/client/player/retained-scout-control";

/** Minimal native element event/focus seam (no browser/device emulation).
 * The actual production binder is called with its expected DOM tree. */
export function nativeScoutDialog(input: Readonly<Record<string, string>>) {
  const doc = { activeElement: null as MockElement | null };
  class MockElement extends EventTarget {
    disabled = false;
    hidden = false;
    isConnected = true;
    open = false;
    ownerDocument = doc;
    textContent = "";
    value = "";
    readonly attributes = new Map<string, string>();
    focus() {
      doc.activeElement = this;
    }
    setAttribute(key: string, value: string) {
      this.attributes.set(key, value);
    }
  }
  const fields = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      `input[name="${key}"]`,
      Object.assign(new MockElement(), { value }),
    ]),
  ) as Record<string, MockElement>;
  let resets = 0;
  const opener = new MockElement(),
    form = Object.assign(new MockElement(), {
      reset() {
        resets++;
      },
    }),
    run = new MockElement(),
    stop = new MockElement(),
    close = new MockElement(),
    status = new MockElement(),
    samples = new MockElement();
  const children: Record<string, MockElement> = {
    ...fields,
    form,
    '[type="submit"]': run,
    "[data-scout-cancel]": stop,
    "[data-scout-close]": close,
    "[role=status]": status,
    "[data-scout-samples]": samples,
  };
  const dialog = Object.assign(new MockElement(), {
    showModal() {
      dialog.open = true;
    },
    close() {
      dialog.open = false;
    },
    querySelector(key: string) {
      return children[key] ?? null;
    },
  });
  const bind = (port: RetainedScoutControl) =>
    bindScoutTerrain(
      opener as unknown as HTMLButtonElement,
      dialog as unknown as HTMLDialogElement,
      port,
    );
  return {
    bind,
    close,
    dialog,
    doc,
    fields,
    form,
    opener,
    run,
    samples,
    status,
    stop,
    resets: () => resets,
  };
}

export function emit(el: EventTarget, action: string) {
  const event = new Event(action, { cancelable: true });
  el.dispatchEvent(event);
  return event.defaultPrevented;
}
