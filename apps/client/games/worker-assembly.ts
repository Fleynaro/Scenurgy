/** One-shot producer: after delivery no draw, shared atlas or armature
 * needs to remain readable here. Transfer each backing store once even
 * when several occupants share vertex data. Never walk the typed arrays. */
export function transfer(value: unknown) {
  const seen = new Set<object>(),
    stores = new Set<ArrayBuffer>();
  function collect(v: unknown) {
    if (!v || typeof v !== "object" || seen.has(v)) return;
    seen.add(v);
    if (ArrayBuffer.isView(v)) {
      if (v.buffer instanceof ArrayBuffer) stores.add(v.buffer);
    } else if (v instanceof ArrayBuffer) stores.add(v);
    else if (v instanceof Map || v instanceof Set) for (const entry of v) collect(entry);
    else for (const entry of Object.values(v)) collect(entry);
  }
  collect(value);
  return [...stores];
}

/** @param create - A static worker entry point at the game's call site.
 * @param payload - Small data-only settings. No renderer or React callbacks.
 * @param signal - The lifetime of the current game visit.
 * @param subject - User-facing description for unsupported worker failures.
 * @returns The one terminal message. Drop large construction heaps even
 * when a module fails to load, postMessage fails, or the player backs out. */
export function assembleOnce<Result>(
  create: () => Worker,
  payload: unknown,
  signal: AbortSignal,
  subject: string,
): Promise<Result> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = create();
    function close() {
      clearTimeout(limit);
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function abort() {
      close();
      reject(new DOMException("Assembly cancelled.", "AbortError"));
    }
    function failed() {
      close();
      reject(Error("Could not assemble the selected " + subject + "."));
    }
    const limit = setTimeout(failed, 45000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      close();
      resolve(data);
    };
    worker.onerror = worker.onmessageerror = failed;
    try {
      worker.postMessage(payload);
    } catch (e) {
      close();
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}
