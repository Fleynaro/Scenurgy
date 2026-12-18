import type {Ink} from "../../../../../construction/observed-model";
import type {FaceStrip,FrontMass} from "../../../rough-ne/shell";

/** Same low public building, southwest portion of the south face. The near
 * wing agrees between the 2023 and the two 2025 oblique views. The far wing
 * foreshortens differently in the views and is deliberately left draft. */
export const schoolSouthWitnesses=[
 "1408435835_648989021_23_1759222424","1408436270_648991985_23_1759222420",
 "1408436730_648995050_23_1759222416","1408435161_648990682_23_1691911186",
] as const;
export const schoolSouthBoundary={
 cell:"x3-z1",length:72.73,east:346.78,west:274.05,north:85.75,
 reviewed:[274.09,297.35],height:6,edge:2,id:"1984739701",
} as const;
type Field={name:string;ink:Ink;left:number;right:number;base:number;top:number};
const none=(f:Field)=>f.right-f.left<.00001||f.top-f.base<.00001;

/** Windows, pigments and the geometric emblem meet in one exterior plane.
 * Subtract the new face's occupied region rather than stacking thin
 * coplanar rectangles (which fight even on a modern depth buffer). */
function carve(a:Field,b:Field):Field[]{
 const left=Math.max(a.left,b.left),right=Math.min(a.right,b.right),
  base=Math.max(a.base,b.base),top=Math.min(a.top,b.top);
 if(right<=left||top<=base)return [a];
 return [
  {...a,right:left},{...a,left:right},
  {...a,left,right,top:base},{...a,left,right,base:top},
 ].filter(v=>!none(v));
}
const make=(far:boolean):readonly FaceStrip[]=>{
 let parts:Field[]=[];
 const stamp=(name:string,ink:Ink,left:number,right:number,base:number,top:number)=>{
  const patch={name,ink,left,right,base,top};
  parts=parts.flatMap(r=>carve(r,patch));parts.push(patch);
 };
 stamp("southPlaster","warmBrick",274.09,297.35,.04,5.971);
 stamp("southBluePlinth","darkBlue",274.10,297.35,.047,.71);
 stamp("southDryBase","panelConcrete",274.82,297.35,.715,1.04);
 stamp("southSlateCornice","darkBlue",274.10,297.35,5.44,5.84);
 stamp("southNearSlatePier","darkBlue",274.13,275.09,.106,5.84);
 stamp("southYellowCourse","mustardPanel",275.09,297.32,3.83,4.78);
 stamp("southPaintedLowerCourse","storeOrange",280.47,296.95,2.82,3.38);
 stamp("southOrangeCorner","storeOrange",280.47,281.05,.93,3.38);
 stamp("southOrangeReturn","storeOrange",295.86,296.95,1.06,3.38);
 stamp("southRightSlateScansion","darkBlue",296.91,297.35,1.03,5.66);
 const high=[276.46,278.36,280.16,282.11,284.14,290.33,292.14,294.32,296.09],
  ground=[276.69,278.38,282.09,283.88,290.74,292.80,294.51,296.05];
 const window=(x:number,y:number,width:number,level:string,i:number)=>{
  const left=x-width/2,right=x+width/2,tag="south"+level+"Window"+i;
  stamp(tag+".sash","frame",left,right,y,y+1.195);
  stamp(tag+".pane",i%3===1?"glass2":"smokeGlass",left+.077,right-.077,y+.084,y+1.114);
  if(!far){
   stamp(tag+".mullion","frame",x-.025,x+.025,y+.084,y+1.114);
   stamp(tag+".sill","sill",left-.048,right+.048,y-.069,y);
  }
 };
 high.forEach((v,i)=>window(v,3.99,i===2?.86:.91,"Upper",i));
 ground.forEach((v,i)=>window(v,1.29,i===2?.88:1.04,"Ground",i));
 // This is a geometric colour study of the observed public mural, not a
 // raster copy or a depiction of photographed people. Two overlapping
 // ellipses and three paint strokes capture its large visible silhouette.
 stamp("southMural.panel","salmonPanel",284.96,289.56,2.06,4.83);
 stamp("southMural.header","russet",285.06,289.42,4.34,4.74);
 const ellipse=(tag:string,ink:Ink,e:number,h:number,rx:number,ry:number)=>{
  const n=far?7:16;
  for(let i=0;i<n;i++){
   const k=(i+.5)*2/n-1,r=rx*Math.sqrt(1-k*k),base=h+ry*(i*2/n-1),top=h+ry*((i+1)*2/n-1);
   stamp(tag+i,ink,e-r,e+r,base,top);
  }
 };
 ellipse("southMural.outer","pale",287.11,3.18,1.46,1.10);
 ellipse("southMural.blue","darkBlue",287.02,3.18,1.28,.97);
 ellipse("southMural.centre","mint",286.95,3.28,.92,.73);
 stamp("southMural.lightMark","chalk",286.41,286.90,2.74,3.53);
 stamp("southMural.warmMark","salmonPanel",286.94,287.25,2.89,3.68);
 stamp("southMural.whiteMark","pale",287.26,287.62,3.12,3.57);
 // Source edge 2 runs east to west: convert ENU measured easting into
 // source wall fractions with an unchanged centre, normal and part ID.
 const {east,length}=schoolSouthBoundary;
 return parts.sort((a,b)=>a.ink<b.ink?-1:a.ink>b.ink?1:a.left-b.left||a.base-b.base).map(p=>[
  p.name,p.ink,(east-p.right)/length,(east-p.left)/length,p.base,p.top,
 ]);
};
export const observedSouthSchoolWing:FrontMass={
 part:schoolSouthBoundary.id,edge:schoolSouthBoundary.edge,finish:"panelConcrete",
 bands:make(false),farBands:make(true),
};
