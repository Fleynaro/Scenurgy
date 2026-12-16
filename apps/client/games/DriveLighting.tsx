import {
  checkedLighting,
  lightingPresets,
  lightingSliders,
  sameLighting,
  shadowModes,
  tones,
  type LightingOptions,
} from "./drive/lighting";

const presetLabels = { fast: "Fast", natural: "Natural", film: "Film" } as const;
const toneLabels = { aces: "ACES · Film", neutral: "Neutral · PBR", standard: "Standard", off: "Off" };
const shadowLabels = { auto: "Auto", off: "Off", "512": "512 · Low", "1024": "1024 · Medium", "2048": "2048 · High" };

export function DriveLighting({
  value,
  onChange,
  disabled = false,
}: {
  value?: LightingOptions | undefined;
  onChange: (next: LightingOptions) => void;
  disabled?: boolean;
}) {
  const current = value ?? lightingPresets.natural;
  const preset = (Object.keys(lightingPresets) as (keyof typeof lightingPresets)[]).find((key) =>
    sameLighting(current, lightingPresets[key]),
  );
  return (
    <fieldset className="drive-lighting" disabled={disabled}>
      <legend>Lighting & atmosphere</legend>
      <p>Set the mood without changing your texture quality, render scale or view distance.</p>
      <div aria-label="Lighting preset" className="drive-light-presets">
        {(Object.keys(presetLabels) as (keyof typeof presetLabels)[]).map((key) => (
          <button key={key} type="button" aria-pressed={preset === key} onClick={() => onChange(lightingPresets[key])}>
            {presetLabels[key]}
          </button>
        ))}
      </div>
      <div className="drive-light-selects">
        <label>
          Tone mapping
          <select
            value={current.tone}
            onChange={(e) => {
              const tone = tones.find((mode) => mode === e.currentTarget.value);
              if (tone) onChange({ ...current, tone });
            }}
          >
            {tones.map((tone) => <option key={tone} value={tone}>{toneLabels[tone]}</option>)}
          </select>
        </label>
        <label>
          Shadow quality
          <select
            value={current.shadows}
            onChange={(e) => {
              const shadows = shadowModes.find((mode) => mode === e.currentTarget.value);
              if (shadows) onChange({ ...current, shadows });
            }}
          >
            {shadowModes.map((mode) => <option key={mode} value={mode}>{shadowLabels[mode]}</option>)}
          </select>
        </label>
      </div>
      <div className="drive-light-sliders">
        {(Object.keys(lightingSliders) as (keyof typeof lightingSliders)[]).map((key) => {
          const { label, min, max, step, unit } = lightingSliders[key];
          return (
            <label key={key}>
              <span>{label}</span>
              <output aria-hidden="true">{current[key].toFixed(key === "exposure" ? 1 : 2)}{unit}</output>
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={current[key]}
                onChange={(e) => onChange(checkedLighting({ ...current, [key]: e.currentTarget.valueAsNumber }))}
              />
            </label>
          );
        })}
        <label className="drive-clouds">
          Procedural clouds
          <input
            type="checkbox"
            checked={current.clouds}
            onChange={(e) => onChange({ ...current, clouds: e.currentTarget.checked })}
          />
        </label>
      </div>
    </fieldset>
  );
}
