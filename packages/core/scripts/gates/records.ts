// The record of a gate run of highways (`gate-run/1` of `@mark1russell7/rigor-bench`).
// A check line stays in the log of one job. A record keeps the value and the limit of each case, also for a run that passes.
// `GATE_RECORD_DIR` names the folder of the records. With no such folder, `keepRecord` writes nothing.
// The claim of each case is: the value is at most the limit. A case with no measure has no value.
// The module of the rules of each gate gives its cases. This module imports none of them, so a change of one gate does not start the other gates (gate-plan.ts).
import { gateRecord, gateRunPlace, writeGateRecord, type GateRecordCase } from "@mark1russell7/rigor-bench";

/** This function writes the record of one run of a gate that decides its check. A second record of the same gate in one folder replaces the first. */
export function keepRecord(gate: string, title: string, cases: readonly GateRecordCase[]): void {
  writeGateRecord(gateRecord({ gate, title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases }));
}
