import sourceCell from "../../../stream-data/cells/x4-z-2.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** The upper silhouette of the three-metre outer annex is visible from
 * the public street. A dark, flush fascia and pale return identify the
 * visible end of the building; nothing behind the foreground wall is
 * inferred or added. */
export const house=roughNortheast(sourceCell,{
 id:"4123505952",class:"public",boundary:"border",numbers:[],residentialParts:[],
 stations:["1408453128_649011635_23_1759224416","1408450235_649012971_23_1759224409"],
 fronts:[{part:"4123505952",edge:0,finish:"panelConcrete",bands:[
  ["southExposedRoofFascia","shopCharcoal",.015,.989,2.47,2.981,.064],
  ["southUpperCladding","baseGray",.049,.947,2.31,2.43,.032],
  ["southUpperRecess","shopCharcoal",.215,.409,1.97,2.24,.027],
  ["southUpperRecess","shopCharcoal",.628,.815,1.97,2.24,.027],
 ]}],
});
