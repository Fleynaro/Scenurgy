import type {Survey,XZ,XYZ} from "./observed-model";
/** A repeated low open X-panel on an ordinary public footway. Existing calls keep
 * their original measured proportions and stable range IDs. Adjacent segments
 * may share the previous post rather than overlapping two physical uprights. */
export function rail(d:Survey,a:XZ,b:XZ,idPrefix="publicGuardrail",skipFirstPost=false,heightScale=1){
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.max(1,Math.round(length/2.5));
 const p=(u:number,y:number):XYZ=>[a[0]+u*(b[0]-a[0]),y*heightScale,a[1]+u*(b[1]-a[1])];
 for(let i=0;i<=count;i++){const id=idPrefix+".post."+i;
   if(i>0||!skipFirstPost)d.rod(id,"railPost","zinc",p(i/count,0),p(i/count,.90),.032);if(i===count)break;
   d.rod(idPrefix+".top."+i,"guardrail","zinc",p(i/count,.85),p((i+1)/count,.85),.025);
   d.rod(idPrefix+".low."+i,"guardrail","zinc",p(i/count,.25),p((i+1)/count,.25),.018);
   if(d.lod!=="far")for(const sign of [-1,1])d.rod(idPrefix+".diagonal."+i+"."+String(sign+1),"crossBrace","zinc",p(i/count,sign>0?.27:.82),p((i+1)/count,sign>0?.82:.27),.014);}
}
