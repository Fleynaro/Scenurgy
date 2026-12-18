import {towerStreetReturnFaces,towerReturnWitnesses} from "../northeast-tower-street/sunward-return";
import sourceCell from "../../../stream-data/cells/x2-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
/** Independently addressable source owner. Do not copy its neighbouring facade or recreate this area from a grid. */
export const house=roughNortheast(sourceCell,{"id":"4499845020","class":"mixed","boundary":"border","numbers":["1"],"residentialParts":["4499840500"],"photo":"white-brick-tower","wallGroups":{"brick":[27,28,29,32,33,35,37,41],"white":[24,25,26,39,40],"glass":[30,31,34,38,42]},"fronts":towerStreetReturnFaces,"stations":["1408434448_648974664_23_1789966180","1408434087_648976354_23_1759222475","1408433437_648973379_23_1759222480"],"secondaryStations":towerReturnWitnesses});
