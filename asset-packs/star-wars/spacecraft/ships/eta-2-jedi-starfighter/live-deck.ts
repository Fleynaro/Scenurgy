import type { GalleryGeometryQuality, GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { PanelWriter, add, mul } from "../../shared/panel-writer";

/** The Actis has two authentic, unequal manufacturing frames: metres in the
 * v9 hero stock and metres in the furnished procedural flight capsule. Never
 * reposition the exterior or the original seat to force their panels to fit. */
type Frame = "flight" | "source";
type Coat = "cast" | "seal" | "bevel" | "key" | "glass" | "warn" | "reserve" | "fault";
const finish: Record<Coat, [readonly [number,number,number],number,number,GalleryStock]> = {
 cast:[[.24,.232,.202],.42,.60,"cast"], seal:[[.105,.095,.086],.04,.82,"rubber"],
 bevel:[[.49,.47,.40],.72,.35,"metal"], key:[[.32,.30,.24],.16,.52,"enamel"],
 glass:[[.075,.152,.135],.19,.25,"glass"], warn:[[.34,.075,.035],.11,.36,"ceramic"],
 reserve:[[.12,.28,.27],.10,.36,"ceramic"], fault:[[.34,.19,.075],.11,.36,"ceramic"],
};

/** Stock and moving owners are independent. Same-finish subpieces inside an
 * owner share a buffer; a yoke can move without dragging its socket or bezel. */
class Tools extends PanelWriter<null,Coat> {
 protected coat:Coat="cast";
 set(c:Coat){this.coat=c;}
}
interface Settings { readonly length:number; readonly gripSpacing:number; readonly seatSlide:number; readonly upholstery:boolean; readonly lights:boolean; }
const legacy=new Set(["port.grip","starboard.grip","cockpit.displays","well.left.grip","well.right.grip","well.left.gripTrim","well.right.gripTrim","well.left.lamps","well.right.lamps"]);
/** Eliminate only replaced grip/light ranges. Legacy material batches share
 * geometry with the airframe: slice index ranges, not whole draw calls. */
function keepStatic(mesh:GalleryMesh):GalleryMesh[] {
 if (!mesh.surfaces?.length) return legacy.has(mesh.part)?[]:[mesh];
 const kept=mesh.surfaces.filter(s=>!legacy.has(s.part));
 if(kept.length===mesh.surfaces.length)return [mesh];
 if(!kept.length)return [];
 const indices=new (mesh.indices.constructor as typeof Uint16Array)(kept.reduce((n,r)=>n+r.indexCount,0));
 let index=0;
 const surfaces=kept.map(s=>{const firstIndex=index;indices.set(mesh.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount),index);index+=s.indexCount;return {...s,firstIndex};});
 return [{...mesh,indices,surfaces}];
}
/** Forward is +Z, viewed from the lower aft edge of the bubble. Dimensions
 * below are in metres. The side pods leave the centre/bottom porthole clear.
 * Each screen is exactly one four-corner, pilot-facing sheet for dynamic ink.
 * Behind it is a separate tilted, bevelled casting with four captive screws. */
export function installActisDeck(model:GalleryModel, p:Settings, frame:Frame, lod:number, quality:GalleryGeometryQuality="high"):GalleryModel {
 if(!p.upholstery || lod===2)return model;
 const exact=frame==="source", scale=p.length/5.47;
 const detail=lod===1?8:quality==="ultra"?28:quality==="high"?20:quality==="eco"?8:14;
 const high=lod===0&&detail>=14, fine=lod===0&&detail>=20;
 const meshes=model.meshes.flatMap(keepStatic);
 const anchor=[0,exact?.16:1.168,exact?-.14:-.312] as const;
 const at=(x:number,y:number,z:number):Vec3=>add(anchor,[x,y,z]);
 const eye:Vec3=exact?[0,.365,-.718+p.seatSlide/1000]:[0,1.38,-.975+p.seatSlide/1000];
 // The source canopy is narrower than its flight counterpart at the sill.
 const spread=exact?.252:.267;
 const emit=(part:string,draw:(g:Tools)=>void)=>{
  const writer=new Tools(part,null,lod,scale);
  const geom=writer.build(draw);
  for(const [index,b] of geom.entries()){
   const coat=b.id.slice(b.id.lastIndexOf(".")+1) as Coat;
   const [color,metallic,roughness,stock]=finish[coat];
   // Multiple rigid coatings on a moving owner use child suffixes; static
   // panels are batched by finish, screens never share a render target.
   const owner=index===0?part:part+"."+coat;
   meshes.push({part:owner,material:"actis."+coat,color,metallic,roughness,stock,
    stockStrength:coat==="glass"?.08:.36,weathering:coat==="cast"?.18:.03,
    weatheringScale:14,positions:b.positions,normals:b.normals!,indices:b.indices});
  }
 };
 for(const side of [-1,1]){
  const port=side<0,x=side*spread, w=port?.173:.145,h=port?.118:.127;
  // Screen normal points aft and upward, and each bank toes inward. Tangents
  // form an orthonormal pair so the rectangle stays metric under the tilt.
  const yaw=-side*.24, tilt=.36, cs=Math.cos(yaw),sn=Math.sin(yaw);
  const u:Vec3=[cs,0,sn],v:Vec3=[-sn*Math.sin(tilt),Math.cos(tilt),cs*Math.sin(tilt)];
  const n:Vec3=[sn*Math.cos(tilt),Math.sin(tilt),-cs*Math.cos(tilt)];
  const origin=at(x,port?0:-.018,port?.012:0);
  const f=(xx:number,yy:number,d:number):Vec3=>add(origin,add(mul(u,xx),add(mul(v,yy),mul(n,d))));
  const root=port?"actis.port":"actis.starboard";
  emit(root+".pod",g=>{
   // Lower nacelle has a flared base, rolled lip and soft gasket with a
   // rectangular aperture. No polygon bisects the readable front.
   g.set("cast");
   const rings=[[-.056,.94,.87],[-.018,1.14,1.13],[.001,1.1,1.09]] as const;
   for(let j=1;j<rings.length;j++){
    const [d0,s0,t0]=rings[j-1]!,[d1,s1,t1]=rings[j]!;
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]] as const;
    for(let i=0;i<4;i++){const [a,b]=corners[i]!,[c,d]=corners[(i+1)%4]!;
     g.sheet(add(mul(u,(a+c)/2),mul(v,(b+d)/2)),f(a*w*s0/2,b*h*t0/2,d0),f(c*w*s0/2,d*h*t0/2,d0),f(c*w*s1/2,d*h*t1/2,d1),f(a*w*s1/2,b*h*t1/2,d1));}
   }
   for(const s of [-1,1]){
    g.set("seal");g.tube(f(-w*.54,s*h*.53,.001),f(w*.54,s*h*.53,.001),.006,.006,detail);
    g.tube(f(s*w*.53,-h*.51,.001),f(s*w*.53,h*.51,.001),.006,.006,detail);
    if(high){g.set("bevel");g.tube(f(-w*.51,s*h*.56,-.001),f(w*.51,s*h*.56,-.001),.0025,.0025,detail);}
    if(fine)for(const e of [-1,1]){g.set("bevel");g.tube(f(s*w*.51,e*h*.515,-.001),f(s*w*.51,e*h*.515,.005),.0032,.0032,10);}
   }
   // Rear bracket follows the footwell shoulder; not a floating screen.
   g.set("cast");g.tube(f(0,-h*.31,-.034),at(x+side*.071,-.135,.045),.039,.028,detail);
  });
  const role=port?"radar":"target";
  emit("actis.live.screen."+role,g=>{g.set("glass");// The gasket and corner retainers overlap the optical substrate; the
   // illuminated phosphor is the unobstructed aperture inside that trim.
   const ax=w/2-.0045,ay=h/2-.0045;
   g.sheet(n,f(-ax,-ay,.007),f(ax,-ay,.007),f(ax,ay,.007),f(-ax,ay,.007));});
  // Banks remain asymmetric: port has the recoil-isolated warning cluster;
  // starboard carries a pair of tall sealed pilot annunciators.
  for(const [i,t] of (port?["threat"]:["boost","damage"]).entries()){
   const lamp=port?"warn":i===0?"reserve":"fault",bx=(i-.4)*.039;
   emit(root+".socket."+t,g=>{g.set("key");g.tube(f(bx,h*.67,-.013),f(bx,h*.67,.004),.013,.011,detail);});
   if(p.lights)emit("actis.live.lamp."+t,g=>{g.set(lamp);g.tube(f(bx,h*.67,.004),f(bx,h*.67,.009),.0085,.007,detail);});
  }
  const spacing=(p.gripSpacing-482)*.0005;
  const px=side*((exact?.263:.192)+spacing),grip=at(px,exact?-.20:-.215,exact?-.22:-.233);
  const hand=(x:number,y:number,z:number)=>add(grip,[x,y,z]);
  emit(root+".gimbal",g=>{
    g.set("cast");g.tube(hand(0,-.013,0),hand(0,0,0),.037,.033,detail);
    g.set("seal");g.tube(hand(0,0,0),hand(0,.021,-.003),.028,.018,detail);
  });
  emit(port?"actis.live.throttle":"actis.live.stick",g=>{
   g.set("bevel");g.tube(hand(0,.011,-.001),hand(0,.088,-.020),.012,.013,detail);
   // Port palm lever is transverse and pill-shaped; starboard pitch/yaw
   // yoke is an open, leather-ribbed arch. They are not mirrored joysticks.
   if(port){
    g.set("seal");g.tube(hand(-.043,.093,-.02),hand(.046,.093,-.02),.018,.021,detail);
    if(high)for(let k=-2;k<=2;k++)g.tube(hand(k*.013,.093,-.02),hand(k*.013+.002,.093,-.02),.020,.020,detail);
   } else{
    g.set("seal");
    for(const s of [-1,1]){
     g.tube(hand(0,.081,-.019),hand(s*.037,.095,-.025),.010,.012,detail);
     g.tube(hand(s*.037,.095,-.025),hand(s*.042,.166,-.044),.015,.014,detail);
     if(high)for(let i=1;i<=4;i++)g.tube(hand(s*(.037+.001*i),.093+i*.014,-.025-i*.0038),hand(s*(.037+.001*i),.096+i*.014,-.026-i*.0038),.016,.016,detail);
    }
    g.set("key");g.tube(hand(-.042,.166,-.044),hand(.042,.166,-.044),.010,.010,detail);
   }
  });
  if(high)emit(root+".vent",g=>{
   // Gills sit behind the instrument cowl, revealing a dark plenum through
   // real slots. Near-only lips catch grazing light without painted shadows.
   const loc=at(side*(spread+.055),-.079,-.102);
   g.set("seal");g.box(loc,[.070,.018,.099],.12);
   g.set("bevel");for(let i=0;i<(fine?9:5);i++){const z=-.04+i*(fine?.010:.019);
    g.box(add(loc,[0,.012,z]),[.056,.006,.003],-.28);}
  });
 }
 return {...model,meshes,cameraLocations:[...(model.cameraLocations??[]),{id:"actis-instruments",label:"Pilot instruments",description:"Between the split Actis display pods, looking forward through the fork.",eye:mul(eye,scale),target:mul(at(0,.014,.08),scale),fov:1.06,owners:["actis.live.screen.radar","actis.live.stick"]}]};
}
