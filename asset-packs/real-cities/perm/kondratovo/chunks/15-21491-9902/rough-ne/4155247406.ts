import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
import {vodBrickBorderSource} from "../northeast-vodoprovodnaya-brick-border";
/** A brown roof is visible above the public wall from two road stations.
 * A parked vehicle masks the lower enclosure; do not infer openings. */
export const house=roughNortheast(sourceCell,{
 id:"4155247406",class:"outbuilding",boundary:"border",numbers:[],residentialParts:[],
 stations:vodBrickBorderSource.witness,
 roofMass:[{part:"4155247406",pitch:.56,ends:1.04,ink:"brownSlateRoof"}],
 fronts:[{part:"4155247406",edge:3,finish:"warmBrick",bands:[
  ["upperMasonry","warmBrick",.008,.992,1.78,2.77,.035],
  ["woodEaveShadow","shopWalnut",.012,.988,2.76,2.995,.069],
 ]}],
});