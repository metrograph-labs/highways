// The text of the page of each example board: a lead, then the steps to try.
import courses from "../content/examples/courses.md?raw";
import delivery from "../content/examples/delivery.md?raw";
import grid from "../content/examples/grid.md?raw";
import network from "../content/examples/network.md?raw";
import orders from "../content/examples/orders.md?raw";
import pipeline from "../content/examples/pipeline.md?raw";
import services from "../content/examples/services.md?raw";
import teams from "../content/examples/teams.md?raw";
import timeline from "../content/examples/timeline.md?raw";

/** The text of each board, by the id of the board. A test fails when a board has no text. */
export const BOARD_TEXTS: Readonly<Record<string, string>> = { delivery, services, courses, teams, pipeline, network, timeline, grid, orders };
