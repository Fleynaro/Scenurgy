import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={p:XZ;q:XZ;n:XZ;top:number};
type Spot=readonly [alongWall:number,heightM:number,radiusM:number,color:"gold" | "green" | "ochre"];
export const nifantovaPaintedEndsEvidence={
 owner:"5413008086",part:"5170198016",tile:"15/21492/9900",index:651,heightM:42,
 northwest:{edge:14,bearing:321.1,stations:["1408532792_648862718_23_1788416131","1408536307_648860849_23_1788416530"]},
 southeast:{edge:9,bearing:142.0,stations:["1408540078_648865691_23_1788416667","1408535829_648869078_23_1788415999"]},
} as const;

// Fitted, separate compositions. The NW has broader solid clusters at the
// street and thin ochre bands higher up. Critical coordinates (42 m height,
// end length and angle) are the archive, not inferred from these swatches.
// Each island is spaced inside its own local well, so neighboring colors
// cannot overlap or compete for depth at any LOD.
const northwest:readonly Spot[]=[
 [.22,3.98,1.58,"gold"],[.49,4.27,1.26,"green"],[.75,4.77,1.18,"gold"],
 [.16,7.77,1.82,"gold"],[.43,7.23,1.10,"ochre"],[.67,8.12,1.79,"gold"],[.91,8.50,1.05,"green"],
 [.26,11.44,1.91,"gold"],[.53,11.06,1.18,"green"],[.78,12.25,1.48,"gold"],
 [.10,14.18,1.22,"ochre"],[.39,14.47,1.32,"gold"],[.61,14.58,1.26,"gold"],[.86,15.61,1.66,"green"],
 [.27,17.90,1.84,"gold"],[.54,17.76,1.32,"gold"],[.77,19.12,1.70,"gold"],
 [.16,21.32,1.31,"green"],[.38,21.15,1.19,"green"],[.59,21.95,1.15,"ochre"],
 [.31,24.76,1.62,"gold"],[.59,24.59,1.11,"green"],[.80,24.87,1.18,"gold"],
 [.13,27.56,1.04,"ochre"],[.43,28.28,1.23,"green"],[.66,28.25,.84,"green"],
 [.23,30.69,1.06,"gold"],[.52,32.06,.96,"gold"],
 [.38,35.42,1.44,"ochre"],[.26,38.65,1.04,"green"],[.58,39.12,1.01,"gold"],
];
const southeast:readonly Spot[]=[
 [.25,3.74,1.27,"gold"],[.52,3.51,1.29,"gold"],[.78,3.88,1.56,"gold"],
 [.11,6.43,1.28,"gold"],[.36,6.43,1.42,"green"],[.61,6.91,1.48,"gold"],
 [.23,9.76,1.73,"gold"],[.53,9.95,1.70,"gold"],[.79,9.72,1.48,"green"],
 [.08,13.07,.97,"ochre"],[.33,13.02,1.37,"gold"],[.59,13.77,1.54,"gold"],[.88,13.37,1.45,"gold"],
 [.22,16.54,1.49,"gold"],[.47,17.02,1.21,"green"],[.73,17.29,1.51,"gold"],
 [.38,20.78,1.65,"gold"],[.66,21.06,1.52,"gold"],[.88,20.85,1.03,"green"],
 [.11,23.72,.82,"ochre"],[.28,24.21,1.21,"gold"],[.54,24.71,1.29,"green"],[.78,25.09,1.40,"gold"],
 [.43,28.29,1.37,"gold"],[.70,29.24,1.06,"green"],
 [.31,31.72,.88,"ochre"],[.56,32.42,1.12,"gold"],[.73,35.24,1.05,"ochre"],
 [.51,36.57,1.10,"gold"],[.68,39.50,1.27,"gold"],[.43,39.98,.93,"green"],
];
const palette:Record<Spot[3],Ink>={gold:"yablokovaMuralGold",green:"faceGreen",ochre:"mustardPanel"};

/** Exactly two blank mural surfaces. Other elevations, including the two
 * authored entrance points on the NE wall, still use their original builder. */
export function drawNifantovaPaintedEnds(s:Survey,owner:string,part:string,faceKey:string,w:Wall){
 const e=nifantovaPaintedEndsEvidence;
 if(owner!==e.owner||part!==e.part||w.top!==e.heightM)return false;
 const face=faceKey.endsWith(".facade."+e.northwest.edge)?e.northwest:faceKey.endsWith(".facade."+e.southeast.edge)?e.southeast:undefined;
 if(!face)return false;
 const bearing=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360,dx=w.q[0]-w.p[0],dz=w.q[1]-w.p[1],L=Math.hypot(dx,dz);
 if(Math.abs(bearing-face.bearing)>.26||L<12.5||L>13.0)return false;
 const nx=w.n[0],nz=w.n[1],N:XYZ=[nx,0,nz],pre=faceKey+".paintedEnd";
 const at=(u:number,y:number,d=0):XYZ=>[w.p[0]+u*dx/L+nx*d,y,w.p[1]+u*dz/L+nz*d];
 const row=(name:string,kind:string,ink:Ink,b:number,t:number)=>s.quad(pre+"."+name,kind,ink,at(0,b),at(L,b),at(L,t),at(0,t),N);
 const b=2.04,t=w.top-.18;
 row("warm-grey","nifantovaWarmGreyEnd","seamConcrete",b,t);
 row("foundation","nifantovaEndPlinth","panelConcrete",0,b);
 row("roof-edge","sourceRoofEdge","roof",t,w.top);
 const far=s.lod==="far"||s.baseFacadeLod==="far";
 const list=face===e.northwest?northwest:southeast;
 for(const [i,[u,y,r,color]] of list.entries()){
  if(far&&r<1.38)continue;
  // Limit each radius by its nearest neighbor before clipping at the two
  // adjacent panels. Paint stays flush with the plaster within 16 mm.
  const R=Math.min(r,...list.map(([v,z,q],j)=>j===i?r:Math.hypot((u-v)*L,y-z)*r/(r+q)*.97));
  const A=Array.from({length:6},(_,k)=>{
   const a=k*Math.PI/3+Math.PI/6;
   return at(Math.max(.10,Math.min(L-.10,u*L+Math.cos(a)*R)),Math.max(b+.04,Math.min(t-.04,y+Math.sin(a)*R)),.016);
  });
  for(let k=1;k<5;k++)s.tri(pre+".motif-"+i,"nifantovaCastHexPaint",palette[color],A[0]!,A[k]!,A[k+1]!,N);
 }
 return true;
}
