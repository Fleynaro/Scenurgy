import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Average the paired flanks of the original thin polygon where visible.
 * Distances below are clipped to the photographic foreground, independently
 * of the private gates and volumes behind this exact archive boundary. */
const base=[489.04482,172.77405] as const, far=[466.616195,278.50344] as const;
const distance=Math.hypot(far[0]-base[0],far[1]-base[1]),u:XZ=[(far[0]-base[0])/distance,(far[1]-base[1])/distance],n:XZ=[-u[1],u[0]];
export const lowerSlobodskayaFenceSource={tile:"15/21491/9902",index:642,layer:"fence_a",kind:"observed-partial-frontage",
 sha256:"39fd682e2c16c71c71ebe1510edf2cbba0260fa0ddc78c592ae836c8fe8e47c1",
 endpoints:[base,far],ranges:[{fromM:.3,toM:6.62,style:"solidBrick"},{fromM:33.92,toM:43.05,style:"openIron"}],
 witness:["1408457435_648976714_23_1759224852","1408458037_648979543_23_1759224861"]} as const;
const pt=(d:number,Y:number):XYZ=>[base[0]+u[0]*d,Y,base[1]+u[1]*d];
const cell=(d:number)=>{const [x,,z]=pt(d,0);return `x${Math.floor(x/96)}-z${Math.floor(z/96)}`};
const bounds:Record<string,readonly [number,number,number,number]>={};
for(const r of lowerSlobodskayaFenceSource.ranges){
 const a=pt(r.fromM,0),b=pt(r.toM,0);
 bounds[cell((r.fromM+r.toM)*.5)]=[Math.min(a[0],b[0])-.40,Math.min(a[2],b[2])-.40,Math.max(a[0],b[0])+.40,Math.max(a[2],b[2])+.40];
}
export const lowerSlobodskayaFenceBounds=Object.freeze(bounds);
export function drawLowerSlobodskayaFence(s:Survey,key?:string){
 const id="kondratovo.lowerSlobodskaya.fence.642";
 for(const range of lowerSlobodskayaFenceSource.ranges){
  const a=range.fromM,b=range.toM,len=b-a,c=(a+b)*.5;
  if(key!==undefined&&key!==cell(c))continue;
  const solid=range.style==="solidBrick";
  s.box(id+".foundation","fenceFoundation","seamConcrete",pt(c,.076),u,n,len,.152,.27);
  if(solid){
   s.box(id+".solidBrick","streetFenceMasonry","warmBrick",pt(c,.89),u,n,len,1.56,.227);
   s.box(id+".cap","brickFenceCoping","shopWalnut",pt(c,1.693),u,n,len,.069,.285);
  }else{
   s.box(id+".brickDwarfWall","dwarfMasonryWall","warmBrick",pt(c,.322),u,n,len,.34,.19);
   const posts=3,increm=len/posts;
   for(let j=0;j<=posts;j++){
    const d=a+j*increm;
    s.box(id+".post","brickFencePost","warmBrick",pt(d,.94),u,n,.32,1.88,.315);
    if(s.lod==="near")s.box(id+".coping","fencePostCoping","shopWalnut",pt(d,1.905),u,n,.39,.09,.38);
   }
   for(let j=0;j<posts;j++){
    const mid=a+(j+.5)*increm;
    for(const y of [.65,1.41])s.box(id+".runner","ornamentalIronRail","black",pt(mid,y),u,n,increm-.31,.034,.033);
    const count=s.lod==="near"?15:s.lod==="mid"?7:3;
    for(let i=1;i<=count;i++){
     const x=mid-increm*.5+.17+(increm-.34)*i/(count+1);
     s.box(id+".picket","verticalIronPicket","black",pt(x,1.055),u,n,.035,.91,.029);
    }
   }
  }
 }
}