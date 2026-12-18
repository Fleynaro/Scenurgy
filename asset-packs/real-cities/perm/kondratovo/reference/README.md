# Original photograph, not a second authored map tile

**A** is the exact public capture at the local metre origin. Its south-facing exterior is the image supplied by the owner. Never compare it to the unrelated north-facing **B** or the arts-school frontage **E** as though those were the same view. The camera fit uses the owner's reference, not a photograph textured onto the 3D scene. The image itself is not in this pack. [Camera and calibration facts](original-camera.ts).

The initial street pilot owner was archive tile 15/21490/9903. The current regional scene includes all four source tiles; this paragraph describes the optional photographed northern foreground, not a restriction on the expanded district. The original photograph was taken north of its boundary, in 9902. The optional gallery field **Уличная реконструкция исходной панорамы** adds a removable preview of the public street between the camera and the owner tile; it does not register world objects, produce a second playable tile, or generate cars or people. A pair of fluorescent crossing signs, a black streetlight and a low public roadside planting rail use the same pack builders as primary objects; their limited comparison-only pose is back-projected from visible ground contacts. These are estimates, not triangulated archive furniture. Turn it off to inspect only the surveyed pilot. The approximate grass band at left is explicitly marked as inferred. Only the original photograph's crossing has its individually counted and fitted paint in this reference context. The source pedestrian route includes its two approaches and is longer than the painted area.

Reproduce from the repository root using the authorized, locally running MapToGame v1 API (MAP_READ_TOKEN already set), never a public network source:

```powershell
node asset-packs/real-cities/perm/kondratovo/capture-layout.mjs --reference-north --http http://127.0.0.1:4186
```

The archive/ECEF frame determines positions in metres; the eye height, road camber and reconstructed facade details are estimates. Focal length and camera direction were independently registered to the original photo. The measured subpixel alignment applies only between the two photos, not to the buildings or materials. No real photo, license plate, security detail, or identifiable bystander is included.
