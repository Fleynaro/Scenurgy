import type {WestKamskayaFrontageProfile} from "./index";
/** The two adjacent high windows identify this white gable across both public
 * views; the hedge hides the ground floor. Never substitute a guessed entry. */
export const whiteAttic = {
 id:"1580120834",row:857,stations:[1759222600,1759222597],front:5,peak:6,eave:3.11,
 frontInk:"chalk",sideInk:"chalk",gableInk:"chalk",roof:"fadedZincRoof",roofTrim:"sill",
 openings:[{u:.405,y:4.03,w:.75,h:1.04,kind:"window",frame:"sill",lights:1},
           {u:.555,y:4.03,w:.77,h:1.04,kind:"window",frame:"sill",lights:1}],
} as const satisfies WestKamskayaFrontageProfile;
