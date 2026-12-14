# View contracts

[Packages](../README.md)

The [public view types](view.ts) describe a scoped camera flight session,
presentation residency controls, picked surface data and optional observer
bookmarks. The Models viewer and Vector World can reuse these contracts
without sharing ownership of a preview, opening a journal, or deciding how
a new world is generated. All mutable camera and input state belongs to the
live renderer.
