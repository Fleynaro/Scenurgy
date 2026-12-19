import {paintStroiteleySilverTower} from "./silver-tower";
import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

/** Each wall index refers to a specific immutable source building, not a random facade rule.
 * These broad photographed patterns do not establish hidden yards or decorative detail. */
const profiles:Readonly<Record<string,Readonly<Record<number,"panelBand"|"highLoggia">>>>={
 "1562720953":{6:"panelBand",11:"panelBand"},
 "2030118336":{4:"panelBand",12:"highLoggia",18:"highLoggia",20:"panelBand",27:"highLoggia",29:"panelBand",31:"highLoggia"},
};
const entrances:Readonly<Record<number,{u:number;source:string}>>={
 4:{u:16.254,source:"3092180"},20:{u:4.316,source:"3092182"},
};
export const northStroiteleyObservedIds=Object.keys(profiles);
export const northStroiteleyWallEvidence={low:[1691905453,1758789548,1691905455],tall:[1691905386,1691905383,1691905467],entrances};

/** Replace the schematic surface on the two signed visible facades only.
 * @param d destination metric Survey; @param id stable source group; @param i signed wall index.
 * @param wall exact [base height, top height, x, north, end x, end north] in metres.
 * @param local optional standalone Models origin. @returns Whether this wall was drawn. */
export function paintNorthStroiteleyFace(d:Survey,id:string,i:number,wall:readonly number[],local:XZ):boolean{
 if(paintStroiteleySilverTower(d,id,i,wall,local))return true;
 const type=profiles[id]?.[i];if(!type||wall.length!==6)return false;
 const [lo,hi,x,z,X,Z]=wall as readonly[number,number,number,number,number,number],len=Math.hypot(X-x,Z-z);
 const tx=(X-x)/len,tz=(Z-z)/len,normal:XYZ=[tz,0,-tx],k="kondratovo.stroiteley.north.b"+id+".face"+i;
 const v=(u:number,y:number,n=0):XYZ=>[x+tx*u+normal[0]*n-local[0],y,z+tz*u+normal[2]*n-local[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,c:number,e:number,o:number)=>{
  if(b-a>.009&&e-c>.009)d.quad(k+"."+tag,tag,ink,v(a,c,o),v(b,c,o),v(b,e,o),v(a,e,o),normal);
 };
 // The ground plinth belongs to the source face. Reference planes stay at the original wall,
 // not redrawn on top of the generic facade's coincident apertures.
 if(lo===0)rect("basementCourse","seamConcrete",0,len,0,.40,0);
 rect("panelWall","chalk",0,len,lo===0?.40:lo,hi,0);
 const levels=Math.round((hi-lo)/3),rows=d.baseFacadeLod==="far"?Math.min(3,levels):levels;
 const pitch=(hi-lo)/rows,glassBands=type==="panelBand",detail=d.baseFacadeLod==="near";
 const slots=Math.max(2,Math.min(detail?12:6,Math.round(len/(glassBands?3.5:2.55))));
 for(let floor=0;floor<rows;floor++){
  const y=lo+floor*pitch,base=(lo===0&&floor===0)?y+.40:y+.08;
  if(glassBands){
    // Borrow the continuous steel-grey loggia line as a narrow readable band,
    // interrupted at the two image-supported masonry strip centres.
    const bands=rows<5?[[.14,.90]]:[[.19,.47],[.53,.825]];
    for(const [a,b] of bands){
     rect("balconyRibbon","baseGray",a!*len,b!*len,base+.14,Math.min(hi-.09,y+pitch*.86),.045);
     rect("continuousGlazing","smokeGlass",a!*len+.10,b!*len-.10,y+pitch*.40,y+pitch*.82,.064);
     if(detail)for(let u=a!*len+.52;u<b!*len-.20;u+=.89)rect("ribbonMullion","frame",u,u+.035,y+pitch*.42,y+pitch*.82,.071);
    }
    for(const m of [.08,.916]){
     const xx=m*len,half=Math.min(.57,len*.036);
     rect("outerWindow","glass3",xx-half,xx+half,y+pitch*.39,y+pitch*.76,.037);
    }
  }else{
    rect("oliveLoggiaBacking","yablokovaMuralOutline",.34*len,.77*len,base+.10,y+pitch*.93,.031);
    rect("concreteRim","panelConcrete",.33*len,.78*len,base+.10,base+.27,.152);
    for(let b=0;b<slots;b++){
       const u=(b+.5)*len/slots,w=Math.min(len/slots*.26,.66);
       rect("windowCasing","sill",u-w-.025,u+w+.025,y+pitch*.25,y+pitch*.80,.073);
       rect("windowGlass","glass3",u-w,u+w,y+pitch*.27,y+pitch*.77,.085);
    }
    if(detail)for(let u=.36*len;u<.76*len;u+=.25)rect("loggiaBaluster","zinc",u,u+.025,base+.22,base+.78,.158);
  }
  if(detail)rect("panelJoint","sill",.01,len-.01,y+pitch-.045,y+pitch-.02,.022);
 }
 const entrance=id==="2030118336"?entrances[i]:undefined;
 if(entrance&&lo===0){
  const u=entrance.u,en=k+".door."+entrance.source;
  rect("entranceFrame","frame",u-.57,u+.57,0,2.22,.19);
  rect("entranceGlazing","door",u-.49,u+.49,.025,2.12,.205);
  // A small independently mapped threshold remains below an actual door marker, not a new walk through parking.
  d.quad(en,"mappedEntranceThreshold","pavement",v(u-.66,.048,.018),v(u+.66,.048,.018),v(u+.66,.048,.51),v(u-.66,.048,.51),[0,1,0]);
 }
 return true;
}
