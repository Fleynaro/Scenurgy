import { parseLocalId } from "@scenurgy/contracts";
import type { Instance } from "../contracts";
import { dice } from "../core/geometry";
import { foliageMap } from "../core/foliage";

/** Longitudinal s starts at the end of the entry taper, q is across the drive. */
export type CourtPoint = readonly [s:number,y:number,q:number];
export type CourtFace = readonly [CourtPoint,CourtPoint,CourtPoint,CourtPoint];
type Bank = -1|1;
const banks=[-1,1] as const;
const edge=5.70, aisle=3.02, rise=.23;
export const estateThroatLead=2.16, estateThroatMouth=1.9;
// The production vehicle test independently measures wheel and body motion
// against these courses. No fixture poses or world locations enter generation.
const lastTire=31.05, safeBodyEnd=31.9;
export const estateBankSizes=[6,5,4,3] as const;
export type EstateBankSize=(typeof estateBankSizes)[number];
/** Each removed space gives its complete interval back to the site. The
 * last tyre and body reserve move with the turning head, not towards the
 * last parked car. The original five-space geometry stays byte-identical. */
export const estateBankShortening=(spaces:EstateBankSize)=>(5-spaces)*5.56;
const gaps=[[.10,1.10],[5.49,6.03],[10.61,11.58],[16.16,17.13],[21.73,23.06],[27.29,28.62]] as const;

/** @returns One strip with upward winding in the common long-court frame. */
function strip(s0:number,s1:number,bank:Bank,i0:number,i1:number,o0:number,o1:number,y=rise):CourtFace{
  const a=bank>0?i0:-o0,b=bank>0?o0:-i0,c=bank>0?o1:-i1,d=bank>0?i1:-o1;
  return [[s0,y,a],[s0,y,b],[s1,y,c],[s1,y,d]];
}

/** @param lo - First longitudinal station. @param hi - Last station.
 * @param bank - Side of the signed vehicle axis. @param wanted - Measured
 * slightly crumbled width at each endpoint. @returns Four true corners. */
function soil(lo:number,hi:number,bank:Bank,wanted:readonly[number,number]):CourtFace {
  return strip(lo,hi,bank,wanted[0],wanted[1],edge,edge,.035);
}

/** @param bank Signed side of the private taper. @param from First planted
 * inlet course. @param to Last planted inlet course. @returns Graded mineral
 * fill between the existing asphalt and the pocket, with no second lip.
 * Share both horizontal seams with the lane/table and undisturbed soil. */
function throatBatter(bank:Bank,from:number,to:number):CourtFace[] {
  const lip=(s:number)=>estateThroatMouth+(aisle-estateThroatMouth)*(1+s/estateThroatLead);
  const cuts:readonly (readonly[s:number,toe:number,y:number])[]=[
    [-estateThroatLead,2.8,rise],
    // Blend into the existing high table without a contact-culling slope.
    [-estateThroatLead+.11,2.35,.145],
    [from,2.35,.035],[to,3.54,.035],
    [-.18,aisle+.69,.022],[0,aisle+.70,rise],
  ];
  const pieces:CourtFace[]=[];
  for(const [i,left] of cuts.entries()){
    const right=cuts[i+1];if(!right)break;
    const [s0,q0,y0]=left,[s1,q1,y1]=right;
    const a=strip(s0,s1,bank,lip(s0),lip(s1),q0,q1);
    // Upper ridge remains the native lane at .23 m. The outer two
    // corners meet the existing inlet soil and keep runoff outside the lane.
    const low=(v:CourtPoint,y:number):CourtPoint=>[v[0],y,v[2]];
    pieces.push(bank>0?[a[0],low(a[1],y0),low(a[2],y1),a[3]]
      :[low(a[0],y0),a[1],a[2],low(a[3],y1)]);
  }
  return pieces;
}

/** @param run - Available surveyed straight course in metres. @param seed -
 * The resolver's stable stock seed. @returns Occupied asphalt, flush open
 * shoulders, bearing garden soil and interrupted concrete curbs. The vehicle
 * spine never cuts through a bed. Granular strips are flush with the aisle;
 * neither a tyre path nor a bumper overhang sees a raised cross obstruction. */
export function longEstatePockets(run:number,seed:number, spaces:EstateBankSize=5){
  const shorter=estateBankShortening(spaces);
  const parking:CourtFace[]=[], shoulders:CourtFace[]=[], turn:CourtFace[]=[], ground:CourtFace[]=[], curbs:CourtFace[]=[], batter:CourtFace[]=[];
  const chance=(k:string)=>dice(seed,"pocket:"+k);
  const first:Bank=chance("garden-side")<.5?-1:1;
  const stop=Math.max(safeBodyEnd-shorter,run-.72);
  const curbWidth=.14;
  function curb(bank:Bank,s0:number,s1:number,q0:number,q1:number){
    const cap=.283,base=.038;
    curbs.push(strip(s0,s1,bank,q0,q1,q0+curbWidth,q1+curbWidth,cap));
    for(const dy of [0,curbWidth]){
      const x0=bank*(q0+dy),x1=bank*(q1+dy),a:CourtFace=[[s0,base,x0],[s0,cap,x0],[s1,cap,x1],[s1,base,x1]];
      const inward=(bank===1)===(dy===0);
      curbs.push(inward?a:[a[3],a[2],a[1],a[0]]);
    }
  }
  for(const bank of banks){
    // The driveway neck is narrower than its lot reservation. Its tapered
    // cheek has room for a short patch without narrowing the public table.
    const near=bank===first;
    const firstBreak=near?1:2;
    const lastBreak=spaces===6?(near?4:5):spaces===5?(near?3:4):spaces===4?3:-1;
    let last=0;
    for(const [which,[lo,hi]] of gaps.entries()){
      if(which!==firstBreak&&which!==lastBreak)continue;
      const delay=.06+.07*chance(String(bank)+":"+String(which)),start=lo+delay,end=hi-.045;
      const neck1=aisle+.44+.5*chance("shoulder-start:"+String(which));
      const neck2=aisle+.24+.57*chance("shoulder-end:"+String(bank));
      // A trapezoid of compacted screenings separates two tarmac pockets;
      // it is a flush repair, not artificial striping or a wheel stop.
      parking.push(strip(last,start,bank,aisle,aisle,edge,edge));
      parking.push(strip(start,end,bank,aisle,aisle,neck1,neck2));
      shoulders.push(strip(start,end,bank,neck1,neck2,edge,edge));
      last=end;
    }
    const endBay=27.51-shorter;
    parking.push(strip(last,endBay,bank,aisle,aisle,edge,edge));
    // The broad final turn runs on a pair of flared pockets, not on both
    // original asphalt corners. This profile stays beyond both tire hands.
    // Retain full breadth while the last occupied bay is still exposed.
    const tail:readonly (readonly[number,number])[]=[
      [endBay,edge],[28.10-shorter,edge],[29-shorter,5.08],[30-shorter,4.78],[30.68-shorter,4.19],[lastTire-shorter,4.04],
      [Math.min(stop-.20,31.70-shorter),aisle+.30+(near?.18:0)],[stop,aisle+.22+(near?.16:0)],
    ];
    for(let i=1;i<tail.length;i++){
      const a=tail[i-1],b=tail[i];if(!a||!b)continue;
      turn.push(strip(a[0],b[0],bank,aisle,aisle,a[1],b[1]));
      if(i<=2)continue;
      // The outside corner drops from the tire-bearing surface onto the
      // true planted soil. No unsupported vertical wall under the canopy.
      const soft=soil(a[0],b[0],bank,[a[1],b[1]]);
      const wet=(q:CourtPoint):CourtPoint=>[q[0],rise,q[2]];
      ground.push(bank>0?[wet(soft[0]),soft[1],soft[2],wet(soft[3])]:[soft[0],wet(soft[1]),wet(soft[2]),soft[3]]);
    }
    ground.push(strip(stop,run,bank,0,0,edge,edge,.060));
    // Curb outside the *body*, not just outside the tyre. No curb at the
    // inner edge of the taper or at bays with a proud rear bumper swing.
    curb(bank,30.23-shorter,31.08-shorter,5.54,5.08);
    curb(bank,31.08-shorter,stop,5.08,4.72);
    const inlet=near?[-1.91,-.22]:[-1.98,-.53];
    const s0=inlet[0]??-1.91,s1=inlet[1]??-.22;
    ground.push(soil(s0,s1,bank,[2.35,3.54]));
    curb(bank,s0,s1,2.38,3.57);
    batter.push(...throatBatter(bank,s0,s1));
  }
  // The concrete toe lies on the rear strip, safely after the entire turn.
  const rearEnd=Math.min(run,stop+.15), across=.23+chance("joint")*.3;
  for(const [x0,x1] of [[-edge,-across],[across,edge]] as const){
    curbs.push([[stop,.257,x0],[stop,.257,x1],[rearEnd,.257,x1],[rearEnd,.257,x0]],
      [[stop,.05,x0],[stop,.257,x0],[stop,.257,x1],[stop,.05,x1]]);
  }
  return {parking,shoulders,turn,ground,curbs,batter,stop,first};
}

/** @param paving - The installed parking occurrence in its native signed frame.
 * @param seed - Same resolver stock seed used for the end-bed footprint.
 * @param lod - Keep primary tufts at Mid; no extra foliage packet at Far.
 * @returns A shallow independent clump layer rooted within the same beds.
 * Its triangles are not part of public-paving and cannot support a car. */
export function longEstatePocketPlants(paving:Instance,seed:number,lod:0|1|2):Instance|undefined {
  const {run,apron,layout,edgeVariant}=paving.params??{},context=paving.context;
  if(layout!=="long-estate-parking"||typeof run!=="number"||typeof apron!=="number"||lod===2||
    !paving.meshes.some(m=>m.part==="estate-pocket-soil")||!context||
    (context.snow??0)>.54||(context.winter??0)>.71||(context.plantCover??1)<=0)return;
  const perBank = paving.params?.perBank;
  const shorter=estateBankShortening(perBank===3||perBank===4||perBank===6?perBank:5);
  const stop=Math.max(safeBodyEnd-shorter,run-.72),pivot=(run-2.16-apron)/2;
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],uv:number[]=[],indices:number[]=[];
  const key="estate-edge:plant:", plants=(seed+Number(edgeVariant??0)*811)>>>0;
  const roll=(i:number,axis:string)=>dice(plants,key+String(i)+axis);
  const reach=run-stop;
  function tuft(s:number,q:number,i:number,y:number,maxWidth:number){
    const height=(.22+.25*roll(i,"height"))*(1-.45*(context?.winter??0));
    const width=Math.min(maxWidth,.13+.12*roll(i,"width"));
    const rotation=roll(i,"angle")*Math.PI*2;
    const hue=roll(i,"hue"),tile=hue>.88?.5:hue>.38?.25:0;
    for(let j=0;j<3;j++){
      const a=rotation+j*Math.PI/3,dx=Math.cos(a)*width,dz=Math.sin(a)*width;
      const b=positions.length/3;
      // Root bends within the corridor, never grows over a refuge or curb.
      for(const [d,h,u] of [[-1,0,.002],[-1,height,.002],[1,0,.248],[1,height,.248]] as const){
        positions.push(q+d*dx,y+h,pivot-s+d*dz); normals.push(0,1,0);
        colors.push(.13+.10*hue,.25+.18*hue,.067+.065*hue,1);uv.push(tile+u,h===0?.996:.286);
      }
      indices.push(b,b+1,b+2,b+1,b+3,b+2,b+2,b+1,b,b+2,b+3,b+1);
    }
  }
  for(let i=0;i<42;i++){
    const x=(roll(i,"q")-.5)*10.85;
    const s=stop+.22+Math.max(0,reach-.40)*roll(i,"s");
    if(lod===1&&i%2 || roll(i,"cover")>(context.plantCover??1))continue;
    tuft(s,x,i,.060,Math.min(.22,run-s-.025,s-stop-.08));
  }
  for(const bank of banks)for(let k=0;k<12;k++){
    const i=42+k+(bank>0?12:0);
    if(lod===1&&k%2 || roll(i,"cover")>(context.plantCover??1))continue;
    // Inlet corners are at a uniform surveyed height. The strip stays
    // wholly outside both the tapered concrete lip and the footway.
    tuft(-1.68+1.00*roll(i,"s"),bank*(3.74+1.58*roll(i,"q")),i,.035,.16);
  }
  if(!positions.length)return;
  const part=parseLocalId("pocket-tufts","/paving");
  return {id:paving.id+":green-edge",...(paving.source!==undefined&&{source:paving.source}),at:paving.at,yaw:paving.yaw,classId:"grass",
    providerId:"generation:long-estate-green-edge",context,meshes:[{
      part,material:"garden-foliage",color:[1,1,1],roughness:.94,frontFacesOnly:true,
      positions:new Float32Array(positions),normals:new Float32Array(normals),colors:new Float32Array(colors),
      indices:new Uint16Array(indices),surfaceMap:foliageMap(uv),
    }]};
}
