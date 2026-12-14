import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { LevelsMaterializer } from "@scenurgy/levels-pack/world";

import { PlayerRefusal } from "@scenurgy/player-sdk";
import { measure } from "../../../gallery/catalog";
import type { Output } from "../../../gallery/jobs";
import type { GallerySession } from "../../../gallery/session";

type Build = Extract<Output, { kind: "build" }>;

type Port = Pick<GallerySession, "request">;

/** One typed job on the session's worker. The installed pack supplies every
 * provider key. Layout bytes cannot provide a module, URL or file name.
 * @param worker - The attempt's single transport.

 * @param values - Fully resolved provider controls.
 * @param signal - Abort this consumer while waiting on tessellation.
 * @returns A bounded build reply. Release the callback on every exit. */
async function build(
  worker: Port,

  values: GalleryValues,
  signal: AbortSignal,
): Promise<Build> {
  signal.throwIfAborted();
  let release: (() => void) | undefined;
  let abort: (() => void) | undefined;
  try {
    return await new Promise<Build>((resolve, reject) => {
      abort = () => {
        reject(new DOMException("Level view closed", "AbortError"));
      };
      signal.addEventListener("abort", abort, { once: true });
      release = worker.request(
        { kind: "build", projection: "source", key: "levels/layout", outfit: [], values },
        (output) => {
          if (output.kind === "build") resolve(output);
          else
            reject(
              new PlayerRefusal(
                "Could not prepare the level; check geometry constraints and resource limits.",
              ),
            );
        },
      );
    });
  } finally {
    if (abort) signal.removeEventListener("abort", abort);
    release?.();
  }
}

/** @param worker - Owned by the launch. @returns Candidate/restore boundary only. */
export function projectionPort(worker: Port): LevelsMaterializer {
  return async (values, signal) => {
    const result = await build(worker, values, signal);
    measure(result.model);
    return result.model;
  };
}
