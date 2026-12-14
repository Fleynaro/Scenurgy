// Dev-only first wave. These three existing gallery roots share most of
// the ship, palace, and temple dependencies. Loading them before gallery.ts
// splits the widest native import wave without creating a second registry,
// duplicating cards, or eagerly constructing a single model.
import "./levels/invisible-hand/ship-layout";
import "./levels/naboo/theed-palace";
import "./levels/jedi-temple/assembly";
