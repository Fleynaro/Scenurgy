import type { Scene } from "@babylonjs/core/scene";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import {
  createMechanismState,
  MECHANISM_TICKS_PER_SECOND,
} from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismSnapshot } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { DurableId } from "@scenurgy/contracts";
import type { SimulationBookmark } from "@scenurgy/player-sdk";
import type { WorldJournal, WorldMechanismAddress } from "@scenurgy/world";

export function controlAddress(owner: DurableId, control: MechanismControl): WorldMechanismAddress {
  return { owner, occurrencePath: control.path ?? [], controlId: control.id };
}

/** Compile the exact saved command segments; the renderer never accepts an
 * input directly. Restore defaults to the latest command start when a legacy
 * local bookmark lacks a clock, never to an invented completed stroke. */
export function worldMechanismMotion(
  journal: WorldJournal,
  owner: DurableId,
  recipe: string,
  witness: string,
  manifest: MechanismManifest,
  saved?: SimulationBookmark,
) {
  let current = journal.read();
  const tracks = () =>
    manifest.controls.flatMap((control) => {
      const track = current.mechanism(controlAddress(owner, control));
      if (!track) return [];
      if (track.recipe !== recipe)
        throw Error("The saved control belongs to another asset recipe.");
      return [
        {
          id: control.id,
          ...(control.path && { path: control.path }),
          tick: track.startTick,
          from: track.from,
          target: track.to,
        },
      ];
    });
  let changes = tracks();
  const lastCommand = changes.reduce((n, change) => Math.max(n, change.tick), 0);
  const revision = journal.head().revision;
  const bookmark =
    saved?.witness === witness && saved.revision === revision && saved.tick >= lastCommand
      ? saved
      : undefined;
  let tick = bookmark?.tick ?? lastCommand;
  let state = compile();
  function compile() {
    return createMechanismState(manifest, {
      schemaVersion: 1,
      tick,
      changes,
    } satisfies MechanismSnapshot);
  }
  function refresh() {
    const next = journal.read();
    if (next === current) return;
    current = next;
    changes = tracks();
    state = compile();
  }
  return {
    tick: () => tick,
    at(control: MechanismControl) {
      refresh();
      return state.read(control, tick);
    },
    poses() {
      refresh();
      return state.poses(tick);
    },
    moving() {
      refresh();
      return manifest.controls.some((control) => state.read(control, tick).moving);
    },
    advance() {
      refresh();
      if (tick < 2 ** 31) tick++;
      return state.poses(tick);
    },
    snapshot: (): SimulationBookmark => ({
      schemaVersion: 1,
      witness,
      revision: journal.head().revision,
      tick,
    }),
  };
}

export type WorldMechanismMotion = ReturnType<typeof worldMechanismMotion>;

/** Same 60 Hz clock for inspection-only scenes. Native Levels uses the
 * physics step instead; never advance both clocks for the same owner. */
export function mountInspectionClock(
  scene: Scene,
  motion: WorldMechanismMotion,
  current: () => boolean,
  project: (poses: readonly MechanismPose[]) => void,
  refresh: () => void,
) {
  const interval = 1000 / MECHANISM_TICKS_PER_SECOND;
  let previous = performance.now(),
    debt = 0;
  const token = scene.onBeforeRenderObservable.add(() => {
    if (!current()) return;
    const now = performance.now();
    debt = document.hidden ? 0 : Math.min(interval * 3, debt + Math.max(0, now - previous));
    previous = now;
    while (debt >= interval) {
      project(motion.advance());
      debt -= interval;
    }
    refresh();
  });
  return () => {
    scene.onBeforeRenderObservable.remove(token);
  };
}
