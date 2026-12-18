import sourceCell from "../../../stream-data/cells/x3-z0.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** Same bounded square volume on the 2025 street and 2026 reverse view.
 * The exterior is pale cladding, a low straight canopy band and dark
 * cobalt accent panels. The panels deliberately carry no door/access,
 * controls, signage or separately navigable interior. */
export const house=roughNortheast(sourceCell,{
 id:"4137120606",class:"outbuilding",boundary:"inside",numbers:[],residentialParts:[],
 stations:["1408436730_648995050_23_1759222416","1408437237_648998385_23_1759222412","1408443542_648995665_23_1789969490"],
 fronts:[
  {part:"4137120606",edge:3,finish:"chalk",bands:[
   ["westLowRoofTrim","seamConcrete",.013,.987,2.72,2.98,.062],
   ["westBluePanel","darkBlue",.104,.304,.185,2.55,.059],
   ["westBlueField","darkBlue",.543,.861,.231,2.49,.051],
  ]},
  {part:"4137120606",edge:2,finish:"panelConcrete",bands:[
   ["southLowRoofTrim","seamConcrete",.011,.984,2.72,2.98,.057],
   ["southLightField","chalk",.041,.953,.64,2.69,.035],
  ]},
 ],
});
