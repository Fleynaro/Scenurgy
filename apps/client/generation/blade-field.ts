import "@babylonjs/core/Meshes/thinInstanceMesh";
import { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import type { ViewingQuality } from "../gallery/rendering/quality";
import { TILE, bladeGeometry, stageRoots, groundOwners, type BladeRoot } from "./blade-plan";
import type { FrameData } from "./gateway";
import type { WindowLease } from "./residency";

/** Fade independent leaves, not whole tiles. Opaque depth writes stay
 * correct in either direction of travel. Never move the root or collider. */
class Taper extends MaterialPluginBase {
  constructor(surface: PBRMaterial) {
    super(surface,"TurfTaper",194,{ SCENURGY_TAPER: true },true,true);
  }
  public override getClassName() { return "TurfTaper"; }
  public override getAttributes(attributes: string[]) { attributes.push("bladeTip"); }
  public override getCustomCode(stage: string) {
    return stage === "vertex" ? {
      CUSTOM_VERTEX_DEFINITIONS: "attribute vec3 bladeTip;",
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        vec3 bentTip=mat3(finalWorld)*bladeTip;
        float tuftDistance=distance(vEyePosition.xyz,worldPos.xyz-bentTip);
        worldPos.xyz -= bentTip*smoothstep(4.,7.7,tuftDistance);
        vPositionW=worldPos.xyz;
      `,
    } : null;
  }
}

/** @param scene - The same admitted foreground as the drive or editor view.
 * @param initial - Local display budget, not a generation control.
 * @param wake - One passive editor redraw after lazy shader compilation.
 * @param staged - Pending editor passes, only when this queue changes.
 * @returns A bounded view-only extension. It owns at most nine short-lived
 * tiles, one material and one observer, never a full-window instance draw. */
export function bladeField(scene: Scene, initial: ViewingQuality, wake?: () => void, staged?: (remaining: number) => void) {
  let tier = initial;
  let frame: Pick<FrameData, "instances" | "map" | "lod"> | undefined;
  let origin: WindowLease["origin"] = [0,0];
  let sites: ReturnType<typeof groundOwners> = [];
  const tiles = new Map<string, Mesh | null>();
  let last = "";
  type Survey = ReturnType<typeof stageRoots>;
  const pending: { tx: number; tz: number; key: string; survey: Survey }[] = [];
  let material: PBRMaterial | undefined;
  function reset() {
    for (const tile of tiles.values()) tile?.dispose();
    tiles.clear();
    if (pending.length) staged?.(0);
    pending.length=0;
    last="";
    sites = tier !== "eco" && frame && frame.lod !== 2
      ? groundOwners(frame.instances) : [];
  }
  function build(tx: number, tz: number, roots: BladeRoot[]) {
    if (!frame) return null;
    if (!roots.length) return null;
    const data = bladeGeometry(roots,tx,tz);
    if (!material) {
      material = new PBRMaterial("Living grass",scene);
      material.metallic = 0;
      if (wake) material.onCompiled=wake;
      material.roughness = .89;
      // Both sides of a leaf share the same sky-facing normal. Cull
      // whole field tiles against the frustum, not the back of a blade.
      material.backFaceCulling = false;
      new Taper(material);
    }
    const mesh = new Mesh("Grass "+String(tx)+":"+String(tz),scene);
    const vertices = new VertexData();
    vertices.positions = data.positions;
    vertices.indices = data.indices;
    vertices.normals = data.normals;
    vertices.colors = data.colors;
    vertices.applyToMesh(mesh);
    mesh.setVerticesData("bladeTip",data.tips,false,3);
    // Babylon normally projects eight corners for every instance.
    // The planner already knows each root and the entire stem reach.
    // A single O(n) reduction per incoming tile gives the same conservative
    // frustum envelope without allocating or projecting thousands of boxes.
    const low = new Vector3(Infinity,Infinity,Infinity);
    const high = new Vector3(-Infinity,-Infinity,-Infinity);
    for(const root of roots) {
      const x=root.x-tx*TILE, z=root.z-tz*TILE;
      const pad = root.gx===undefined ? 0 : .044; // .135 m × maximum grade of .32
      low.minimizeInPlaceFromFloats(x-.135,root.y-.004-pad,z-.135);
      high.maximizeInPlaceFromFloats(x+.135,root.y+pad+1.23*root.height,z+.135);
    }
    mesh.doNotSyncBoundingInfo=true;
    mesh.thinInstanceSetBuffer("matrix",data.transforms,16,true);
    mesh.setBoundingInfo(new BoundingInfo(low,high));
    mesh.doNotSyncBoundingInfo=false;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.receiveShadows = false;
    mesh.renderingGroupId = 1;
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.position.set(tx*TILE-origin[0],0,tz*TILE-origin[1]);
    mesh.freezeWorldMatrix();
    return mesh;
  }
  const observer = scene.onBeforeCameraRenderObservable.add(camera => {
    if (!frame || camera !== scene.activeCamera || !sites.length) return;
    const eye = camera.globalPosition;
    const x = Math.floor((eye.x+origin[0])/TILE), z = Math.floor((eye.z+origin[1])/TILE);
    const level = Math.floor(eye.y/TILE);
    const id = String(x)+":"+String(z)+":"+String(level);
    const changed = id!==last;
    if (changed) {
      last=id;
      // Absolute cells remain live across camera motion. Keep an in-flight
      // survey when the adjacent ring still needs that partial tile.
      const nearby = sites.some(s => Math.abs(s.owner.at.y-(level+.5)*TILE)<TILE*1.6);
      const selected = new Map<string, [number,number]>();
      if (nearby) for(let i=x-1;i<=x+1;i++) for(let j=z-1;j<=z+1;j++)
        selected.set(String(i)+":"+String(j),[i,j]);
      for(const [key,mesh] of tiles) if(!selected.has(key)) {
        mesh?.dispose();
        tiles.delete(key);
      }
      for (let n=pending.length-1; n>=0; n--)
        { const job=pending[n]; if(job && !selected.has(job.key)) pending.splice(n,1); }
      for (const [key,[tx,tz]] of selected) {
        if (tiles.has(key) || pending.some(p => p.key===key)) continue;
        const survey=stageRoots(sites,frame.instances,frame.map.seed,tx,tz);
        pending.push({key,tx,tz,survey});
      }
      const fx=(eye.x+origin[0])/TILE, fz=(eye.z+origin[1])/TILE;
      const distance=(p: typeof pending[number]) => (p.tx+.5-fx)**2+(p.tz+.5-fz)**2;
      pending.sort((a,b)=>distance(a)-distance(b));
    }
    if (!pending.length) {
      if (changed) staged?.(0);
      return;
    }
    // Cooperative budget, not a hard real-time guarantee. Check at most
    // 256 candidates at once and upload at most two small tiles per pass.
    // The last synchronous Babylon submission cannot be pre-empted.
    const until=performance.now()+3;
    let uploads=0;
    do {
      const job=pending[0];
      if (!job) break;
      const step=job.survey.next();
      if (step.done) {
        pending.shift();
        const mesh=build(job.tx,job.tz,step.value);
        tiles.set(job.key,mesh);
        if (mesh && ++uploads===2) break;
      }
    } while (performance.now()<until);
    staged?.(pending.length);
  });
  scene.onDisposeObservable.addOnce(() => {
    scene.onBeforeCameraRenderObservable.remove(observer);
    frame=undefined;
    sites=[];
    tiles.clear();
    if (pending.length) staged?.(0);
    pending.length=0;
  });
  return {
    get pending() { return pending.length; },
    /** @param active - Committed foreground only, never queued speculative owners.
     * @param local - The same rebase as every admitted object in the frame. */
    admit(active: Pick<FrameData, "instances" | "map" | "lod">, local: WindowLease["origin"]) {
      frame=active;
      origin=local;
      reset();
    },
    /** @param next - Only transitions across Eco require re-admission. */
    quality(next: ViewingQuality) {
      const restore = (tier==="eco") !== (next==="eco");
      tier=next;
      if (restore) reset();
    },
  };
}
