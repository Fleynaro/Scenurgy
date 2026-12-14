import { loadCatalog } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { wireFields, wireDigest } from "../../compute/wire-fields";

/** UTF-8 manifest contents with the exact trusted pin used by the main realm. */
export interface WorkerManifest {
  /** Pack manifest identity and SHA-256 digest. */ readonly pin: PackPin;
  /** Original manifest JSON text, including its pinned byte spelling. */ readonly text: string;
}

/** @param value - Wire string. @returns The original string, preserving request and manifest bytes. */
function text(value: unknown): string {
  if (typeof value !== "string") throw new RangeError("Invalid worker wire text");
  return value;
}

/** @param value - Manifest byte contents and exact trusted pins. @returns Bounded entries for a worker-local catalog. */
export function decodeWorkerManifests(value: unknown): readonly WorkerManifest[] {
  if (!Array.isArray(value) || value.length > 64) throw new RangeError("Invalid worker manifests");
  return value.map((item: unknown) => {
    const { pin, text: contents } = wireFields(item, ["pin", "text"]);
    const raw = wireFields(pin, ["namespace", "version", "digest"]);
    return {
      pin: {
        namespace: text(raw.namespace),
        version: text(raw.version),
        digest: wireDigest(raw.digest),
      },
      text: text(contents),
    };
  });
}

/**
 * @param manifests - Detached authoritative manifest bytes.
 * @param signal - Worker cancellation checked at every artifact lookup.
 * @returns Verified catalog which the consumer must compare with its captured lock.
 */
export function loadWorkerCatalog(manifests: readonly WorkerManifest[], signal: AbortSignal) {
  const textByPin = new Map(manifests.map((item) => [item.pin.digest, item.text]));
  return loadCatalog(
    manifests.map((item) => item.pin),
    {
      read: (pin) => {
        signal.throwIfAborted();
        const cached = textByPin.get(pin.digest);
        return Promise.resolve(cached === undefined ? undefined : new TextEncoder().encode(cached));
      },
    },
  );
}
