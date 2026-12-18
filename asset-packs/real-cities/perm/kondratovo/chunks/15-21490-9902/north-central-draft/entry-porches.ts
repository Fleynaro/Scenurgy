import {Survey} from "../../../../../construction/observed-model";
import {frontage} from "./exterior";
type Front=ReturnType<typeof frontage>;
/** Salient detail on all four public residential entrances: pink raised concrete,
 * red twin rails and long side approaches. This is a visual footprint only,
 * not a certified accessible gradient or routing instruction. */
export function addMeasuredPorch(s:Survey,f:Front,u:number,key:string){
 const near=s.lod==="near",far=s.lod==="far",a=u-5.0,b=u-1.10,c=u+1.12,d=u+5.0,top=.81,bottom=.115;
 const pts:readonly (readonly [number,number])[]=[[a,.145],[b,top],[c,top],[d,.145]];
 const along=.45,front=2.18;
 for(let j=0;j<3;j++){const [x0,h0]=pts[j]!,[x1,h1]=pts[j+1]!;
  s.quad(key+".top."+j,"porchPaving","courtyardPaver",f.at(x0,h0,along),f.at(x1,h1,along),f.at(x1,h1,front),f.at(x0,h0,front),[0,1,0]);
  s.quad(key+".wall."+j,"porchRetainingWall","salmonPanel",f.at(x0,bottom,front),f.at(x1,bottom,front),f.at(x1,h1,front),f.at(x0,h0,front),[f.n[0],0,f.n[1]]);
  s.quad(key+".inner."+j,"porchRetainingWall","salmonPanel",f.at(x0,bottom,along),f.at(x0,h0,along),f.at(x1,h1,along),f.at(x1,bottom,along),[-f.n[0],0,-f.n[1]]);
 }
 f.block(key+".threshold","courtyardPaver",u,top-.10,.29,2.24,.20,.63,"porchLanding");
 const post=(x:number,height:number,v:number,idx:string)=>s.rod(key+"."+idx,"paintedPorchRail","russet",f.at(x,height,v),f.at(x,height+.78,v),far?.042:.032,far?.042:.032,far?4:6);
 const rails=(tag:string,range:readonly [number,number],distance:number)=>{
  for(let j=range[0];j<=range[1];j++){const [lo,h0]=pts[j]!,[hi,h1]=pts[j+1]!;
   for(const [k,h] of (far?[.78]:[.40,.78]).entries()){
    const x0=f.at(lo,h0+h,distance),x1=f.at(hi,h1+h,distance);
    s.rod(key+"."+tag+".rail."+j+"."+k,"paintedPorchRail","russet",x0,x1,far?.048:.042,far?.048:.042,far?4:6);
   }
   if(!far)for(const frac of (near?[1/3,2/3]:[.5]))post(lo+(hi-lo)*frac,h0+(h1-h0)*frac,distance,tag+".post."+j+"."+Math.round(frac*10));
   if(j===range[0])post(lo,h0,distance,tag+".start");post(hi,h1,distance,tag+".end."+j);
  }
 };
 // Leave both ends and the centre doorway clear: railing forms the perimeter, never obstructs the door.
 rails("outer",[0,2],front-.07);if(!far){rails("innerWest",[0,0],along+.05);rails("innerEast",[2,2],along+.05);}
}
