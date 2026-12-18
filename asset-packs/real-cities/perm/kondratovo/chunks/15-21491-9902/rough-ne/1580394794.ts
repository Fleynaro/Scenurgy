import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** Western and elevated north portions are visible from public approaches
 * in September 2025. No closed-side elevations, door or land parcel added. */
export const house=roughNortheast(sourceCell,{
 id:"1580394794",class:"dwelling",boundary:"border",numbers:["42"],residentialParts:["1580394794"],
 photo:"ochre-clipped-gable",stations:["1408445695_648971941_23_1758789085","1408447735_648969718_23_1758789082","1408443369_648974378_23_1758789088"],
 fronts:[
  {part:"1580394794",edge:1,finish:"warmBrick",bands:[
   ["northMasonryBelt","warmBand",.035,.965,2.77,3.10,.049],
   ["northBayReturn","warmBand",.32,.37,3.10,5.91,.083],
   ["northBayReturn","warmBand",.61,.66,3.10,5.91,.083],
   ["northUpperGlazing","glass2",.433,.524,3.45,5.23],
   ["northUpperGlazing","smokeGlass",.707,.809,3.68,5.04],
   ["northGroundGlazing","smokeGlass",.155,.241,1.04,2.40],
   ["northGroundGlazing","glass2",.484,.583,1.06,2.38],
   ["northGroundGlazing","glass2",.728,.844,1.09,2.49],
  ]},
  {part:"1580394794",edge:0,finish:"warmBrick",bands:[
   ["westBrickCorner","darkBrick",.03,.15,2.98,5.99,.062],
   ["westBand","warmBand",.035,.955,2.75,3.10,.038],
   ["westUpperGlazing","glass2",.42,.66,3.63,5.12],
  ]},
 ],
});
