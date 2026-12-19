import { sealNumericMeshBuffer, type GalleryModel } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, type DurableId } from "@scenurgy/contracts";
import { buildDressedLevel } from "./dressing";
import { surveyedLayout } from "./layout";
import type { Detail } from "./modules";

/** Private review candidate, in already placed metric coordinates.
 * It carries mechanical stock only; never supply a visible/LOD mesh here. */
interface Candidate {
  readonly frame: DurableId;
  readonly owner: DurableId;
  readonly collision: {
    readonly positions: Float32Array<ArrayBuffer>;
    readonly indices: Uint16Array<ArrayBuffer>;
  };
}

/** Keep all authored triangles, in order, below the native 40,000-element
 * ceiling. 39,996 is the largest multiple of nine accepted by that limit.
 * At most 13,332 distinct (unwelded) vertices occur in one portion. */
const portion = 39_996;
const frame = parseDurableId("walk:mb2-sdestroyer", "");
const covered = Object.freeze({ min: Object.freeze([-70, -20, -90] as const),
  max: Object.freeze([70, 80, 90] as const) });

/** Split only at face boundaries; retain authored winding, exact Float32
 * coordinates, and separate identities for shell and cargo dressing.
 * @param contact One mechanically generated stock stream.
 * @param family Stable owner namespace; not an original per-face part ID.
 * @returns Detached arrays with no view into render or source data. */
function partition(contact: Float32Array, family: "shell" | "cargo"): Candidate[] {
  if (contact.length === 0 || contact.length % 9 !== 0)
    throw new RangeError("Incomplete MB2 static contact stream");
  const parts: Candidate[] = [];
  for (let at=0; at<contact.length; at+=portion) {
    const positions = new Float32Array(contact.subarray(at, at+portion));
    const indices = Uint16Array.from({ length: positions.length/3 }, (_,i)=>i);
    const suffix=String(parts.length).padStart(2,"0");
    const owner=parseDurableId("walk:mb2-"+family+"-"+suffix,"");
    parts.push({frame,owner,collision:{positions,indices}});
  }
  return parts;
}

/** Host digest independent of any later array/identity nominated by a
 * consumer. The receiver separately captures and verifies the collision.
 * @param part Trusted builder-owned stock, before candidates are detached.
 * @returns Framed pin, including the exact numeric envelope element widths. */
async function pin(part:Candidate) {
  const {positions,indices}=part.collision;
  return Object.freeze({frame:part.frame,owner:part.owner,digest:await canonicalHash({
    positions:await sealNumericMeshBuffer(positions),
    indices:await sealNumericMeshBuffer(indices),
  })});
}

/** Prepare all static solids of the PRIVATE authored inspection scene.
 * Coverage is restricted to that explicit local snapshot, not inferred
 * from render bounds, incomplete original geometry, or a World binding.
 * Existing hatch frames remain; movable leaves are not instantiated in
 * either scene stream. No automated door behavior is implied.
 * @param detail Visual LOD only; persistence and collider bytes are unchanged.
 * @returns Display projection, initial native grant, and detached claimants.
 * A caller owns validation, scene registration, current stamp and cleanup. */
export async function preparePrivateWalkthrough(detail:Detail) {
  const layout={...surveyedLayout(),rigged:new Set<string>()};
  const source=buildDressedLevel(detail,layout);
  const staticStock=[
    ...partition(source.contact.subarray(0,source.shellContactElements),"shell"),
    ...partition(source.contact.subarray(source.shellContactElements),"cargo"),
  ];
  const totalBytes=staticStock.reduce((sum,c)=>sum+c.collision.positions.byteLength+c.collision.indices.byteLength,0);
  if (staticStock.length>16||totalBytes>2*1024*1024||
      source.contact.some((x,i)=>!Number.isFinite(x)||x<covered.min[i%3]!||x>covered.max[i%3]!))
    throw new RangeError("MB2 walkthrough exceeds authored collision bounds");

  const grant=Object.freeze({
    frame,epoch:1,tick:1,covered,
    pins:Object.freeze(await Promise.all(staticStock.map(pin))),
  });
  const candidates=staticStock.map(({owner,frame,collision})=>({
    owner,frame,collision:{
      positions:new Float32Array(collision.positions),
      indices:new Uint16Array(collision.indices),
    },
  }));
  const model: GalleryModel={meshes:source.meshes};
  return {grant,candidates,model,ports:source.ports,contact:source.contact};
}
