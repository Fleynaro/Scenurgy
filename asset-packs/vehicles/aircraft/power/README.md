# Propulsion and lift

[Aircraft](../README.md) · [Vehicle construction gates](../../AGENTS.md) · [Controls and vocabulary](controls.ts)

The aircraft provider calls these worker-local helpers. No other pack depends on their internal
geometry. Every spinning part has one oriented shaft in right-handed metres. A single rotor
profile must work with a longitudinal propeller, a vertical lift pod or a lateral tail rotor.
A counter-rotating propeller pair and a tilted ringed lift pod are independent recombinations
of that rule. Electric lift remains possible without any forward engine. A conventional
unpowered glider must contain neither spinners nor empty engine records.

Controls specify modelling dimensions, not aerodynamic performance. The worker derives
mounts and silhouettes from body and wing stations. The carrier owns the finished inventory,
physical policy, optical materials and level budgets.
