import source from "./two-one.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 2/1: красный кирпичный корпус с высокой линией металлической скатной кровли. Верхняя отметка сохранена из карты; упрощённый скат сверен по улице.",
 unobserved:{family:"plain",bayM:3.42,wall:"russet",detail:"deepBrick"},
 fronts:{east:{family:"red-rhythm",bayM:4,wall:"russet",detail:"deepBrick"},
    north:{family:"red-rhythm",bayM:4.28,wall:"russet",detail:"deepBrick"}},
 sightings:["1408423505_649003831_23_1691910388","1408425312_649006178_23_1691910926"],
 // No independent base-to-eave survey: use the archived ridge altitude,
 // not a taller roof invented from one uncalibrated crop.
 floors:()=>5,
 photographedRoof:{"3303596845":{sourceHeightM:15,eaveM:13.65,ridgeM:15,approximateRangeM:[13.5,17.5],
   across:[0,1],material:"fadedZincRoof",stationIds:["1408423505_649003831_23_1691910388","1408425312_649006178_23_1691910926"]}},
};
export const houseTwoOne=surveyedHouse(source,design);
