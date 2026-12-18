import sourceCell from "../../../stream-data/cells/x2-z1.json";
import {roughNortheast,type FaceStrip,type FrontMass} from "../../../rough-ne/shell";

const id="6984138200";
export const approachMetalWitnesses=[
 "1408434898_648982036_23_1759222467",
 "1408436944_648980431_23_1758789100",
 "1408434976_648982710_23_1759222466",
] as const;

/** The visible low street volume has an uninterrupted grey shell with
 * isolated blue skins. Paint the north/west/south walls on their original
 * edges; no equipment, access functionality or new easting is inferred.
 * The shallow metal cap remains below the unchanged archive roof plane. */
const front=(edge:number,blue?:readonly [number,number]):FrontMass=>{
 const feet:FaceStrip[]=[
  ["approachMetalKick","shopCharcoal",.008,.992,.035,.28,.046],
  ["approachMetalHem","sill",.007,.993,2.77,2.96,.064],
 ];
 const panels:FaceStrip[]=blue?[
  ["approachBlueSkin","darkBlue",blue[0],blue[1],.26,2.64,.053],
  ["approachBlueInset","blue",blue[0]+.026,blue[1]-.026,.37,2.58,.060],
 ]:[];
 const seams:FaceStrip[]=(edge===0?[.23,.51,.76]:[.39,.73])
  .filter(u=>!blue||u<blue[0]-.015||u>blue[1]+.015)
  .map((u,i)=>["approachMetalSeam."+i,"black",u-.009,u+.009,.28,2.77,.028]);
 return {part:id,edge,finish:"shopCharcoal",bands:[...feet,...panels,...seams],
  farBands:[...feet,...panels.slice(0,1)]};
};
export const approachMetalFaces=[front(0),front(2,[.57,.87]),front(3,[.115,.365])] as const;

export const house=roughNortheast(sourceCell,{
 id,class:"outbuilding",boundary:"inside",numbers:[],residentialParts:[],
 stations:approachMetalWitnesses,fronts:approachMetalFaces,
});
