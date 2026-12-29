/**
 * The entry `/simple`: the small routers that give one way for each edge from the two boxes and the boxes near them.
 * They give no marks (`through`, `near`), so this entry loads no index of the boxes and no strategy registry.
 */
export { aroundRoutes, type AroundCosts } from "./routers/around/routes.ts";
export { elbowRoutes } from "./routers/elbow/routes.ts";
export { straightRoutes } from "./routers/straight.ts";
export type { Edge, End, Graph, Node, Port, Result, Route, Side } from "./model.ts";
