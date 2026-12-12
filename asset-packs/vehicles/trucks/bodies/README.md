# Cargo platforms and equipment

[Trucks](../README.md) · [Builder contracts](../../../../packages/asset-sdk/README.md)

[Body controls](controls.ts) describe the modular platform, containment, cargo and specialist mechanisms. A mounted unit receives its individual width, length, height, body class and cargo choice from the common [layout](../layout.ts). The [editor conditions](visibility.ts) inspect the body and load on the same active unit. A dormant second trailer cannot enable a freight group. Run the [layout tests](../../../../tests/unit/truck-layout.test.ts) to check schema and axle envelopes.
