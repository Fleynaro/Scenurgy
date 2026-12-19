import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
export const shkolnayaSilverGable={
 owner:"3892297840",part:"3892297840",tile:"15/21492/9901",record:1314,edge:4,
 lengthM:21.58011,heightM:27,bearing:233.95732,
 primaryRank:1,primary:"1408515500_648880851_23_1758789679",
 witnesses:["1408514051_648880008_23_1691905224","1408515973_648882803_23_1788406286"],
} as const;

// Signed edge runs right-to-left when viewed from the southwest. The two
// silver stair/loggia stacks have different light counts and window extents.
const stacks=[
 [0,.205,"warm-casement",2], [.205,.557,"right-loggia",9],
 [.557,.574,"join",0], [.574,.831,"left-loggia",7], [.831,1,"pale-casement",2],
] as const;

export function drawShkolnayaSilverGable(s:Survey,g:string,part:string,face:string,w:Wall){
 const e=shkolnayaSilverGable;
 if(g!==e.owner||part!==e.part||!face.endsWith(".facade."+e.edge)||w.h!==e.heightM)return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.n;
 const bearing=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-e.lengthM)>.025||Math.abs(bearing-e.bearing)>.12)return false;
 const t:XZ=[dx/L,dz/L],normal:XYZ=[n[0],0,n[1]],pre=face+".silverGable";
 const xyz=(u:number,y:number,d=0):XYZ=>[w.a[0]+t[0]*u+n[0]*d,y,w.a[1]+t[1]*u+n[1]*d];
 const row=(id:string,label:string,ink:Ink,l:number,r:number,b:number,h:number,d=0)=>{
  if(Math.min(r-l,h-b)<.002)return;
  s.quad(pre+"."+id,label,ink,xyz(l,b,d),xyz(r,b,d),xyz(r,h,d),xyz(l,h,d),normal);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",near=s.lod==="near"&&s.baseFacadeLod==="near";
 const bottom=.58,roof=w.h-.20;
 row("base","silverGableDarkBase","civicFoundation",0,L,0,bottom);
 for(const [u,v,name,visibleLights] of stacks){
  const l=L*u,r=L*v,W=r-l;
  if(name==="join"){row(name,"silverGableVerticalJoint","shkolnayaWarmGable",l,r,bottom,roof);continue;}
  const loggia=name.endsWith("loggia"),brown=name==="warm-casement";
  const label=loggia?"silverGableSpandrel":brown?"silverGableWarmPanel":"silverGableLightPanel";
  const body:Ink=loggia?"baseGray":brown?"shkolnayaWarmGable":"chalk";
  const margin=loggia?(name==="right-loggia"?.29:.21):(W-1.42)*.5;
  const a=l+margin,b=r-margin;
  row(name+".left",label,body,l,a,bottom,roof);
  row(name+".right",label,body,b,r,bottom,roof);
  const F=far?4:9,floor=(roof-bottom-.38)/F,depth=loggia?-.045:-.025;
  let last=bottom;
  for(let i=0;i<F;i++){
   const y=bottom+.38+i*floor,tag=name+".floor-"+i;
   const lo=y+floor*(far?.39:loggia?.395:.426),hi=y+floor*(far?.65:loggia?.835:.805);
   row(tag+".apron",label,body,a,b,last,lo);
   const count=near?visibleLights:1,step=(b-a)/count,frame=.03,glassLabel=loggia?"silverGableLoggiaGlazing":"silverGableCasement";
   // Continuous clear plane with sparse, disjoint darker or screened panes.
   // Keep the near mullions, without spending a triangle strip per identical light.
   if(near&&loggia&&(i%3===2||i===6)){
    const col=(i*3+(name==="right-loggia"?1:2))%count,from=a+col*step,to=from+step;
    row(tag+".glass-before",glassLabel,"glass3",a,from,lo,hi,depth);
    row(tag+".glass-accent",glassLabel,i===5&&name==="left-loggia"?"curtain":"glass",from,to,lo,hi,depth);
    row(tag+".glass-after",glassLabel,"glass3",to,b,lo,hi,depth);
   }else row(tag+".glass",glassLabel,"glass3",a,b,lo,hi,depth);
   for(let j=1;j<count;j++){
    const u=a+j*step;
    row(tag+".mullion-"+j,"silverGableWindowFrame","frame",u-frame,u+frame,lo,hi,depth+.011);
   }
   if(!far){
    row(tag+".sill","silverGableWindowSill","sill",a,b,lo,lo+.050,depth+.014);
    row(tag+".head","silverGableWindowFrame","frame",a,b,hi-.039,hi,depth+.013);
    for(const [side,x] of [[-1,a],[1,b]] as const){
     // The 45 mm reveal is inset only; locally close the gap at each jamb.
     const outward:XYZ=[-side*t[0],0,-side*t[1]];
     s.quad(pre+"."+tag+".jamb-"+side,"silverGableWindowReveal",body,xyz(x,lo,0),xyz(x,lo,depth),xyz(x,hi,depth),xyz(x,hi,0),outward);
    }
   }
   last=hi;
  }
  row(name+".eave",label,body,a,b,last,roof);
 }
 row("roof-edge","sourceRoofEdge","roof",0,L,roof,w.h);
 return true;
}
