// The router of the routing game (WILD-024), the one of the four ideas that stays. The code of the other three went away after their screen.
// The section "Four ideas from the top of the queue" of `docs/research/CATALOG.md` has the predictions and the results.
// Start: `pnpm screen --step router --set screen-v2 --module scripts/screens/build-w8.ts --baselines shared,corners --out r.jsonl`.
// The base of its rule is `corners`: `node scripts/screen-verdict.ts r.jsonl --default corners` gives the verdicts.
export { bestResponseStrategy } from "../../src/routers/best-response/index.ts";
