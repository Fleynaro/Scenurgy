import type {RoughProfile} from "../../../construction/rough-owner";
import census from "./survey.json";

type Coarse=NonNullable<RoughProfile["baseFacade"]>;
/** A small first visual pass, not a tracing of panes or a surveyed doorway.
 * The view identifiers point only to local public images, never to copied pixels. */
const observed:Readonly<Record<string,Coarse>>={
 "4804172896":{wall:"chalk",accent:"rust",roof:"roof",glass:"glass2",floors:16,roofForm:"flat",accentPattern:"vertical-bays",basis:"Vodoprovodnaya 2025-09-25: 1408480974 / 1408482721: two oblique views of the tall white and terracotta block"},
 "1580368184":{wall:"warmBand",accent:"panelConcrete",roof:"weatheredAnthraciteRoof",roofForm:"flat",basis:"Vodoprovodnaya 2025-09-25: 1408485269 / 1408482721: low brown plain exterior and dark roof edge only"},
 "6457134482":{wall:"creamSlat",roof:"weatheredAnthraciteRoof",glass:"smokeGlass",floors:2,roofForm:"pitched",basis:"Shosseynaya 2025-09-25: 1408458950 / 1408456504: pale horizontal timber, upper window and pitched silhouette; ground entry occluded"},
 "4346195076":{wall:"zinc",roof:"fadedZincRoof",roofForm:"flat",basis:"Shosseynaya 2025-09-25: 1408458950 / 1408456504: separate light folded-sheet front; no visible opening"},
 "2001226617":{wall:"shopWalnut",roof:"weatheredAnthraciteRoof",glass:"glass2",floors:1,roofForm:"pitched",basis:"Shosseynaya 2025-09-25: 1408446662 / 1408449310: dark steep sheet roof and wood trim; roadside gate not a building entry"},
};

export function southwestBaseProfile(id:string):RoughProfile{
 const entry=census.owners[id as keyof typeof census.owners];
 const sourceKinds=entry?.refs.map(f=>f.kind)??[];
 const type=sourceKinds.includes("urban-residential")?"urban-residential":
  sourceKinds.includes("urban-public")?"urban-public":sourceKinds[0]??"unknown";
 const baseFacade=observed[id];
 return {type,...(baseFacade?{baseFacade}:{})};
}

export const southwestPanoramaBaselineIds=Object.freeze(Object.keys(observed));
