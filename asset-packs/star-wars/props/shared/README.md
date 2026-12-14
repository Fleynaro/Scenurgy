# Shared static props

[Star Wars props](../README.md)

Non-catalog construction helpers used by the Theed and Invisible Hand furnishing builders. The shared writer produces local meshes, semantic slots, physical supports and collider recipes. Each family owns its own symbols, mounting contract, profiles, parts and controls. Legacy Theed identity and geometry are retained by its family adapter. This directory has no Models card or art assets of its own.

The [mount-aware inspection helper](mounted-inspection.ts) reads a ceiling attachment and measures the local reach and drop of that projection. It presents the downward-facing side with no floor and a single cool light below it. The linear vertex scan is limited to these mounted projections, with constant scratch memory, no extra geometry and no change to the physical attachment or the installed model. See the [Gallery review](../README.md#native-gallery-review).
