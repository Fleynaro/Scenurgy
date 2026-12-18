import sourceCell from "../../../stream-data/cells/x4-z1.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** The two observation lines give separate scales to the tall central
 * gable, long main eaves and one short lower wing. The documented roof
 * adjustment stays within these already distinct source volumes. */
export const house=roughNortheast(sourceCell,{
 id:"1580384364",class:"mixed",boundary:"border",numbers:["30","31"],residentialParts:["1580394884","6985987590","6985987830"],
 photo:"cream-gable",stations:["1408457435_648976714_23_1759224852","1408458037_648979543_23_1759224861","1408456803_648973817_23_1759224846"],
 roofMass:[{part:"6985987830",pitch:.51,ends:1.10}],
 fronts:[
  {part:"6985987590",edge:3,finish:"warmBrick",bands:[
   ["highWindowRebate","deepBrick",.29,.70,4.30,6.99,.080],
   ["highGlazing","glass2",.33,.483,4.57,6.74,.092],
   ["highGlazing","glass2",.506,.659,4.57,6.74,.092],
   ["highWeatheringBand","warmBand",.043,.959,7.23,7.53,.036],
  ]},
  {part:"1580394884",edge:0,finish:"warmBrick",bands:[
   ["frontEavesBand","warmBand",.018,.98,5.65,5.96,.042],
   ["frontWindowHead","deepBrick",.17,.837,4.93,5.136,.032],
   ["frontGlazing","glass2",.229,.459,3.40,4.84],
   ["frontGlazing","glass2",.579,.811,3.40,4.84],
   ["frontGlazing","smokeGlass",.290,.5,1.11,2.53],
  ]},
  {part:"1580394884",edge:2,finish:"warmBrick",bands:[
   ["frontBelt","warmBand",.025,.967,2.92,3.11,.062],
   ["frontUpperGlazing","glass2",.243,.441,3.34,4.79],
   ["frontUpperGlazing","glass2",.617,.792,3.34,4.79],
  ]},
  {part:"6985987830",edge:0,finish:"warmBrick",bands:[
   ["wingEaves","deepBrick",.014,.983,2.65,2.93,.040],
   ["wingVisibleGlazing","glass2",.30,.64,.92,2.29],
  ]},
 ],
});
