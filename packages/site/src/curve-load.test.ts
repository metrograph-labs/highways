import { describe, expect, it } from "vitest";
import * as code from "./curve-code.ts";
import { CurveLoader, type Curves } from "./curve-load.ts";

/** This function gives a loader with a page that records each step. Each load takes the next answer of the list. */
function loaderOf(answers: readonly (Curves | Error)[]) {
  const steps: string[] = [];
  let next = 0;
  const loader = new CurveLoader({
    load: () => {
      steps.push("load");
      const answer = answers[next++]!;
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
    draw: () => void steps.push("draw"),
    show: (fault) => void steps.push(`show ${fault}`),
    clear: (fault) => void steps.push(`clear ${fault}`),
  });
  return { loader, steps };
}

const FAULT = "The curve did not load: no network";

describe("the loader of the curves", () => {
  it("loads nothing for straight curves", () => {
    const { loader, steps } = loaderOf([code]);
    loader.want("straight");
    expect(steps).toEqual([]);
  });

  it("loads the code one time, then draws the map again", async () => {
    const { loader, steps } = loaderOf([code]);
    const first = loader.want("spline");
    expect(loader.want("arc")).toBe(first);
    await first;
    loader.want("arc");
    expect(steps).toEqual(["load", "draw"]);
    expect(loader.code?.curveStrategies.spline.name).toBe("spline");
  });

  it("shows a load that fails, and takes the text away when the next load has no fault", async () => {
    const { loader, steps } = loaderOf([new Error("no network"), code]);
    await loader.want("spline");
    expect(steps).toEqual(["load", `show ${FAULT}`]);
    await loader.want("arc");
    expect(steps.slice(2)).toEqual(["load", `clear ${FAULT}`, "draw"]);
  });

  it("takes the text of a fault away when the curve is straight again", async () => {
    const { loader, steps } = loaderOf([new Error("no network")]);
    await loader.want("spline");
    loader.want("straight");
    loader.want("straight");
    expect(steps.slice(2)).toEqual([`clear ${FAULT}`]);
  });

  it("shows no fault when the curve is straight again before the load fails, and the next curve tries again", async () => {
    const { loader, steps } = loaderOf([new Error("no network"), code]);
    const first = loader.want("spline");
    loader.want("straight");
    await first;
    expect(steps).toEqual(["load"]);
    await loader.want("spline");
    expect(steps).toEqual(["load", "load", "draw"]);
  });
});
