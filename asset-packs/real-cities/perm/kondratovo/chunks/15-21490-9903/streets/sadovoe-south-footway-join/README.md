# Southwest Sadovoe pedestrian connection

The two archived walking records `13658757` (index 308) and `13658870` (index 303) on page `15/21490/9903` share exact nodes with existing source lanes `14913098` and `19391054`. Their connected portion is 85 metres. The remaining small eastern dead-end of 13658757 stays out of the preview until its destination can be matched.

Several public views show gravel and earth at the two separated approaches. Outside those views the mesh uses a nominal width and neutral worn material only, without simulated curbs, building entrances, gates or assertions of present passability. The earlier exposed aggregate on 14913098 is subtracted; only its source-bound continuation is dressed. No new lane is built.

`python compile.py --check` verifies the 96 m cell slices and original node coordinates and that neither walk layers nor the authored gravel are doubled. Shapely 2.1 is needed to regenerate; original panoramas are never used by the runtime.
