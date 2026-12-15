import { parseLocalId, type LocalId } from "@scenurgy/contracts";
import type { Context, Instance, ResolveRequest } from "../contracts";
import { dice } from "../core";
import { panelDoors } from "../resolver/regional";

type Colour = readonly [number, number, number];
type Point = readonly [number, number, number];
type Wall = readonly [Point, Point, Point];
const h = 0.34;
const w = 0.78;

export function clearQuarterEntry(context?: Context) {
  return context?.region === "russia" && (context.era === undefined || context.era === "modern") &&
    (context.urbanDetail ?? 1) >= 0.44;
}

/** Read an entrance route apart from its shared slab, using weathered fired
 * clay, warm slabs or grey repair concrete. This never recolours a lane or
 * a public kerb. Snow changes finish, not the occupied geometry. */
export function quarterEntryColour(context: Context, seed: number, str: string): Colour {
  const use = dice(seed, str + ":entrance-finish"), cost = context.cost ?? 0.48;
  const base: Colour = use < 0.34 ? [0.47,0.41,0.33]
    : use < 0.79 + cost * 0.15 ? [0.56,0.43,0.32] : [0.44,0.43,0.39];
  const rain = (context.wetness ?? 0) * 0.11, snow = (context.snow ?? 0) * 0.59;
  return [ base[0]*(1-snow) + snow*0.76-rain, base[1]*(1-snow)+snow*0.77-rain,
    base[2]*(1-snow)+snow*0.76-rain ];
}

function nearbyWall(b: Instance, x: number, y: number, z: number) {
  const faces: Wall[] = [];
  for (const m of b.meshes) {
    if (m.stock !== "concrete" && m.stock !== "brick" && m.stock !== "plaster") continue;
    const p = (i: number): Point => [Number(m.positions[i*3]),Number(m.positions[i*3+1]),
      Number(m.positions[i*3+2])];
    for (let j=0;j<m.indices.length;j+=3) {
      const a=p(Number(m.indices[j])), c=p(Number(m.indices[j+1])), d=p(Number(m.indices[j+2]));
      if (Math.abs(a[2]-c[2])+Math.abs(a[2]-d[2])>0.005 || Math.abs(a[2]-z)>0.95 ||
          Math.max(a[0],c[0],d[0])<x-2.65 || Math.min(a[0],c[0],d[0])>x+2.65 ||
          Math.max(a[1],c[1],d[1])<y-0.56 || Math.min(a[1],c[1],d[1])>y+0.56) continue;
      if ((c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0])<=1e-6) continue;
      faces.push([a,c,d]); // Project only actual nearly vertical exterior masonry.
    }
  }
  return faces;
}

function wallAt(faces: readonly Wall[], x: number, y: number) {
  let z = -Infinity;
  for (const [a,b,c] of faces) {
    const e=(m:Point,n:Point)=>(n[0]-m[0])*(y-m[1])-(n[1]-m[1])*(x-m[0]);
    if (e(a,b)>-1e-5 && e(b,c)>-1e-5 && e(c,a)>-1e-5) z=Math.max(z,a[2]);
  }
  return z;
}

const cells: Readonly<Record<string, readonly string[]>> = {
  "П":["1111","1001","1001","1001","1001"], "О":["0110","1001","1001","1001","0110"],
  "Д":["0110","0101","0101","1111","1001"], "Ъ":["1100","0100","0110","0101","0110"],
  "Е":["1111","1000","1110","1000","1111"], "З":["1110","0001","0110","0001","1110"],
  0:["0110","1001","1001","1001","0110"],1:["0100","1100","0100","0100","1110"],
  2:["0110","1001","0010","0100","1111"],3:["1110","0001","0110","0001","1110"],
  4:["1010","1010","1111","0010","0010"],5:["1111","1000","1110","0001","1110"],
  6:["0111","1000","1110","1001","0110"],7:["1111","0010","0010","0100","0100"],
  8:["0110","1001","0110","1001","0110"],9:["0110","1001","0111","0001","1110"],
};

/** @param b - Accepted native apartment, including its real façade triangles.
 * @param r - Its same resolver request. @returns One enamel/porcelain batch
 * mounted only where all nine contact samples reach the same supporting
 * exterior wall. Address is the actual ordered entry index, not an invented
 * street or commercial purpose. No free-standing obstruction or new collider. */
export function quarterEntryPlates(b: Instance, r: ResolveRequest, lod: number): Instance | undefined {
  if (lod >= 2 || !clearQuarterEntry(b.context) || r.providerId !== b.providerId) return;
  const entries = panelDoors(r);
  if (!entries) return;
  const positions: number[] = [], normals: number[] = [], colours: number[] = [], indices: number[] = [];
  const surfaces: { part: string; slot: LocalId; firstIndex: number; indexCount: number }[] = [];
  const at = (x: number,y: number,z: number,width: number,height: number,c: Colour) => {
    const i = positions.length / 3, a = width/2, k = height/2;
    positions.push(x-a,y-k,z,x+a,y-k,z,x+a,y+k,z,x-a,y+k,z);
    for (let n=0;n<4;n++){normals.push(0,0,1);colours.push(...c,1);}
    indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  const hint = dice(r.seed,b.id+":porcelain") < 0.72;
  const finish: Colour = hint ? [0.048,0.172,0.233] : [0.54,0.49,0.37];
  const contrast: Colour = hint ? [0.76,0.81,0.76] : [0.09,0.095,0.069];
  function text(letters: string,x: number,y: number,z: number,step: number) {
    const left = x - 0.5 * (letters.length*5-2) * step;
    // This font only supports the fixed single-code-unit Cyrillic and ASCII glyphs above.
    for (let i = 0; i < letters.length; i++)
      for (const [line, row] of (cells[letters.charAt(i)] ?? []).entries())
        for (let col = 0; col < row.length; col++)
          if (row.charAt(col) === "1") at(left + (5*i+col)*step, y+(2-line)*step,z,step*1.01,step*1.01,contrast);
  }
  for (const [i,e] of [...entries].sort((x,y)=>x.threshold[0]-y.threshold[0]).entries()) {
    const [ex,ey,ez]=e.threshold, y=ey+1.46;
    const faces=nearbyWall(b,ex,y,ez);
    if (!faces.length) continue;
    const direction = dice(r.seed,e.id+":outside")<0.57 ? 1 : -1;
    let found: Point | undefined;
    for (const dy of [0.00,0.18,-0.16]) {
      for (const sign of [direction,-direction]) {
        const x=ex+sign*(e.usableWidth/2+w/2+0.22);
        const sample = [-1,0,1].flatMap(v=>[-1,0,1].map(u=>wallAt(faces,x+u*w/2,y+dy+v*h/2)));
        const z=Math.max(...sample);
        if (Number.isFinite(z) && z-Math.min(...sample)<=0.0021) {
          found=[x,y+dy,z]; break;
        }
      }
      if(found) break;
    }
    if (!found) continue;
    const [x,yy,z] = found, firstIndex = indices.length;
    at(x,yy,z+0.004,w,h,finish);
    text("ПОДЪЕЗД",x,yy+0.076,z+0.008,0.018);
    text(String(i+1),x,yy-0.071,z+0.008,0.025);
    const id = "entry-plaque." + String(i+1);
    surfaces.push({part:id,slot:parseLocalId(id,"quarterEntry.slot"),firstIndex,indexCount:indices.length-firstIndex});
  }
  if(!surfaces.length)return;
  return { id:b.id+":quarter-entry-plates", at:b.at,yaw:b.yaw,...(b.source === undefined ? {} : { source:b.source }), ...(b.context === undefined ? {} : { context:b.context }),
    classId:"entry-plaque",providerId:"generation:quarter-entry-plates",params:{plates:surfaces.length},
    meshes:[{part:"enamel-nameplates",material:"quarter-entry-enamel",roughness:0.65,color:[1,1,1],
      stock:"enamel",positions:new Float32Array(positions),normals:new Float32Array(normals),
      colors:new Float32Array(colours),indices:new Uint16Array(indices),surfaces}] };
}
