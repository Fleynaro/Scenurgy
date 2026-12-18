/** Only verified public verge edges within the street, not a blanket "each lawn has a curb".
 * B0/A217: pale boundary at the north of the unmarked parking pocket and across the narrow
 * grass islands. E267: rounded curb of the planted corner on the viewer's left (south side).
 * The separate planted civic island has its own edging in its own object, not double here.
 * No segment introduced by the rectangular archive viewport is ever treated as a real curb. */
export const vergeCurb:Readonly<Record<string,"north-pocket"|"lane-island">>={
 "2515237":"north-pocket",
 "3873446":"lane-island",
};
