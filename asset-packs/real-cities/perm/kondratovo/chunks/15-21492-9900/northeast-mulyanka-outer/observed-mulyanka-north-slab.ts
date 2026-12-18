import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
type Panel="white"|"silver"|"olive";
export const mulyankaNorthSlab={owner:"3786332310",part:"3445054515",
 tile:"15/21492/9901",record:1291,edge:3,archiveHeight:27,length:59.56,
 view:"1408516495_648871870_23_1788413483",
} as const;

// Fractions are approximate reads from the perspective-corrected archive edge.
// The other long face has paired olive frames; here each olive pier stands
// between white panel runs and narrower silver loggias. Widths are not reused.
const bays:ReadonlyArray<readonly[number,number,Panel,number]>=[
 [0,.089,"silver",4],[.089,.163,"white",1],[.163,.262,"olive",1],
 [.262,.408,"white",2],[.408,.584,"silver",9],[.584,.648,"white",1],
 [.648,.751,"olive",1],[.751,.894,"white",2],[.894,1,"silver",5],
];

export function drawMulyankaNorthSlab(s:Survey,owner:string,part:string,faceKey:string,w:Wall){
 const ref=mulyankaNorthSlab;
 if(owner!==ref.owner||part!==ref.part||w.h!==ref.archiveHeight||!faceKey.endsWith(".facade."+ref.edge))return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.n;
 if(Math.abs(L-ref.length)>.075||Math.abs(n[0]-.794)>.028||Math.abs(n[1]-.607)>.028)return false;
 const point=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*dx/L+n[0]*d,y,w.a[1]+u*dz/L+n[1]*d];
 const normal:XYZ=[n[0],0,n[1]],pre=faceKey+".northSlab";
 const fill=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
   if(r-l>.002&&t-b>.002)s.quad(pre+"."+id,type,m,point(l,b,d),point(r,b,d),point(r,t,d),point(l,t,d),normal);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const y0=.56,yEnd=w.h-.19,floors=far?4:9,step=(yEnd-y0)/floors;
 fill("foundation","northSlabOriginalBase","seamConcrete",0,L,0,y0);
 fill("coping","northSlabCoping","fadedZincRoof",0,L,yEnd,w.h);
 for(const [j,[lo,hi,kind,lights]] of bays.entries()){
  const l=L*lo,r=L*hi,silver=kind==="silver",div=silver?1:lights;
  const stock:Ink=kind==="olive"?"kondratovoThreeWeatheredGreen":silver?"baseGray":"chalk";
  const type=kind==="olive"?"northSlabOlivePier":silver?"northSlabSilverApron":"northSlabWhitePanel";
  for(let col=0;col<div;col++){
   const k="bay"+j+"."+col,u=l+col*(r-l)/div,v=l+(col+1)*(r-l)/div;
   const glow=silver?.16:(v-u-Math.min(kind==="olive"?1.31:1.75,(v-u)*.74))*.5;
   // Olive pier glazing is off-centre in the two-column-pace field.
   const offset=kind==="olive"?(j===2?-.31:.47):0;
   const a=u+glow+offset,b=v-glow+offset;
   fill(k+".left",type,stock,u,a,y0,yEnd);
   fill(k+".right",type,stock,b,v,y0,yEnd);
   let last=y0;
   for(let floor=0;floor<floors;floor++){
    const y=y0+floor*step,low=y+step*(far?.42:.43),hi=y+step*(far?.67:silver?.878:.844),id=k+".storey"+floor;
    fill(id+".apron",type,stock,a,b,last,low);
    if(high)fill(id+".sill", "northSlabPaperWhiteFrame","frame",a,b,low,low+.058);
    const panes=high?(silver?lights:2):1;
    for(let i=0;i<panes;i++){
     const p=a+i*(b-a)/panes,q=a+(i+1)*(b-a)/panes;
     const shade:Ink=silver&&(2*i+floor+3*j)%7===2?"glass":(silver?"glass3":"glass2");
     fill(id+".glass"+i,silver?"northSlabLoggiaPane":"northSlabTallWindow",shade,p,q-(high?.046:0),low+(high?.058:0),hi,-.035);
     if(high)fill(id+".frame"+i,"northSlabPaperWhiteFrame","frame",q-.046,q,low+.058,hi);
    }
    last=hi;
   }
   fill(k+".top",type,stock,a,b,last,yEnd);
  }
 }
 return true;
}
