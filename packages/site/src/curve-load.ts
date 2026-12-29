import { errorMessage } from "@mark1russell7/text";
import type * as CurveCode from "./curve-code.ts";

/** The code of the curves of the map. */
export type Curves = typeof CurveCode;

/** What a page does with the code of the curves. */
export interface CurvePage {
  /** This function loads the code. */
  readonly load: () => Promise<Curves>;
  /** This function draws the map again, after the load. */
  readonly draw: () => void;
  /** This function shows the text of a load that fails. */
  readonly show: (fault: string) => void;
  /** This function takes the text of a fault away, when a later load has no fault or when the curve is straight again. */
  readonly clear: (fault: string) => void;
}

/** The loader of the code of the curves. The first drawing has straight curves, so the code loads at the first other curve, one time. */
export class CurveLoader {
  /** The code, or `undefined` before the end of the load. The map then draws polylines. */
  code: Curves | undefined;
  #load: Promise<void> | undefined;
  #fault: string | undefined;
  /** The curve of the last drawing. A load that fails has no text to show when the map has straight curves again. */
  #curve = "straight";
  readonly #page: CurvePage;
  constructor(page: CurvePage) {
    this.#page = page;
  }

  /** This method tells the loader which curve the next drawing has. After a load that fails, the next call tries again. */
  want(curve: string): Promise<void> | undefined {
    this.#curve = curve;
    if (curve === "straight") {
      this.#clear();
      return undefined;
    }
    if (this.code !== undefined) return undefined;
    this.#load ??= this.#page.load().then(
      (code) => {
        this.code = code;
        this.#clear();
        this.#page.draw();
      },
      (error: unknown) => {
        this.#load = undefined;
        if (this.#curve === "straight") return;
        this.#fault = `The curve did not load: ${errorMessage(error)}`;
        this.#page.show(this.#fault);
      },
    );
    return this.#load;
  }

  #clear(): void {
    if (this.#fault === undefined) return;
    this.#page.clear(this.#fault);
    this.#fault = undefined;
  }
}
