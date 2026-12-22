// The objective selector of the strategies page and of the atlas page. The address of the page keeps the choice, so a link gives the same view.
import { TUNE_OBJECTIVES, TUNE_TARGETS } from "@mark1russell7/highways/tune";
import { escapeAttribute as esc } from "@mark1russell7/text";
import { choiceOf, searchOf, type ObjectiveChoice } from "./objective.ts";

/** This function gives a group of radio buttons as HTML. */
const radios = (name: string, label: string, values: readonly (readonly [string, string])[], current: string, off = false): string =>
  `<div class="field${off ? " off" : ""}"><span class="res-label" id="${name}-label">${esc(label)}</span><div class="seg" role="radiogroup" aria-labelledby="${name}-label">${values
    .map(([v, text]) => `<label><input type="radio" name="${name}" value="${esc(v)}"${v === current ? " checked" : ""}${off ? " disabled" : ""} /><span>${esc(text)}</span></label>`)
    .join("")}</div></div>`;

/**
 * This function puts the selector in an element and gives the choice of the address. Each new choice changes the address and starts `pick`.
 *
 * @param el - The element that gets the two groups of radio buttons.
 * @param pick - The function that draws the page again with the new choice.
 */
export function objectiveControl(el: HTMLElement, pick: (choice: ObjectiveChoice) => void): ObjectiveChoice {
  const draw = (choice: ObjectiveChoice): void => {
    el.innerHTML =
      radios("objective", "What comes first", [["", "No objective"], ...TUNE_OBJECTIVES.map((o) => [o.id, o.label] as const)], choice.objective?.id ?? "") +
      radios("gap", "Target gap between lanes", [["", "No target"], ...TUNE_TARGETS.map((t) => [String(t), `${t} units`] as const)], String(choice.target ?? ""), choice.objective === undefined);
    for (const input of el.querySelectorAll<HTMLInputElement>("input"))
      input.addEventListener("change", () => {
        const value = (name: string): string => el.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? "";
        const next = choiceOf(`?objective=${value("objective")}&gap=${value("gap")}`);
        history.replaceState(null, "", `${location.pathname}${searchOf(next)}${location.hash}`);
        draw(next);
        // The new buttons replace the old ones, so the focus goes back to the button of the same choice.
        el.querySelector<HTMLInputElement>(`input[name="${input.name}"]:checked`)?.focus();
        pick(next);
      });
  };
  const first = choiceOf(location.search);
  draw(first);
  return first;
}
