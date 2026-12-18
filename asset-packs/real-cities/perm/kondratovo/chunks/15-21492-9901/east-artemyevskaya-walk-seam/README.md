# East to Artemyevskaya walk seam

The three selected runs are from the live local MapToGame HTTP page
15/21492/9901. Use `18371591` only from stations `0..6` between the
already-drawn crossing approaches. It does not duplicate stations `6..11`
or `11..20`. Its two intermediate contacts are to the existing road
`19445561` and the path `5912672`. The latter runs from the eastern
`5923298` connection to the already paved `1639692` endpoint; the
temporary northern cutoff is where `5923298` actually meets the axis,
less than 11 mm from the original endpoint. No north extension is inferred.
`18374804` is already present and is not remade here.

The nominal 1.65 m ribbon is trimmed against existing paved area and the
known `4622394714` source plan; no surveyed point moves. Surface contact
where source ends are centimetres apart does not declare a new exact source
node. No new signs, road paint, structures or accessibility claims.
Run `python compile.py --check` with Shapely >= 2.1 to check generation.

Five street-and-court views were checked (`1408523356`, `1408522563`,
`1408520153`, `1408518113`, `1408523160`). The visible residential and
retail approaches have grey brick pavers and grass edging. Parked cars
and buildings hide much of the middle from street views; those parts
follow the archive only. No imagery, cars, shop signs, or inferred doors
are exported.
