import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Scene } from "@babylonjs/core/scene";
import type { SiteBatch, SitePoint } from "@scenurgy/settlement-pack";
import { selectedRoadTurn } from "../frontier-contact";
import { inspectResident } from "../resident-sight";
import type { DisplayRow } from "./display-streams";

type Stamp = { readonly epoch: number };
interface Gate {
  accepts(mesh: AbstractMesh): boolean;
  render(submit: () => void): void;
}
const gates = new WeakMap<Scene, Gate>();

/** Opt-in scene only. Wrap Babylon itself, not one of its observers: an
 * observer can be ordered after a shadow pass or throw before afterRender.
 * Ordinary finite scenes still use the base class. */
export class RoadTurnScene extends Scene {
  override render(updateCameras?: boolean, ignoreAnimations?: boolean) {
    const held = gates.get(this);
    if (!held) {
      super.render(updateCameras, ignoreAnimations);
      return;
    }
    held.render(() => {
      super.render(updateCameras, ignoreAnimations);
    });
  }
}

/** Babylon also walks scene.meshes for predicate-free picks. Owning the
 * allocation in that list is not visibility. Physically enabling an
 * off-list candidate must not make it selectable during an observer. */
export class RoadTurnMesh extends Mesh {
  override isEnabled(checkAncestors = true): boolean {
    return super.isEnabled(checkAncestors) && roadVisibility(this, true);
  }
  /** @returns Underlying enabled bit, independent of frame election. */
  armed() {
    return super.isEnabled();
  }
}

/** @param mesh - Actual holder. @param ordinary - Unmodified C/P2 contract.
 * @returns Expected effective membership, never a claim of optical validity. */
export function roadVisibility(mesh: Mesh, ordinary: boolean) {
  return gates.get(mesh.getScene())?.accepts(mesh) ?? ordinary;
}

/** @param scene - Original finite host. @param slot - Common debug label.
 * @returns A normal mesh outside a private turn. */
export function standbyMesh(scene: Scene, slot: string) {
  return scene instanceof RoadTurnScene ? new RoadTurnMesh(slot, scene) : new Mesh(slot, scene);
}

function frame(scene: Scene, pairs: ReadonlyMap<AbstractMesh, SiteBatch>) {
  const data = [...pairs.keys()];
  if (
    !data.length ||
    data.length > 240 ||
    data.some((m) => !(m instanceof RoadTurnMesh) || m.getScene() !== scene || m.isDisposed())
  )
    throw Error("Ineligible road turn");
  const casters = data.filter((m) => {
    const material = pairs.get(m)?.material;
    return material !== "water" && material !== "glass";
  });
  if (!casters.length || casters.reduce((n, m) => n + m.getTotalIndices() / 3, 0) > 262144)
    throw Error("Unsupported road shadow budget");
  Object.freeze(casters);
  Object.freeze(data);
  return Object.freeze({ pairs, main: Object.freeze({ data, length: data.length }), casters });
}
type Frame = ReturnType<typeof frame>;

/** @param scene - Exclusive optical destination with its original walker.
 * @param shadow - Actual map, never an unrelated graph of caster IDs.
 * @param original - Retained finite membership; no surface buffers copied.
 * @param current - Physical readiness and owner lease for this exact turn.
 * @param rendered - Native retirement, only after a whole real scene pass.
 * @returns An additional fence. It cannot independently elect anything. */
export function roadTurnLens(
  scene: RoadTurnScene,
  shadow: RenderTargetTexture,
  original: ReadonlyMap<AbstractMesh, SiteBatch>,
  current: () => boolean,
  rendered: (key: object) => boolean,
) {
  const camera = scene.activeCamera;
  if (!camera || gates.has(scene) || shadow.getScene() !== scene || shadow.getCustomRenderList)
    throw Error("Foreign road camera");
  const finite = frame(scene, new Map(original));
  const frames = new WeakMap<Stamp, Frame>();
  let draw: Frame | undefined,
    proposed: Frame | undefined,
    checked: (() => AbortSignal | undefined) | undefined;
  let painted: Stamp | undefined;
  let busy = false,
    closed = false,
    frozen = false;
  let mainPass = false,
    shadowPass = false,
    inShadow = false,
    bound = false;
  const selected = (): Stamp | undefined => selectedRoadTurn(veto);
  const read = () => {
    if (draw) return draw;
    const key = selected();
    return key ? frames.get(key) : finite;
  };
  const accepts = (mesh: AbstractMesh) => !closed && !!read()?.pairs.has(mesh);
  const empty = { data: [] as AbstractMesh[], length: 0 };
  const candidates = () => {
    if (draw) mainPass = true;
    return closed ? empty : (read()?.main ?? empty);
  };
  const casters = () => {
    if (!draw) return [];
    if (inShadow) shadowPass = true;
    return draw.casters;
  };
  const intact = () =>
    !closed &&
    !scene.isDisposed &&
    scene.activeCamera === camera &&
    !scene.activeCameras?.length &&
    !scene.customRenderFunction &&
    !scene._activeMeshesFrozen &&
    !scene.blockfreeActiveMeshesAndRenderingGroups &&
    !scene.renderingManager.maintainStateBetweenFrames &&
    scene.getActiveMeshCandidates === candidates &&
    scene.pointerDownPredicate === accepts &&
    scene.pointerUpPredicate === accepts &&
    scene.pointerMovePredicate === accepts &&
    scene.shadowsEnabled &&
    shadow.getScene() === scene &&
    shadow.getCustomRenderList === casters;

  /** Final synchronous veto, after the native owner has mounted, measured
   * and transferred the real prior pose. Weak identity, not epoch number. */
  function veto(id: Stamp): AbortSignal | undefined {
    const signal = checked?.();
    if (
      !busy ||
      draw ||
      !proposed ||
      !signal ||
      !intact() ||
      !proposed.main.data.every((m) => m instanceof RoadTurnMesh && m.armed())
    )
      return;
    frames.set(id, proposed);
    return signal;
  }

  // These values are written by Babylon during submit, not by the
  // caller that clears them before dispatch. Read them at return time.
  const observed = (changed: boolean) =>
    mainPass && (!changed || (shadowPass && bound && !inShadow));

  /** The only draw pin. Never credit an observer firing after one camera
   * as if the full scene had returned. Keep both banks on any ambiguity. */
  function render(submit: () => void) {
    if (closed || frozen) return;
    if (draw || busy) throw Error("Nested road render");
    busy = true;
    const key = selected();
    try {
      if (!intact() || !current()) throw Error("Expired road render");
      const next = read();
      if (!next || !next.main.data.every((m) => m.isEnabled() && !m.isDisposed() && m.isVisible))
        throw Error("Missing road membership");
      draw = next;
      mainPass = shadowPass = bound = inShadow = false;
      if (key !== painted) {
        // Before even the first user observer, discard the former camera's
        // cached results. A stale cache is not an active-set witness.
        scene.freeActiveMeshes();
        scene.freeRenderingGroups();
        shadow.resetRefreshCounter();
      }
      submit();
      if (!observed(key !== painted) || !intact() || selected() !== key || !current())
        throw Error("Incomplete road render");
      if (key && key !== painted) {
        painted = key;
        if (!rendered(key)) frozen = true;
      }
    } catch (error) {
      frozen = true;
      throw error;
    } finally {
      draw = undefined;
      busy = false;
    }
  }

  // All registrations precede the first candidate allocation. An
  // independent depth submission between turns could overwrite the old
  // image's shadows. This private map is not an out-of-band warmup pass.
  gates.set(scene, { accepts, render });
  scene.getActiveMeshCandidates = candidates;
  scene.pointerDownPredicate = scene.pointerUpPredicate = scene.pointerMovePredicate = accepts;
  shadow.getCustomRenderList = casters;
  shadow.onBeforeBindObservable.add(
    () => {
      if (!draw || inShadow) throw Error("Off-turn shadow render");
      inShadow = true;
    },
    -1,
    true,
  );
  shadow.onAfterUnbindObservable.add(
    () => {
      bound = inShadow;
      inShadow = false;
    },
    -1,
    true,
  );
  return Object.freeze({
    veto,
    selected,
    idle: () => !busy && !closed && !frozen && painted === selected(),
    painted: () => !!painted && painted === selected(),
    frozen: () => frozen,
    accepts,
    inspect: (eye: SitePoint, direction: SitePoint, limit: number) => {
      const rows = read()?.pairs;
      return rows && !closed ? inspectResident(rows, eye, direction, limit) : null;
    },
    /** Enabling and all fallible callbacks precede the native voter. */
    stage(
      rows: readonly DisplayRow[],
      verify: () => AbortSignal | undefined,
      admit: () => boolean,
    ) {
      if (busy || frozen || !intact() || painted !== selected()) return false;
      busy = true;
      try {
        const pairs = new Map(rows.map((r) => [r.mesh, r.batch] as const));
        if (pairs.size !== rows.length) return false;
        proposed = frame(scene, pairs);
        for (const mesh of pairs.keys()) if (!mesh.isEnabled()) mesh.setEnabled(true);
        checked = verify;
        return intact() && !!verify() && admit();
      } finally {
        proposed = checked = undefined;
        busy = false;
      }
    },
    /** A retired private view cannot fall back to drawing all owned meshes. */
    close() {
      closed = true;
    },
  });
}
