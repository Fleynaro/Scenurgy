import { flightLayouts, type FlightScheme } from "./space/scheme";

export function FlightSchemeSelector({
  value,
  change,
}: {
  value: FlightScheme;
  change: (next: FlightScheme) => void;
}) {
  return (
    <label>
      Control scheme
      <select
        value={value}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next === "squadrons" || next === "legacy") change(next);
        }}
      >
        {Object.entries(flightLayouts).map(([id, layout]) => (
          <option key={id} value={id}>
            {layout.label} · {layout.boost[0] === "Space" ? "Space" : "Shift"} boost
          </option>
        ))}
      </select>
    </label>
  );
}
