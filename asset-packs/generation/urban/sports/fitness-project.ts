import type { Instance, PageInput, Surface } from "../../contracts";
import { boundsOf, dice } from "../../core/geometry";
import { expand } from "../../core/spatial";
import type { Parcel } from "../frontage";
import { corners } from "../metric";
import { stadiumEntry } from "../venue-access";
import { fitnessProviderId } from "./fitness-stock";
import { fitnessAllowed } from "./fitness-siting";

/** @param plot - The accepted, separate public envelope with its own road.
 * @param input - Exact projected page resolver and inherited context.
 * @param surface - The native dry grade, shared with the source road.
 * @returns The physically fitted approach and equipment floor as one unit.
 * No detached bars, walk decal or pad are published on stock/road rejection.
 * That also leaves the former unoccupied terrain and planting unchanged. */
export async function fitFitnessGround(plot:Parcel,input:PageInput,surface:Surface)
  :Promise<readonly Instance[]|undefined> {
  const placed=plot.fitness;
  if(!placed||input.signal?.aborted)return;
  const {road,gate,datum,floor,width,depth,form}=placed;
  const context=input.contextAt(floor);
  if(!fitnessAllowed(context))return;
  const sourceRoad=road.context??(input.streetContextAt??input.contextAt)(road.at);
  const sourceTransform=sourceRoad.roadWear||sourceRoad.wetness
    ? {routeTransform:{x:road.at.x,z:road.at.z,yaw:road.yaw}} : {};
  const seed=input.map.seed;
  const id=plot.id;
  const [body,host]=await Promise.all([
    input.resolve({id,classId:"fitness-ground",providerId:fitnessProviderId,seed,lod:input.lod,context,
      params:{width,depth,form,
        mirror:dice(seed,id+":left-right")>.5,trim:dice(seed,id+":wearing")>.58},
      ...(input.signal&&{signal:input.signal})}),
    input.resolve({id:road.id,classId:"road",lod:input.lod,seed,route:road.route,context:sourceRoad,
      ...sourceTransform,...(input.signal&&{signal:input.signal})}),
  ]);
  if(body.issue||host.issue||input.signal?.aborted||body.asset.providerId!==fitnessProviderId||
    host.asset.providerId!=="routes:network"||
    body.asset.min.x < -width*.5-.002 || body.asset.max.x > width*.5+.002 ||
    body.asset.min.z < -depth*.5-.002 || body.asset.max.z > depth*.5+.002 ||
    Math.abs(body.asset.min.y)>.004)return;
  const shell={at:{...floor,y:datum},yaw:plot.yaw,meshes:body.asset.meshes};
  const measured=stadiumEntry(gate,shell,{at:road.at,yaw:road.yaw,meshes:host.asset.meshes},
    surface,expand(boundsOf(corners(gate.at,gate.yaw,gate.width,gate.depth)),.19),datum,
    p=>p.every(q=>fitnessAllowed(input.contextAt(q)))&&!input.protectedLand?.(p)&&
      !input.landUseOverlap?.(p,["residential","industrial","service"]), "flush-stone");
  if(!measured)return;
  return [
    {id,classId:"fitness-ground",providerId:fitnessProviderId,source:plot.source,params:body.asset.params,
      ...shell,context},
    {id:id+":pedestrian-link",classId:"public-paving",providerId:"base.public-paving",source:plot.source,
      at:{...gate.at,y:datum},yaw:gate.yaw,meshes:measured.meshes,context,
      params:{width:gate.width,depth:gate.depth,rise:measured.rise,fitnessApproach:true,receiver:road.id}},
  ];
}
