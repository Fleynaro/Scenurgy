import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
import {vodBrickBorderSource} from "../northeast-vodoprovodnaya-brick-border";
/** Distinct lower hipped roof, not the higher silhouette of the neighboring
 * dwelling. The outer wall is visible above the fence; no door is invented. */
export const house=roughNortheast(sourceCell,{
 id:"3904604730",class:"outbuilding",boundary:"border",numbers:[],residentialParts:[],
 stations:vodBrickBorderSource.witness.slice(1),
 roofMass:[{part:"3904604730",pitch:.48,ends:.92,ink:"brownSlateRoof"}],
 fronts:[{part:"3904604730",edge:2,finish:"warmBrick",bands:[
  ["upperOchreWall","warmBrick",.013,.987,1.84,2.78,.036],
  ["dullTimberRoofBelt","shopWalnut",.019,.981,2.77,2.993,.062],
 ]}],
});