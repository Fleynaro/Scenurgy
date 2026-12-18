import doc from "./source.json";
import { geoPoint } from "../../../../coords";
import { Survey, observedCard, type Ink, type LOD, type XYZ, type XZ } from "../../../../../../construction/observed-model";
import { displayHeightM, readRoof, selectedHeightMode, type HeightMode, type HeightSurvey } from "../../../15-21490-9903/houses/vertical-survey";

const group = "1580612844";
const root = "kondratovo.karlMarx8";
const survey: HeightSurvey = {
  [group]: {
    evidence: "multi-panorama-silhouette", sourceHeightM: 15, visualHeightM: 18, workingRangeM: [16.5,20],
    compared: [
      {station:"1408409683_648993097_23_1759223880",roofM:18.97},
      {station:"1408409850_648990065_23_1759223876",roofM:18.55},
      {station:"1408409618_648996791_23_1759223974",roofM:18.25},
      {station:"1408414610_648993692_23_1691910451",roofM:17.06},
      {station:"1408415857_648996869_23_1759223991",roofM:16.79},
    ],
  },
};

interface Side {
  readonly i: number;
  readonly a: XZ;
  readonly b: XZ;
  readonly t: XZ;
  readonly n: XZ;
  readonly length: number;
  readonly facing: "street-tile" | "north-tile" | "yard-brick" | "south-inferred";
}

/** Builds oriented edge frames from the single archived ring. Co-planar but
 * offset bays are intentionally NOT merged: the repeated ledges are real.
 * @param ring Unclosed outline in east/north world metres.
 * @returns Ordered edges, retaining the source vertex index as component ID. */
function edges(ring:readonly XZ[]):Side[] {
  const winding=Math.sign(ring.reduce((sum,[x,z],i)=>{const b=ring[(i+1)%ring.length]!;
    return sum+x*b[1]-b[0]*z;},0));
  if(!winding)throw Error("Degenerate №8 footing");
  return ring.flatMap((a,i)=>{
    const b=ring[(i+1)%ring.length]!, dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.001)return [];
    const t:XZ=[dx/length,dz/length],n:XZ=[t[1]*winding,-t[0]*winding];
    const facing:Side["facing"]=Math.abs(n[0])>Math.abs(n[1])?
      n[0]<0?"street-tile":"yard-brick":n[1]>0?"north-tile":"south-inferred";
    return [{i,a,b,t,n,length,facing}];
  });
}

/** Returns the signed wall basis coordinate of a surveyed entrance.
 * @param side Oriented exterior segment.
 * @param target ENU entrance relative to the rendering origin.
 * @returns Along-edge offset (unclamped) and strictly horizontal distance to the finite edge. */
function projectWall(side:Side,target:XZ){
  const dx=target[0]-side.a[0], dz=target[1]-side.a[1];
  const u=dx*side.t[0]+dz*side.t[1], v=dx*side.n[0]+dz*side.n[1];
  const c=Math.max(0,Math.min(side.length,u));
  return {u:u,distance:Math.hypot(u-c,v)};
}

/** Draws just this named residential building. Cladding and five storeys are
 * evidence-specific: no seeded façade variants, no copied photo pixels.
 * @param draw Asset-pack mesh batching and active LOD.
 * @param mode Selects archived roof or independent photo estimate; footprint and door unchanged.
 * @param center If true, recenter only the standalone Models preview.
 * @returns Render and provenance facts, safe for district composition. */
export function placeEight(draw:Survey,mode:HeightMode="panorama",center=false) {
  if(doc.partId!==group||doc.ring.length<4||doc.roof.length%3)throw Error("Unverified archive input for №8");
  const raw=doc.ring.map(p=>geoPoint(p[0]!,p[1]!)), origin=center?geoPoint(doc.anchor[0]!,doc.anchor[1]!):[0,0];
  const ring=raw.map(([x,z])=>[x-origin[0]!,z-origin[1]!] as XZ), sides=edges(ring);
  const roof=readRoof({id:group,height:doc.archiveHeightM},survey), H=displayHeightM(roof,mode);
  let windows=0,balconies=0,doors=0,tileJoints=0;
  for(let i=0;i<doc.roof.length;i+=3){
    const p=doc.roof.slice(i,i+3).map(j=>ring[j]!);
    // Both triangles use the original archive ring. Constrained indices never supply any new XZ outline.
    draw.tri(root+".roof","flatRoof","roof",[p[0]![0],H,p[0]![1]],[p[1]![0],H,p[1]![1]],[p[2]![0],H,p[2]![1]],[0,1,0]);
    draw.tri(root+".foundation","foundation","stone",[p[0]![0],0,p[0]![1]],[p[1]![0],0,p[1]![1]],[p[2]![0],0,p[2]![1]],[0,-1,0]);
  }
  const [doorEast,doorNorth]=geoPoint(doc.entrance.point[0]!,doc.entrance.point[1]!);
  const target:XZ=[doorEast-origin[0]!,doorNorth-origin[1]!];
  const attachment=sides.map(side=>({side,...projectWall(side,target)})).sort((a,b)=>a.distance-b.distance)[0];
  if(!attachment||attachment.side.facing!=="yard-brick"||attachment.distance>.12)throw Error("№8 residential entry no longer adjoins its observed wall");
  const panes:readonly Ink[]=["skyGlass","glass3","curtain","smokeGlass","glass2"];
  for(const side of sides){
    const {i,a,t,n,length:len,facing}=side, normal:XYZ=[n[0],0,n[1]];
    const fmt=(u:number,y:number,d=0):XYZ=>[a[0]+t[0]*u+n[0]*d,y,a[1]+t[1]*u+n[1]*d];
    const face=root+"."+facing+"."+i, tiled=facing==="street-tile"||facing==="north-tile";
    const rec=(tag:string,kind:string,ink:Ink,mid:number,y:number,w:number,h:number,d=.016)=>{
      if(w<=0||h<=0)return;
      draw.quad(face+"."+tag,kind,ink,fmt(mid-w/2,y-h/2,d),fmt(mid+w/2,y-h/2,d),fmt(mid+w/2,y+h/2,d),fmt(mid-w/2,y+h/2,d),normal);
    };
    const hardware=(tag:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,d:number,gauge:number)=>
      draw.box(face+"."+tag,kind,ink,fmt(u,y,d),t,n,w,h,gauge);
    // The exterior archive shows a low reddish masonry plinth beside the yard,
    // a taller square-panel street stock, and a light corner return. Distant
    // presentation simplifies joints without swapping either base material.
    const plinth=facing==="yard-brick"?1.10:.63;
    rec("plinth","plinth",facing==="yard-brick"?"russet":"baseGray",len/2,plinth/2,len,plinth,0);
    rec("wall",tiled?"tileFacade":"brickWall",tiled?"chalk":facing==="yard-brick"&&len<2.85?"warmBrick":"pale",len/2,(H+plinth)/2,len,H-plinth,0);
    rec("cornice","parapet","sill",len/2,H-.096,len,.192,.036);
    // Tile joints are a low-contrast physical panel grid, drawn at fixed
    // metric intervals. Mesh cost changes with LOD, never facade coordinates.
    if(tiled&&draw.lod!=="far"){
      const q=draw.lod==="near"?.52:1.04;
      for(let u=q;u<len-.07;u+=q){rec("jointV."+tileJoints++,"panelJoint","sill",u,(H+plinth)/2,.020,H-plinth,.006);}
      for(let y=plinth+q;y<H-.14;y+=q){rec("jointH."+tileJoints++,"panelJoint","sill",len/2,y,len,.020,.007);}
    }
    const doorU=attachment.side.i===i?attachment.u:undefined;
    if(doorU!==undefined){
      rec("doorRecess","entryRecess","deepBrick",doorU,1.20,1.69,2.40,.028);
      hardware("doorLeaf","entryLeaf","baseGray",doorU,1.08,1.09,2.15,.073,.08); doors++;
      rec("doorShade","doorLight","smokeGlass",doorU,2.22,1.11,.23,.093);
      if(draw.lod!=="far"){
        hardware("landing","entryLanding","stone",doorU,.08,1.72,.16,.55,1.15);
        hardware("canopy","entryCanopy","sill",doorU,2.53,2.06,.115,.42,.91);
        hardware("handle","entryHandle","zinc",doorU+.31,1.07,.033,.23,.128,.026);
      }
    }
    if(len<2.85)continue; // White narrow returns are part of the continuous wall, not tiny fabricated window bays.
    const long=facing==="yard-brick"||facing==="street-tile";
    const windowSlots:readonly (readonly [number,number])[]=long?
      [[.23,.98],[.69,1.70]]:facing==="south-inferred"?[[.26,1.10],[.73,1.35]]:[];
    // The true north tile bay has a stack of balcony doors but no repeated
    // small openings on either side; leave the continuous tile plane visible.
    const windowBase=1.72, step=(H-2.30-windowBase)/4;
    for(let level=0;level<5;level++){
      // Five rows survive both heights. Only vertical separation and upper
      // padding adjust between observations; each pane/reveal remains life-sized.
      const y=windowBase+level*step;
      for(const [k,[fraction,width]] of windowSlots.entries()){
        const u=fraction*len;
        if(doorU!==undefined&&level===0&&Math.abs(doorU-u)<1.33)continue;
        const w=Math.min(width, 1.72, .82*2*Math.min(u,len-u)), h=level===0?1.19:1.32;
        if(w<.63)continue;
        const token="window."+level+"."+k;
        const ink=panes[(i+level*3+k)%panes.length]!;
        if(draw.lod==="far")rec(token,"windowPane",ink,u,y,w,h,.032);
        else {
          rec(token+".frame","windowFrame","frame",u,y,w,h,.031);
          const n=w>=1.45?3:2;
          for(let j=0;j<n;j++)rec(token+".light."+j,"windowPane",panes[(i+j*5+level*3+k)%panes.length]!,u-w/2+(j+.5)*w/n,y,w/n-.069,h-.105,.043);
          if(draw.lod==="near")hardware(token+".sill","windowSill","sill",u,y-h/2-.02,w+.079,.057,.074,.14);
        }
        windows++;
      }
      // The north end shows one independent stack of shallow open balconies:
      // beige metal/cladding panels with a recessed shadow gap, not red loggias.
      if(i===23&&facing==="north-tile"&&level>=1){
        const u=len*.51,w=Math.min(2.48,len*.55),d=1.06, y0=y-.57;
        hardware("balcony."+level+".slab","balconySlab","sill",u,y0,w+.10,.15,d*.47,d);
        hardware("balcony."+level+".panel","balconyParapet","warmBand",u,y0+.47,w,.80,d,.075);
        if(draw.lod!=="far"){
          for(const k of [-1,1])hardware("balcony."+level+".end."+String(k+1),"balconyRailing","door",u+k*w*.5,y0+.45,.071,.72,d*.52,d*.88);
          if(draw.lod==="near")hardware("balcony."+level+".bar","balconyHandrail","door",u,y0+.88,w+.05,.061,d+.031,.061);
        }
        rec("balcony."+level+".setback","balconyDoor","smokeGlass",u,y+.28,.87,1.91,.036); balconies++;
      }
    }
  }
  return {sourceGroup:group,address:"8",sourceRoofMaxM:doc.archiveHeightM,renderedRoofMaxM:H,
    sourceOutlineVertices:ring.length,materialProfile:"plate west/north; cream brick yard; south inferred",
    visualRoofEvidence:roof.evidence,heightMode:mode,windows,balconies,doors,tileJoints};
}

/** Models card for this actual single house, not a clone or preset of any pilot address. */
const title="Кондратово, ул. Карла Маркса, 8";
const description="Жилой дом 1580612844: пять жилых уровней, плитка со стороны улицы, песочный кирпич двора и балконы на торце.";
const render=(lod:LOD,mode:HeightMode)=>{const s=new Survey(lod);return s.model(placeEight(s,mode,true));};
const card=observedCard("perm-kondratovo-karl-marx-8",title,"Пермь / Кондратово / Дома",description,lod=>render(lod,"panorama"));
export const houseEight={...card,fields:[...card.fields,{key:"heightMode",label:"Высота крыши",group:"Общее",kind:"select" as const,
  options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Из архива"}]}],
  presets:[{name:"По панорамам",description,values:{lod:"near",heightMode:"panorama"}},
    {name:"Исходная высота",description:"Точное архивное значение вместо отдельной фотооценки.",values:{lod:"near",heightMode:"archive"}}],
  build:(values:Parameters<typeof card.build>[0])=>render(values.lod==="far"?"far":values.lod==="mid"?"mid":"near",selectedHeightMode(values.heightMode))};
