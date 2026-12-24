// HOME-COPIES: the functions of the home packages give the same bits as the copies that they replace.
// The old copies stay in this test only, so that a change of a home shows here first.
import { readdirSync, readFileSync } from "node:fs";
import { fnv1a32 as homeFnv1a32, mulberry32 as homeMulberry32 } from "@mark1russell7/rigor-generators";
import { countOverlaps as homeCountOverlaps, crossingPoint as homeCrossingPoint, grow, polylineLength as homePolylineLength, type Region } from "@mark1russell7/layout-contract";
import { holm as homeHolm, median as homeMedian, quantile, sd, signTest, spearman as homeSpearman } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { crossingPoint, inflate, polylineLength } from "../../geom.ts";
import { countOverlaps } from "../links.ts";
import { kendallTau } from "../measures/stats.ts";
import { regionBounds } from "./forms.ts";
import { bootstrapMedian } from "./gap.ts";
import { fnv1a32, mulberry32, utf8 } from "./hash.ts";
import { signTestPower } from "./set.ts";

/** The old `mulberry32` of `hash.ts`. */
function oldMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The old `rng` of `fixtures.ts` and the other copies of `mulberry32` in the repository. */
function oldRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The old median of the scripts and the site: the middle value, or the midpoint of the two middle values. */
function oldMedian(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** The old `fnv1a32` of `hash.ts`: FNV-1a over the UTF-8 bytes of each code point. A lone surrogate gives its own 3 bytes. */
function oldWtf8Fnv1a32(text: string): number {
  const bytes: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  let h = 0x811c9dc5;
  for (const byte of bytes) {
    h ^= byte;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The old `fnv1a` of `corridors`: FNV-1a over the UTF-16 code units. */
function oldUtf16Fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The old upper median of `manifolds`, `fdeb` and `levels.ts`: the value at `Math.floor(n / 2)` of the sorted list, or 0 for none. */
function oldUpperMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** The 1000 seeds of the test: small, negative, large, above 32 bits and not whole. */
const SEEDS: number[] = Array.from({ length: 1000 }, (_, i) => [i, -i, i * 2654435761, 2 ** 32 + i * 7919, i + 0.5, -i - 0.25, 2 ** 53 - i][i % 7]!);

/** This function gives 1000 well-formed strings from a seed: ASCII, two-byte, three-byte and four-byte characters. */
function strings(): string[] {
  const r = oldRng(7);
  const ranges: [number, number][] = [[0x20, 0x7f], [0x80, 0x7ff], [0x800, 0xd7ff], [0xe000, 0xffff], [0x10000, 0x10ffff]];
  return Array.from({ length: 1000 }, (_, i) => {
    let s = i % 3 === 0 ? `${i}:container` : "";
    const n = Math.floor(r() * 12);
    for (let k = 0; k < n; k++) {
      const [lo, hi] = ranges[Math.floor(r() * ranges.length)]!;
      s += String.fromCodePoint(lo + Math.floor(r() * (hi - lo + 1)));
    }
    return s;
  });
}

/** This function gives 1000 strings from a seed, with lone surrogates, surrogate pairs and the other ranges of code units. */
function surrogateStrings(): string[] {
  const r = oldRng(13);
  const ranges: [number, number][] = [[0x20, 0x7f], [0x80, 0x7ff], [0x800, 0xd7ff], [0xd800, 0xdbff], [0xdc00, 0xdfff], [0xe000, 0xffff]];
  return Array.from({ length: 1000 }, (_, i) => {
    let s = i % 4 === 0 ? `${i}:edge` : "";
    const n = Math.floor(r() * 12);
    for (let k = 0; k < n; k++) {
      if (r() < 0.2) s += String.fromCodePoint(0x10000 + Math.floor(r() * 0x100000));
      else {
        const [lo, hi] = ranges[Math.floor(r() * ranges.length)]!;
        s += String.fromCharCode(lo + Math.floor(r() * (hi - lo + 1)));
      }
    }
    return s;
  });
}

/** The hand-made strings of the hash tests: lone high and low surrogates, two high surrogates, one pair and the empty string. */
const EDGE_TEXTS = ["\uD800", "\uDFFF", "a\uDC00b", "\uD800\uD800", "\uDBFF\uDFFF", ""];

describe("HOME-COPIES: the home functions give the bits of the old copies", () => {
  it("gives the same 64 numbers of mulberry32 for each of 1000 seeds", () => {
    for (const seed of SEEDS) {
      const [a, b, c, d] = [oldMulberry32(seed), oldRng(seed), homeMulberry32(seed), mulberry32(seed)];
      const e = rng(seed);
      for (let k = 0; k < 64; k++) {
        const x = a();
        expect([b(), c(), d(), e()]).toEqual([x, x, x, x]);
      }
    }
  });

  it("gives the same fnv1a32 for 1000 well-formed strings", () => {
    for (const s of strings()) expect(homeFnv1a32(s)).toBe(fnv1a32(s));
  });

  it("gives another fnv1a32 for a lone surrogate with the default input, so hash.ts uses the input wtf8", () => {
    expect(homeFnv1a32("\uD800")).not.toBe(fnv1a32("\uD800"));
    expect(fnv1a32("\uD800")).toBe(1973925784);
  });

  it("gives the old fnv1a32 of hash.ts with the input wtf8, for 1000 strings with lone surrogates", () => {
    for (const s of [...surrogateStrings(), ...EDGE_TEXTS]) {
      const old = oldWtf8Fnv1a32(s);
      expect([homeFnv1a32(s, { input: "wtf8" }), fnv1a32(s)]).toEqual([old, old]);
    }
  });

  it("gives the old fnv1a of corridors with the input utf16, for 1000 strings with lone surrogates", () => {
    for (const s of [...surrogateStrings(), ...EDGE_TEXTS]) expect(homeFnv1a32(s, { input: "utf16" })).toBe(oldUtf16Fnv1a(s));
  });

  it("gives the old upper median with quantile and the method higher, for 1000 lists of 1 to 40 values", () => {
    const r = oldRng(17);
    for (let i = 0; i < 1000; i++) {
      const n = 1 + Math.floor(r() * 40);
      const xs = Array.from({ length: n }, () => (r() < 0.05 ? Infinity : (r() - 0.3) * 10 ** Math.floor(r() * 12)));
      expect(Object.is(quantile(xs, 0.5, "higher"), oldUpperMedian(xs))).toBe(true);
    }
    for (const xs of [[1, 2], [4, 3, 2, 1], [5, 1, 3, 2, 4, 6], [-0, 0], [0, -0]]) expect(Object.is(quantile(xs, 0.5, "higher"), oldUpperMedian(xs))).toBe(true);
    expect(oldUpperMedian([])).toBe(0);
  });

  it("gives the same first 5 numbers of mulberry32 for the seeds 0, 1 and 12345", () => {
    for (const seed of [0, 1, 12345]) {
      const [a, b, c] = [oldRng(seed), homeMulberry32(seed), rng(seed)];
      for (let k = 0; k < 5; k++) {
        const x = a();
        expect([b(), c()]).toEqual([x, x]);
      }
    }
  });

  it("gives the same median for 1000 lists of 1 to 40 values, with Infinity in some lists", () => {
    const r = oldRng(11);
    for (let i = 0; i < 1000; i++) {
      const n = 1 + Math.floor(r() * 40);
      const xs = Array.from({ length: n }, () => (r() < 0.05 ? Infinity : (r() - 0.3) * 10 ** Math.floor(r() * 12)));
      expect(Object.is(homeMedian(xs), oldMedian(xs))).toBe(true);
    }
  });
});

/** The old `signTestPower` of `set.ts`. */
function oldSignTestPower(families: number, level: number): number | undefined {
  for (let k = Math.ceil(families / 2); k <= families; k++) {
    let tail = 0;
    let c = 1;
    for (let i = 0; i <= families - k; i++) {
      tail += c;
      c = (c * (families - i)) / (i + 1);
    }
    if (Math.min(1, (2 * tail) / 2 ** families) < level) return k;
  }
  return undefined;
}

/** The old `kendallTau` of `stats.ts`. */
function oldKendallTau(a: readonly number[], b: readonly number[], seed: number): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 1;
  let concordant = 0;
  let discordant = 0;
  let tieA = 0;
  let tieB = 0;
  const visit = (i: number, j: number): void => {
    const da = Math.sign(a[i]! - a[j]!);
    const db = Math.sign(b[i]! - b[j]!);
    if (da === 0 && db === 0) return;
    if (da === 0) tieA++;
    else if (db === 0) tieB++;
    else if (da === db) concordant++;
    else discordant++;
  };
  if (n <= 1500) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) visit(i, j);
  } else {
    const R = oldRng(seed);
    for (let k = 0; k < 200_000; k++) {
      const i = Math.floor(R() * n);
      const j = Math.floor(R() * n);
      if (i !== j) visit(i, j);
    }
  }
  const den = Math.sqrt((concordant + discordant + tieA) * (concordant + discordant + tieB));
  return den === 0 ? 1 : (concordant - discordant) / den;
}

/** The old type 7 quantile of `stats.ts`, of `gates/paired.ts` and of `search-objective.ts`. */
function oldQuantile(values: readonly number[], p: number): number {
  const s = [...values].sort((a, b) => a - b);
  const at = p * (s.length - 1);
  const lo = Math.floor(at);
  return s[lo]! + (s[Math.min(s.length - 1, lo + 1)]! - s[lo]!) * (at - lo);
}

/** The old nearest-rank quantile of `promotion.ts`. */
function oldNearestRank(xs: readonly number[], q: number): number {
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]!;
}

/** The old `bootstrapMedian` of `gap.ts`. */
function oldBootstrapMedian(values: readonly number[], runs: number, level: number, seed: number): { median: number; lo: number; hi: number } {
  const r = oldMulberry32(seed);
  const medians: number[] = [];
  for (let i = 0; i < runs; i++) medians.push(oldQuantile(Array.from(values, () => values[Math.floor(r() * values.length)]!), 0.5));
  const tail = (1 - level) / 2;
  return { median: oldQuantile(values, 0.5), lo: oldQuantile(medians, tail), hi: oldQuantile(medians, 1 - tail) };
}

/** The old `spearman` of `queue.ts`. */
function oldSpearman(a: readonly number[], b: readonly number[]): number {
  const ranks = (xs: readonly number[]): number[] => {
    const idx = xs.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]);
    const out = new Array<number>(xs.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
      for (let k = i; k <= j; k++) out[idx[k]![1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return out;
  };
  const [ra, rb] = [ranks(a), ranks(b)];
  const mean = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;
  const [ma, mb] = [mean(ra), mean(rb)];
  let [num, da, db] = [0, 0, 0];
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i]! - ma) * (rb[i]! - mb);
    da += (ra[i]! - ma) ** 2;
    db += (rb[i]! - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

/** The old one-sided `signP` of `promotion.ts`: the p of `wins` or more wins. */
function oldSignP(wins: number, losses: number): number {
  const n = wins + losses;
  if (n === 0) return 1;
  let p = 0;
  let c = 1;
  for (let k = 0; k <= n; k++) {
    if (k >= wins) p += c;
    c = (c * (n - k)) / (k + 1);
  }
  return Math.min(1, p / 2 ** n);
}

/** The old two-sided `signP` of `search-objective.ts`. */
function oldSignP2(k: number, m: number): number {
  const n = k + m;
  if (n === 0) return 1;
  let tail = 0;
  let c = 1;
  for (let i = 0; i <= Math.min(k, m); i++) {
    tail += c;
    c = (c * (n - i)) / (i + 1);
  }
  return Math.min(1, (2 * tail) / 2 ** n);
}

/** The old `holm` of `promotion.ts` and `search-objective.ts`. */
function oldHolm(ps: readonly number[]): number[] {
  const order = ps.map((p, i) => [p, i] as const).sort((x, y) => x[0] - y[0]);
  const out = new Array<number>(ps.length);
  let run = 0;
  order.forEach(([p, i], j) => {
    run = Math.max(run, Math.min(1, (ps.length - j) * p));
    out[i] = run;
  });
  return out;
}

/** The old `spreadOf` of `case-order-verdict.ts`: the standard deviation over the median. */
function oldSpread(times: readonly number[]): number {
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const variance = times.reduce((a, b) => a + (b - mean) ** 2, 0) / (times.length - 1);
  return Math.sqrt(variance) / oldQuantile(times, 0.5);
}

/** The old `regionBounds` of a polygon, of `forms.ts`. */
function oldPolygonBounds(points: readonly (readonly [number, number])[]): { x: number; y: number; w: number; h: number } {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** This function gives lists of 2 to 40 finite values from a seed, with ties in half of the values. */
function lists(count: number, seed: number): number[][] {
  const r = oldRng(seed);
  return Array.from({ length: count }, () => Array.from({ length: 2 + Math.floor(r() * 39) }, () => (r() < 0.5 ? 1 + Math.floor(r() * 6) : 0.5 + r() * 100)));
}

describe("the second set of home functions gives the bits of the old copies", () => {
  it("gives the same power of the sign test for 0 to 200 families and 3 levels", () => {
    for (let n = 0; n <= 200; n++) for (const level of [0.05, 0.01, 0.005]) expect(signTestPower(n, level)).toBe(oldSignTestPower(n, level));
  });

  it("gives the p of the sign test on one side and on two sides, for 0 to 40 wins and losses. The home rounds one time, so the last bits can differ", () => {
    for (let k = 0; k <= 40; k++)
      for (let m = 0; m <= 40; m++)
        for (const [home, old] of [[signTest(k, m), oldSignP(k, m)], [signTest(k, m, 2), oldSignP2(k, m)]] as const) {
          expect(Math.abs(home - old)).toBeLessThanOrEqual(1e-14 * old);
          for (const level of [0.05, 0.01]) expect(home < level).toBe(old < level);
        }
  });

  it("gives the same rank correlations for 1000 pairs of lists", () => {
    lists(1000, 23).forEach((a, i) => {
      const b = a.map((x, k) => (k % 3 === 0 ? x : (x * 7919 * (k + 1)) % 11));
      expect(homeSpearman(a, b)).toBe(oldSpearman(a, b));
      expect(kendallTau(a, b, i)).toBe(oldKendallTau(a, b, i));
      expect(kendallTau(a, b.slice(1), i)).toBe(oldKendallTau(a, b.slice(1), i));
    });
    expect([homeSpearman([1, 1, 1], [1, 2, 3]), kendallTau([], [])]).toEqual([0, 1]);
  });

  it("gives the same sample of pairs above the exact limit of kendallTau", () => {
    const r = oldRng(29);
    const a = Array.from({ length: 1600 }, () => r());
    const b = a.map((x) => x + r());
    for (const seed of [1, 2, 9]) expect(kendallTau(a, b, seed)).toBe(oldKendallTau(a, b, seed));
  });

  it("gives the same quantiles for 1000 lists, by the linear rule and by the nearest rank", () => {
    const r = oldRng(31);
    for (const xs of lists(1000, 37)) {
      const q = r();
      expect(quantile(xs, q)).toBe(oldQuantile(xs, q));
      const some = xs.map((x) => (x > 95 ? Infinity : x));
      for (const p of [q, 0.025, 0.975, 0, 1]) expect(quantile(some, p, "nearest-rank")).toBe(oldNearestRank(some, p));
    }
  });

  it("gives the same bootstrap interval of the median for 60 lists", () => {
    lists(60, 41).forEach((xs, i) => expect(bootstrapMedian(xs, { runs: 300, level: 0.9, seed: i })).toEqual(oldBootstrapMedian(xs, 300, 0.9, i)));
  });

  it("gives the same Holm correction for 300 lists of p values", () => {
    for (const xs of lists(300, 43)) {
      const ps = xs.map((x) => x / 101);
      expect(homeHolm(ps).map((h) => h.adjusted)).toEqual(oldHolm(ps));
    }
  });

  it("gives the same relative spread for 1000 lists of times", () => {
    for (const xs of lists(1000, 47)) expect(sd(xs) / homeMedian(xs)).toBe(oldSpread(xs));
  });

  it("gives the same bounds of 1000 polygons and of the other regions", () => {
    const r = oldRng(53);
    for (let i = 0; i < 1000; i++) {
      const points = Array.from({ length: 3 + Math.floor(r() * 9) }, () => [r() * 90 - 40, r() * 90 - 40] as const);
      expect(regionBounds({ kind: "polygon", points })).toEqual(oldPolygonBounds(points));
    }
    const regions: Region[] = [{ kind: "rect", x: 1, y: 2, w: 3, h: 4 }, { kind: "circle", cx: 5, cy: 6, r: 2 }, { kind: "ellipse", cx: 5, cy: 6, rx: 2, ry: 3 }];
    expect(regions.map(regionBounds)).toEqual([{ x: 1, y: 2, w: 3, h: 4 }, { x: 3, y: 4, w: 4, h: 4 }, { x: 3, y: 3, w: 4, h: 6 }]);
  });
});

describe("the copies that stay differ from the function of the same name in a home", () => {
  it("clamps a box that gets smaller than nothing, and grow does not", () => {
    const box = { x: 0, y: 0, w: 4, h: 4 };
    expect(inflate(box, -3)).toEqual({ x: 3, y: 3, w: 0, h: 0 });
    expect(grow(box, -3)).toEqual({ x: 3, y: 3, w: -2, h: -2 });
  });

  it("refuses a crossing within 1e-9 of an end, and the home gives it", () => {
    const [a, b, c, d] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1e-10, y: -1 }, { x: 1e-10, y: 1 }];
    expect(crossingPoint(a, b, c, d)).toBeUndefined();
    expect(homeCrossingPoint(a, b, c, d)).toBeDefined();
  });

  it("adds the lengths with a square root, and the home uses hypot. The last bit can differ", () => {
    const r = oldRng(59);
    let differ = 0;
    for (let i = 0; i < 500; i++) {
      const p = Array.from({ length: 12 }, () => ({ x: r() * 50, y: r() * 50 }));
      const [own, home] = [polylineLength(p), homePolylineLength(p.map((q) => [q.x, q.y] as const))];
      expect(Math.abs(own - home)).toBeLessThan(1e-9);
      if (own !== home) differ++;
    }
    expect(differ).toBeGreaterThan(0);
  });

  it("does not count boxes that overlap by less than the tolerance of the links, and the home counts them", () => {
    const boxes = [{ id: "a", x: 0, y: 0, w: 10, h: 10 }, { id: "b", x: 9.6, y: 0, w: 10, h: 10 }];
    expect(countOverlaps(boxes)).toBe(0);
    expect(homeCountOverlaps(boxes)).toBe(1);
  });

  it("keeps the 3 bytes of a lone surrogate, and TextEncoder replaces it", () => {
    expect([...utf8("\uD800")]).toEqual([0xed, 0xa0, 0x80]);
    expect([...new TextEncoder().encode("\uD800")]).toEqual([0xef, 0xbf, 0xbd]);
  });
});

describe("the random numbers of the sources (CORPUS)", () => {
  it("come from the home package only: no source file has a generator of its own", () => {
    const root = new URL("../../", import.meta.url);
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith("homes.test.ts"));
    expect(files.length).toBeGreaterThan(100);
    // The number is the step of mulberry32, in its two forms.
    const own = files.filter((f) => /0x6d2b79f5|1831565813|Math\.random/i.test(readFileSync(new URL(f, root), "utf8")));
    expect(own).toEqual([]);
  });
});
