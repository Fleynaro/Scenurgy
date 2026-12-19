import type { EquipmentBody } from "@scenurgy/asset-sdk";
import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { skin } from "./human/rig";
import { Anatomy,xyz } from "./human/anatomy";
import {partition} from "./human/partition";
import type {Measurements} from "./human/parameters";

/** Stable IDs, including the nonvisible proxy construction lattice.
 * The authoring coordinates are decimetres; public points are ALWAYS
 * metres after morph, grounding, stature and bind-axis registration. */
const edition="ara3d.148b8dc2f639.scenurgy-61";
const visible=13380;
const count=19158;

/** @param sculpt - Already admitted body controls on one actor.
 * @param level - The same level as the returned skin draws.
 * Build only in equipment mode, not for a standard body-only request. */
export function sourceChart(sculpt: Measurements,level:number): NonNullable<EquipmentBody["sourceChart"]>{
 const shape=new Anatomy(sculpt);
 if(level!==0&&level!==1&&level!==2)throw Error("Unmapped Ara LOD");
 const entries=Object.fromEntries([...partition(level)].map(([part,row])=>[part,new Uint16Array(row.indices)]));
 return {id:edition,scale:shape.scale,points:shape.points,visibleCount:visible,entries};
}

/** @param body - Exact local wearer passed into the garment provider.
 * @returns Read-only queries, never an opaque serialized function or
 * an address into some previously dressed actor. Do not retain this
 * object across builds. The returned bind tuples include twist joints. */
export function araBinding(body:EquipmentBody){
 const chart=body.sourceChart;
 if(!chart||chart.id!==edition||chart.visibleCount!==visible||chart.points.length!==count*3||
    !Number.isFinite(chart.scale)||chart.scale<=0)
    throw Error("Expected native Ara body and proxy chart");
 const check=(id:number)=>{
    if(!Number.isSafeInteger(id)||id<0||id>=count)throw Error("Invalid Ara reference ID");
 };
 return {
    scale:chart.scale,
    point(id:number){ check(id);return xyz(chart.points,id); },
    skin(id:number):readonly (readonly [string,number])[]{
       check(id);
       const result=skin(id);
       if(typeof result==="string"||!result.length)throw Error("Unweighted Ara cage point");
       return result;
    },
    /** @param part - Native semantic surface, such as rightForearm.
     * @param level - Omit for the exact draw chart of this EquipmentBody.
     * Set a level for physical fit that must be identical as the camera
     * changes detail. All detail levels refer to the same morphed cage;
     * this queries shared index data without creating additional body meshes.
     */
    triangles(part:string,level?:Level):readonly number[]|Uint16Array {
       if(level!==undefined){
         const side=partition(level).get(part);
         if(!side)throw Error("Invalid Ara physical surface "+part);
         return side.indices;
       }
       if(!Object.hasOwn(chart.entries,part))throw Error("Invalid Ara body surface "+part);
       return chart.entries[part]??[];
    },
 };
}
