# Human builder

[Characters](../README.md) · [Body and garments](body/README.md) · [Head and hair](head/README.md) · [SDK](../../../packages/asset-sdk/README.md)

The [parameter decoder](parameters.ts) admits a sparse set of appearance controls. The exported `fields` and `defaults` are the complete schema, shared by direct callers and the model library. The [body controls](body/parameters.ts) and [head controls](head/parameters.ts) specify stable option IDs, group names and display ranges.

Stature is 1.45–2.10 m from ground to crown. Head height ranges from 12.3 to 14.5 percent of stature. The `femininity` blend changes adult morphology. All shape factors are independent continuous values from zero to one, with a 0.01 editor step. The body can carry substantial muscle and fat together. Pigmentation, clothing, hair and eyes use packed sRGB integers from 0 through 16777215. The builder never guesses a style or skin colour from a body shape. Choosing `none` in all three garment slots requests a smooth mannequin with no genital geometry.

The local frame uses metres, Y up, Z forward, positive X on the figure's left. Parameters describe a neutral bind pose. Facial coefficients and pose controls belong to a specific live instance, so changing an expression never changes a recipe hash. The fixed morphology is independent of the seed.
