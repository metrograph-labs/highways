// The parts of an example board: its cards, its edges and the builder that adds them in order.
import type { Edge, Graph, Node, Port } from "@mark1russell7/highways";
import type { CardText } from "./view.ts";

/** The text on a card of a board. A strong card is a hub of the board. */
export type Card = CardText;

/** An example board: cards with made-up data, and the references between them. */
export interface Board {
  readonly id: string;
  /** The name on the button of the board. */
  readonly name: string;
  /** The name of the cards in a group label, for example "cards" or "services". */
  readonly noun: string;
  /** The name of the edges in the facts of the board. */
  readonly edgeNoun: string;
  readonly graph: Graph;
  readonly cards: ReadonlyMap<string, Card>;
  /** The card that the map shows first on a small screen. */
  readonly focus: string;
}

/** The free space between two cards, in units of the plane. The routes go in this space. */
export const GAP = 48;

/** A board while it grows: the functions add cards and edges in order. */
export class Builder {
  readonly nodes: Node[] = [];
  readonly edges: Edge[] = [];
  readonly cards = new Map<string, Card>();
  readonly #pairs = new Set<string>();
  readonly #kinds = new Map<string, string>();

  /**
   * This method adds a card. The string `group` goes in `data.group`, so the grouping rule `keys` puts the cards with one group together.
   * Each edge into the card gets the string `kind` in `data.collection`, so the routers `trunks` and `shared` bundle the edges of one kind.
   */
  card(id: string, x: number, y: number, w: number, h: number, card: Card, group: string, kind: string = group): string {
    this.nodes.push({ id, box: { x, y, w, h }, data: { group } });
    this.#kinds.set(id, kind);
    this.cards.set(id, card);
    return id;
  }

  /** This method adds a row inside the card `parent`. The card is the frame of the row. */
  row(id: string, parent: string, x: number, y: number, w: number, h: number, card: Card): string {
    this.nodes.push({ id, parent, box: { x, y, w, h } });
    this.cards.set(id, card);
    return id;
  }

  /** This method gives the card `id` the plugs `ports` on its walls. */
  plugs(id: string, ports: readonly Port[]): void {
    const i = this.nodes.findIndex((n) => n.id === id);
    this.nodes[i] = { ...this.nodes[i]!, ports };
  }

  /** This method adds an edge with a plug at one end or at both ends. */
  wire(source: string, sourcePort: string | undefined, target: string, targetPort: string | undefined): void {
    const end = (node: string, port: string | undefined): Edge["source"] => (port === undefined ? { node } : { node, port });
    this.edges.push({ id: `e${this.edges.length}`, source: end(source, sourcePort), target: end(target, targetPort) });
  }

  /** This method adds an edge. It gives false and adds nothing for a loop or for a second edge between the same two cards. */
  link(source: string, target: string): boolean {
    const key = source < target ? `${source}|${target}` : `${target}|${source}`;
    if (source === target || this.#pairs.has(key)) return false;
    this.#pairs.add(key);
    const collection = this.#kinds.get(target);
    this.edges.push({ id: `e${this.edges.length}`, source: { node: source }, target: { node: target }, ...(collection === undefined ? {} : { data: { collection } }) });
    return true;
  }

  board(id: string, name: string, noun: string, edgeNoun: string, focus: string): Board {
    return { id, name, noun, edgeNoun, focus, graph: { nodes: this.nodes, edges: this.edges }, cards: this.cards };
  }
}

/** This function gives one item of a list. */
export const pick = <T>(rnd: () => number, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
