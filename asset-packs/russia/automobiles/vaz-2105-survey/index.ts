import { roadProvider } from "../provider";
import { decodeVaz2105Survey, surveyFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2105Survey, surveyFields, type SurveyParameters } from "./parameters";

const survey = roadProvider(
  "vaz2105Survey",
  "Vaz2105Survey",
  surveyFields.length,
  decodeVaz2105Survey,
  assemble,
);
export const Vaz2105SurveyBuilder = survey.Builder;
export type Vaz2105SurveyBuilder = InstanceType<typeof Vaz2105SurveyBuilder>;
export const linkVaz2105Survey = survey.link;
export const surveySymbols = survey.symbols;
