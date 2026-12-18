import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** Long one-storey volume. Two saved public views from the east and the
 * reverse northerly view show a continuous low light-metal hip and warm
 * masonry below it. The additional profile is indicative; the 3 m
 * source wall height, outline and neighboring silhouettes remain fixed. */
export const house=roughNortheast(sourceCell,{
 id:"6799776254",class:"outbuilding",boundary:"border",numbers:[],residentialParts:[],
 stations:["1408456045_648970650_23_1759224838","1408456803_648973817_23_1759224846","1408449865_648967304_23_1758789078"],
 roofMass:[{part:"6799776254",pitch:.29,ends:1.04,ink:"fadedZincRoof"}],
 fronts:[{part:"6799776254",edge:0,finish:"warmBrick",bands:[
  ["eastDarkFascia","shopCharcoal",.014,.986,2.77,2.98,.058],
  ["eastBayGlazing","smokeGlass",.171,.240,1.08,2.29],
  ["eastBayGlazing","glass2",.453,.550,1.10,2.30],
  ["eastBayGlazing","glass2",.715,.797,1.08,2.30],
 ]}],
});
