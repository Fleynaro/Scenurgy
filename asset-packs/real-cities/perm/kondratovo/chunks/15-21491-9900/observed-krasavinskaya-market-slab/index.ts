import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [bottom:number,top:number,ax:number,az:number,bx:number,bz:number];
type Bay={at:number;span:number;kind:"loggia"|"pair";panes:number};
type SignedProfile={wall:Wall; b:readonly Bay[]; ochre?:readonly [number,number];sources:readonly string[]};
const interior="2026-09-15:1408503324_648880550_23_1788406889";
const opposite="2026-09-15:1408500023_648882914_23_1788406674";

/** Independent archive owner 1580105934. Signed screen planes were matched
 * against two dated, self-occlusion-checked views of the same assembly. Bay
 * widths, visible mullions and pigments remain estimates; no door is inferred. */
export const krasavinskayaMarketSlabEvidence:Readonly<Record<number,SignedProfile>>={
 3:{wall:[0,18,947.695,1140.925,950.551,1137.435],
    b:[{at:.48,span:.54,kind:"pair",panes:2}],ochre:[.15,.84],sources:[interior,opposite]},
 5:{wall:[0,18,948.965,1136.165,959.122,1124.109],
    b:[{at:.16,span:.21,kind:"pair",panes:2},{at:.44,span:.28,kind:"loggia",panes:4},
       {at:.78,span:.37,kind:"loggia",panes:5}],sources:[interior,opposite]},
 8:{wall:[0,18,943.568,1146.318,947.694,1141.242],
    b:[{at:.26,span:.37,kind:"loggia",panes:3},{at:.73,span:.32,kind:"pair",panes:2}],
    sources:[interior,opposite]},
};

type Band=readonly [number,number,Ink,string];
const eps=.0031;
export function paintKrasavinskayaMarketSlab(s:Survey,id:string,plane:number,wall:Wall,origin:XZ=[0,0]):boolean{
 if(id!=="1580105934"||s.lod==="far"||s.wholeDistrictPreview)return false;
 const q=krasavinskayaMarketSlabEvidence[plane];
 // The plane index is an archive selector, not permission to repaint another
 // shape if the source ordering or heights change in a future import.
 if(!q||wall.some((v,i)=>Math.abs(v-q.wall[i]!)>eps))return false;
 const [lo,hi,x,z,X,Z]=wall,L=Math.hypot(X-x,Z-z),dx=(X-x)/L,dz=(Z-z)/L,H=hi-lo;
 const n:XYZ=[dz,0,-dx],p=(u:number,y:number):XYZ=>[x-origin[0]+u*dx,lo+y,z-origin[1]+u*dz];
 const key="kondratovo.krasavinskaya.marketSlab."+id+".w"+plane;
 let part=0;
 function tile(u:number,U:number,y:number,Y:number,m:Ink,kind:string){
  if(U-u<.00005||Y-y<.00005)return;
  s.quad(key+"."+kind+"."+part++,kind,m,p(u,y),p(U,y),p(U,Y),p(u,Y),n);
 }
 function band(y:number,Y:number,base:Ink,slices:readonly Band[]=[]){
  let at=0;
  for(const [a,b,m,kind] of [...slices].sort((a,b)=>a[0]-b[0])){
    const begin=Math.max(at,a),end=Math.min(L,b);
    if(end<=begin)continue;
    tile(at,begin,y,Y,base,"slabWall");
    tile(begin,end,y,Y,m,kind);at=end;
  }
  tile(at,L,y,Y,base,"slabWall");
 }
 const near=s.lod==="near",frame=.055;
 const floorStep=(H-1.10)/6;
 const spandrels:Band[]=q.b.filter(a=>a.kind==="loggia").map(b=>[
   (b.at-b.span/2-.012)*L,(b.at+b.span/2+.012)*L,"panelConcrete","silverLoggiaSkirt",
 ]);
 // Leave the visible ground plinth continuous. The low façade is partly
 // masked in the photographs, so do not paint a door or ground-floor route.
 band(0,.66,"civicFoundation");
 for(let row=0;row<6;row++){
  const y=.66+row*floorStep,isHigh=row>=4&&q.ochre!==undefined;
  const trims:Band[]=isHigh?[[q.ochre![0]*L,q.ochre![1]*L,"civicYellow","upperOchreReturn"]]:[];
  const glazing:Band[]=[];
  for(const b of q.b){
   const a=(b.at-b.span/2)*L,B=(b.at+b.span/2)*L,count=near?b.panes:2,span=(B-a)/count;
   for(let j=0;j<count;j++){
    const u=a+j*span,U=u+span,f=near?frame:.076;
    glazing.push([u,u+f,"frame","slabWhiteFrame"],[u+f,U-f,(row+j)%7===3?"glass3":"glass2","slabGlazing"],[U-f,U,"frame","slabWhiteFrame"]);
   }
  }
  band(y,y+floorStep*.28,"chalk",[...trims,...spandrels]);
  // One common sill height, with a different number of real horizontal
  // window divisions for Near and Mid. No face is overlaid on another.
  band(y+floorStep*.28,y+floorStep*.33,"chalk",q.b.map(b=>[
    (b.at-b.span/2)*L,(b.at+b.span/2)*L,"sill","slabLowSill",
  ]));
  band(y+floorStep*.33,y+floorStep*.75,"chalk",glazing);
  band(y+floorStep*.75,y+floorStep,"chalk",[...trims,...spandrels]);
 }
 band(.66+6*floorStep,H,"baseGray");
 return true;
}
