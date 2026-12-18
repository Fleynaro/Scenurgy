import {cameraFromSurvey} from "../native-frame";
/** Independent projective registration to the image supplied by the user. WGS84 is
 * captured by the archive. Heading, pitch, and horizontal focal angle below are
 * recovered from matching image features; they are NOT a claim about 3D geometry.
 * This is the original point in 9902 looking SOUTH, not north-facing B in 9903. */
export const originalCapture={
 station:"1408409618_648996791_23_1759223974",width:1545,height:941,heading:178.688,pitch:5.171,
 horizontalFov:83.463,verticalFov:57.008,roll:.003,fx:865.493,cx:777.18,cy:468.99,
 cameraHeight:2.5,heightConfidence:"estimated from road-level zebra projection and nominal marking extent",
 orientationMatches:1934,medianPixelError:.42,
} as const;
export const originalCamera=cameraFromSurvey(0,originalCapture.cameraHeight,0,originalCapture.heading,
 originalCapture.pitch,originalCapture.horizontalFov,originalCapture.width/originalCapture.height);
