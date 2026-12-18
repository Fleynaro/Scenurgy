import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** A long pitched rear ridge plus the shorter, street-facing triangular
 * crown are distinct in both saved early-autumn views of №32. The cross
 * ridge is clipped to the original outline; the screen gable is not a
 * floating facade panel. Eaves remain the archive six metre datum. */
export const house=roughNortheast(sourceCell,{
 id:"1580394984",class:"dwelling",boundary:"border",numbers:["32"],residentialParts:["1580394984"],
 photo:"yellow-hip",stations:["1408456803_648973817_23_1759224846","1408456045_648970650_23_1759224838"],
 roofMass:[{part:"1580394984",pitch:.54,ends:1.04,cross:{edge:5,centre:.57,width:.51,pitch:.79,reach:8.75}}],
 fronts:[
  {part:"1580394984",edge:5,finish:"goldBrick",bands:[
   ["eastFramingBrick","deepBrick",.018,.076,0,5.95,.067],
   ["eastFramingBrick","deepBrick",.943,.990,0,5.95,.064],
   ["eastBayPier","warmBand",.279,.316,2.82,5.96,.102],
   ["eastBayPier","warmBand",.763,.801,2.82,5.96,.102],
   ["eastUpperGlazing","glass2",.123,.242,3.40,5.00],
   ["eastCentralGlazing","glass2",.392,.548,3.38,4.96],
   ["eastCentralGlazing","glass2",.569,.695,3.38,4.96],
   ["eastUpperGlazing","glass2",.834,.905,3.40,5.0],
   ["eastGroundGlazing","smokeGlass",.142,.232,1.00,2.56],
   ["eastGroundGlazing","glass2",.415,.542,1.13,2.57],
   ["eastGroundGlazing","glass2",.604,.710,1.13,2.57],
   ["eastGroundGlazing","glass2",.817,.908,1.13,2.57],
   ["eastHorizontalSill","deepBrick",.328,.751,3.11,3.28,.070],
  ]},
  {part:"1580394984",edge:6,finish:"warmBrick",bands:[
   ["southUpperGlazing","glass2",.096,.172,3.58,4.94],
   ["southUpperGlazing","glass2",.50,.577,3.58,4.94],
   ["southCornerTrim","warmBand",.927,.978,.20,5.93,.057],
  ]},
 ],
});
