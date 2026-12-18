import {northPassageEnd} from "./twenty-west-north-end";
import source from "./twenty-west.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** №20: longer wrapping cocoa gallery rows than №8, three main roof extents and exposed ochre gable with isolated windows. */
const façade:HouseReview={
  description:"Дом 20: длинные полосы широких рам на коричневых полях, охристый торец и три исходные секции. Фактуру фасада сверял с разных сторон.",
  unobserved:{family:"plain",bayM:4,wall:"honey",detail:"deepBrick"},
  fronts:{west:{family:"cocoa-gallery",bayM:5.72,wall:"honey",detail:"darkBrick"},
    east:{family:"ochre-columns",bayM:4.65,wall:"goldBrick",detail:"darkBrick"},
    north:{family:"plain",bayM:4.8,wall:"warmBrick",detail:"honey"}},
  buildObservedWall:northPassageEnd,
  sightings:["1408387421_649003663_23_1691911381","1408388459_649003719_23_1691911385","1408389574_649003786_23_1691911389","1408385983_649003034_23_1759223544","1408385721_649007503_23_1759223609","1408389885_649015609_23_1691911502"],
};
export const houseTwentyWest=surveyedHouse(source,façade);
