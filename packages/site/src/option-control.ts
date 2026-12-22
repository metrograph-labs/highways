import { controlOptions, textOptions, type ControlOption } from "./options.ts";
import type { Step, Strategy } from "@mark1russell7/highways";

/** The value of one option of a control, or `undefined` for the default. */
export type OptionValue = number | boolean | string | undefined;

/** The largest number of steps of a slider. An option with more steps, for example a seed, keeps only its number field. */
export const SLIDER_STEPS = 1000;

/** The range of a slider. */
export interface SliderRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** This function gives the range of the slider of a number option. It gives `undefined` for an option with a list of values, with an open range or with too many steps. */
export function sliderRange(d: ControlOption): SliderRange | undefined {
  if (d.type === "boolean" || d.type === "enum" || d.values !== undefined) return undefined;
  const span = d.max - d.min;
  if (!Number.isFinite(span) || span <= 0) return undefined;
  const step = d.step ?? (d.type === "integer" ? 1 : span / 100);
  return span / step > SLIDER_STEPS ? undefined : { min: d.min, max: d.max, step };
}

/** This function gives the place of the knob for a value. An open default, for example `Infinity`, is at the end of the range. A value that is not a number is at the start. */
export function sliderPlace(range: SliderRange, value: unknown): number {
  return typeof value === "number" && !Number.isNaN(value) ? Math.min(range.max, Math.max(range.min, value)) : range.min;
}

/** This function puts a slider next to a number field. Each move of the slider writes the field and gives its value at once. */
function withSlider(num: HTMLInputElement, key: string, range: SliderRange, standard: unknown, changed: (v: OptionValue) => void): HTMLInputElement {
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = String(range.min);
  slider.max = String(range.max);
  slider.step = String(range.step);
  slider.setAttribute("aria-label", `${key}, slider`);
  slider.value = String(sliderPlace(range, num.value === "" ? standard : Number(num.value)));
  slider.addEventListener("input", () => {
    num.value = String(Number(Number(slider.value).toPrecision(6)));
    changed(Number(num.value));
  });
  num.addEventListener("change", () => {
    // The field shows the value that acts: a number in the range, or the default for an empty field.
    if (num.value.trim() !== "") num.value = String(sliderPlace(range, Number(num.value)));
    else if (typeof standard === "number" && Number.isFinite(standard)) num.value = String(standard);
    slider.value = String(sliderPlace(range, num.value === "" ? standard : Number(num.value)));
  });
  return slider;
}

/** The parts of a control that a page can add. */
export interface ControlParts {
  /** With `true`, a number option with a range also gets a slider, and each move of the slider gives a new value. */
  readonly slider?: boolean;
  /** The default value of the option. An empty field shows it again. */
  readonly standard?: unknown;
}

/** This function gives the control of one option: a check box, a list or a number field. The function `changed` gets each new value. */
export function optionControl(id: string, key: string, d: ControlOption, value: unknown, changed: (v: OptionValue) => void, parts: ControlParts = {}): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = d.type === "boolean" ? "cmp-option check" : "cmp-option";
  wrap.title = d.describe;
  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = key;
  let input: HTMLInputElement | HTMLSelectElement;
  if (d.type === "boolean") {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = value === true;
    box.addEventListener("change", () => changed(box.checked));
    input = box;
    wrap.append(box, label);
  } else if (d.type === "enum") {
    const select = document.createElement("select");
    // Without a value of the list, the first entry keeps the default of the strategy.
    if (typeof value !== "string" || !d.values.includes(value)) select.append(new Option("default", "", false, true));
    for (const v of d.values) select.append(new Option(v, v, false, v === value));
    select.addEventListener("change", () => changed(select.value === "" ? undefined : select.value));
    input = select;
    wrap.append(label, select);
  } else if (d.values !== undefined) {
    // A number option with a list of values gets a list. Without a value, the first entry keeps the default of the strategy.
    const select = document.createElement("select");
    if (typeof value !== "number" || !d.values.includes(value)) select.append(new Option("default", "", false, true));
    for (const v of d.values) select.append(new Option(String(v), String(v), false, v === value));
    select.addEventListener("change", () => changed(select.value === "" ? undefined : Number(select.value)));
    input = select;
    wrap.append(label, select);
  } else {
    const num = document.createElement("input");
    num.type = "number";
    num.min = String(d.min);
    num.max = String(d.max);
    num.step = String(d.step ?? (d.type === "integer" ? 1 : "any"));
    if (typeof value === "number" && Number.isFinite(value)) num.value = String(value);
    else num.placeholder = typeof value === "number" ? (value > 0 ? "∞" : "−∞") : "";
    num.addEventListener("change", () => changed(num.value.trim() === "" ? undefined : Number(num.value)));
    input = num;
    const range = parts.slider ? sliderRange(d) : undefined;
    wrap.append(label, num);
    if (range) {
      wrap.classList.add("slider");
      wrap.append(withSlider(num, key, range, parts.standard, changed));
    }
  }
  input.id = id;
  return wrap;
}

/**
 * This function gives the options of one strategy as a field set. Each option with a range gets a control.
 * Each other option shows its default value as text.
 * It gives `undefined` for a strategy without options.
 */
export function optionSet(
  prefix: string,
  strategy: Strategy<Step, object>,
  values: Readonly<Record<string, number | boolean | string>> | undefined,
  changed: (key: string, v: OptionValue) => void,
  legend: string = strategy.name,
  parts: Pick<ControlParts, "slider"> = {},
): HTMLFieldSetElement | undefined {
  const controls = controlOptions(strategy);
  const texts = textOptions(strategy);
  if (controls.length + texts.length === 0) return undefined;
  const group = document.createElement("fieldset");
  group.className = "cmp-option-set";
  const title = document.createElement("legend");
  title.textContent = legend;
  group.append(title, ...controls.map((o) => optionControl(`${prefix}-${strategy.name}-${o.key}`, o.key, o.declaration, values?.[o.key] ?? o.value, (v) => changed(o.key, v), { ...parts, standard: o.value })));
  for (const t of texts) {
    const row = document.createElement("div");
    row.className = "cmp-option fixed";
    row.title = `${t.describe} No control can set it, so it keeps its default.`;
    const name = document.createElement("span");
    name.textContent = t.key;
    const value = document.createElement("code");
    value.textContent = t.text;
    row.append(name, value);
    group.append(row);
  }
  return group;
}
