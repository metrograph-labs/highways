// The screen set `packed-v1`: the box generators of `@mark1russell7/packing` as boards for a router.
// A packing input has boxes with no positions and no edges. Three steps make a board of it:
// 1. The registry of the shared families makes the boxes: `rect-scattered` of the contract, and 6 families of packing.
// 2. `edgeStep` of the contract adds the edges, the groups and the ports, from the step seeds `<seed>:edges` and `<seed>:ports`.
// 3. The default packer gives each box its place, and `applyPack` writes it.
// packing is a devDependency, so this file is in `scripts`, not in `src`. No code of the published package imports it.
import { applyPack, createFamilyRegistry, edgeStep, RECT_SCATTERED, toPackInput, type EdgeStepParams, type FamilyRegistry, type LayoutInput as SharedInput } from "@mark1russell7/layout-contract";
import { cardsFamily, dashboardFamily, edgeCasesFamily, galleryFamily, packDefault, rectGridFamily, wordCloudFamily } from "@mark1russell7/packing";
import { caseSeed, inputGraph, SCREEN_FAMILY_BY, type LayoutCell, type LayoutGenerator, type RouteInput, type ScreenFamily, type ScreenSet } from "../src/bench/screen/index.ts";
import type { Graph } from "../src/model.ts";

/** The space between two boxes of a family of the set that does not set its own. */
export const PACKED_GAP = 16;

/** The space of `rect-scattered`. Its container is fixed: with the gap 16, one of its 10 members has 12 boxes with no place. With the gap 4, each box has a place. */
export const PACKED_TIGHT_GAP = 4;

/** The member seeds of each family of `packed-v1` that the split `default` holds out. */
export const PACKED_V1_HELD_OUT: readonly number[] = [7, 8, 9];

/** The registry of the box families: the shared family of the contract, then the families of packing. */
const BOXES: FamilyRegistry<SharedInput> = createFamilyRegistry<SharedInput>([
  RECT_SCATTERED,
  ...([rectGridFamily, galleryFamily, dashboardFamily, cardsFamily, wordCloudFamily, edgeCasesFamily] as unknown as (typeof RECT_SCATTERED)[]),
]);

/** The routing cells of a family: the parameters of `edgeStep` that are also cells of the taxonomy. */
type EdgeCells = Required<Pick<EdgeStepParams, "edgeDensity" | "groups" | "ports">> & { readonly edgeShape: NonNullable<LayoutCell["edgeShape"]> };

/** The fields of one family of the set. */
interface PackedFields {
  /** The name of the box family in the registry. */
  readonly boxes: string;
  /** The name of the screen family. The default is the name of the box family. */
  readonly name?: string;
  readonly shows: string;
  /** The base seed. The member `k` has the seed `caseSeed(base, k)`. */
  readonly base: number;
  /** The dimensions of the box family away from their defaults. */
  readonly dims?: Readonly<Record<string, string | number>>;
  readonly gap?: number;
  readonly edges: EdgeCells;
  /** The cells that the packer reads. */
  readonly cell: LayoutCell;
}

/** A board of the set: the graph, its generator record and the ids of its obstacles. */
interface PackedBoard {
  readonly graph: Graph;
  readonly generator: LayoutGenerator;
  readonly obstacles: readonly string[];
}

/** This function makes one board. It throws when the packer leaves a box with no place, because a router needs a place for each box. */
function packedBoard(fields: PackedFields, seed: number): PackedBoard {
  const { boxes: family, dims = {}, gap = PACKED_GAP, edges } = fields;
  const bare = { ...BOXES.generate(family, seed, dims), gap };
  // The packer reads the boxes alone. Thus the edges and the groups do not change the places.
  const output = packDefault(toPackInput(bare));
  if (output.overflow.length > 0) throw new Error(`The packer has no place for ${output.overflow.length} boxes of "${family}" at the seed ${seed}.`);
  const placed = applyPack(edgeStep(bare, edges, seed), output);
  const { name, version, params } = bare.generator!;
  return {
    // The router reads no container and no group of the packer, and the two contracts have the same fields for the boxes and the edges.
    graph: inputGraph(placed as unknown as RouteInput),
    generator: { name: "packed", version: 1, params: { gap, edges, base: { name, version, params } }, seed },
    obstacles: (placed.obstacles ?? []).map((o) => o.id),
  };
}

/** This function gives a screen family of the set with 10 members. It keeps the board of its last member. */
function packedFamily(fields: PackedFields): ScreenFamily {
  let last: { readonly k: number; readonly board: PackedBoard } | undefined;
  const board = (k: number): PackedBoard => {
    if (last?.k !== k) last = { k, board: packedBoard(fields, caseSeed(fields.base, k)) };
    return last.board;
  };
  return {
    name: fields.name ?? fields.boxes,
    shows: fields.shows,
    seeds: 10,
    cell: { containerShape: "rect", mode: "offline", ...fields.cell, ...fields.edges },
    make: (k) => board(k).graph,
    generator: (k) => board(k).generator,
    obstacles: (k) => board(k).obstacles,
  };
}

/** The name of the stress family: boxes that touch, so no route has a channel. */
export const PACKED_STRESS = "edge-cases.gap-0";

const FAMILIES: readonly ScreenFamily[] = [
  packedFamily({ boxes: "rect-scattered", shows: "Boxes packed around scattered obstacles.", base: 59, gap: PACKED_TIGHT_GAP, edges: { edgeDensity: "medium", edgeShape: "clustered", groups: "none", ports: "free" }, cell: { containerSize: "fixed", obstacles: "scattered", count: "100" } }),
  packedFamily({ boxes: "rect-grid", shows: "Boxes of uniform sizes in dense rows.", base: 61, dims: { containerSize: "freeHeight" }, edges: { edgeDensity: "medium", edgeShape: "random", groups: "none", ports: "free" }, cell: { containerSize: "freeHeight", obstacles: "none", sizes: "uniform", count: "100" } }),
  packedFamily({ boxes: "gallery", shows: "The pictures of a gallery, with long links.", base: 67, edges: { edgeDensity: "sparse", edgeShape: "longRange", groups: "none", ports: "free" }, cell: { containerSize: "freeHeight", obstacles: "none", count: "100" } }),
  packedFamily({ boxes: "dashboard", shows: "The few panels of a dashboard, with fixed plugs.", base: 71, edges: { edgeDensity: "medium", edgeShape: "bundled", groups: "none", ports: "fixed" }, cell: { containerSize: "freeHeight", obstacles: "none", count: "10" } }),
  packedFamily({ boxes: "cards", shows: "Tall cards in a feed, with a tree of links and flat groups.", base: 73, edges: { edgeDensity: "medium", edgeShape: "tree", groups: "flat", ports: "free" }, cell: { containerSize: "freeHeight", obstacles: "none", count: "100" } }),
  packedFamily({ boxes: "word-cloud", shows: "Wide and low words in a chain of hubs.", base: 79, edges: { edgeDensity: "medium", edgeShape: "hubChain", groups: "none", ports: "free" }, cell: { containerSize: "freeHeight", obstacles: "none", count: "100" } }),
  packedFamily({ boxes: "edge-cases", shows: "Boxes next to obstacles that touch, with a side for each plug.", base: 83, dims: { case: "touchObstacles" }, edges: { edgeDensity: "dense", edgeShape: "random", groups: "none", ports: "sides" }, cell: { containerSize: "fixed", obstacles: "touching", count: "10" } }),
  packedFamily({ boxes: "edge-cases", name: PACKED_STRESS, shows: "The stress cell: an exact tiling with a gap of 0. The hard rule `through` can break here.", base: 89, dims: { case: "exactTiling" }, gap: 0, edges: { edgeDensity: "medium", edgeShape: "random", groups: "none", ports: "free" }, cell: { containerSize: "fixed", obstacles: "none", count: "10" } }),
];

/**
 * The screen set `packed-v1` (CORPUS): the 7 box generators that packing uses, and a stress family with a gap of 0. Each family has the members 0 to 9, so the set has 80 boards.
 * The other sets put their boxes with a rule of highways. Here a packer puts them, so the board is the board that a viewer routes after a pack.
 *
 * A new version of packing can give other places. Thus the set is its files in `corpus/packed-v1`, as `screen-v4` is.
 * The boxes and the edges come from `exact` steps apart from `rect-grid`. The tests compare them with the files.
 */
export const PACKED_V1: ScreenSet = {
  id: "packed-v1",
  families: FAMILIES,
  claims: { declared: { minCount: 10, thin: [], counts: Object.fromEntries(FAMILIES.map((f) => [f.name, f.seeds])), familyBy: SCREEN_FAMILY_BY, familyMin: 10 } },
  heldOut: PACKED_V1_HELD_OUT,
};

/** The screen sets whose generators need a devDependency, by id. `screenSet` of `corpus-files.ts` finds them. */
export const PACKED_SETS: Readonly<Record<string, ScreenSet>> = { [PACKED_V1.id]: PACKED_V1 };
