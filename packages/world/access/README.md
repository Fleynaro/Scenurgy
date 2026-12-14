# Read-only World queries

[Parent module and public entry](../README.md)

[WorldQuery](query.ts) captures one immutable World revision and checks a
host-issued visibility grant against its exact World, timeline and catalog.
It pages direct relation members and reads entities and named subjects.
Unknown or incomplete data never authorizes a new operation. The query path
has no mutation callback and never invokes a generator.
