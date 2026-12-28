import { ZOOM_MARK_KINDS, type ZoomMark, type ZoomMarkKind } from "@mark1russell7/highways";
import * as z from "zod";
import type { SubwayPlane } from "./plane.ts";

/** The name and the version of the format of a mark file. */
export const MARK_FORMAT = "zoom-mark/1";

const place = { lon: z.number(), lat: z.number() };
/** The schema of a mark file. A place is on the Earth, so a mark stays correct when the plane of the map changes. */
export const markSchema = z.object({
  format: z.literal(MARK_FORMAT),
  /** The id of the mark. The file has the same name. */
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** A `sample` is a made-up example of the author of the page. A `person` marked a fault on the page. */
  made: z.enum(["sample", "person"]),
  date: z.string(),
  /** What looked wrong, in one sentence. */
  note: z.string(),
  kind: z.enum(ZOOM_MARK_KINDS as [ZoomMarkKind, ...ZoomMarkKind[]]),
  view: z.object({ ...place, scale: z.number().positive(), width: z.number().positive(), height: z.number().positive() }),
  at: z.object(place),
  node: z.string().optional(),
});
/** A mark as a file. */
export type MarkFile = z.infer<typeof markSchema>;

/** This function gives the mark of a file in the plane of the map. */
export function markOnPlane(file: MarkFile, plane: SubwayPlane): ZoomMark {
  const { lon, lat, ...size } = file.view;
  return { kind: file.kind, view: { ...size, ...plane.toPlane([lon, lat]) }, at: plane.toPlane([file.at.lon, file.at.lat]), ...(file.node === undefined ? {} : { node: file.node }) };
}

const degrees = (value: number): number => Math.round(value * 1e6) / 1e6;

/** This function gives the file of a mark. Six decimals of a degree are approximately 10 centimetres. */
export function markToFile(mark: ZoomMark, plane: SubwayPlane, about: Pick<MarkFile, "id" | "made" | "date" | "note">): MarkFile {
  const { x, y, ...size } = mark.view;
  const [[lon, lat], [atLon, atLat]] = [plane.toEarth({ x, y }), plane.toEarth(mark.at)];
  return { format: MARK_FORMAT, ...about, kind: mark.kind, view: { lon: degrees(lon), lat: degrees(lat), ...size }, at: { lon: degrees(atLon), lat: degrees(atLat) }, ...(mark.node === undefined ? {} : { node: mark.node }) };
}

/** This function splits stored records into the marks that this version reads and the other records. */
export function splitMarks(records: readonly unknown[]): { readonly marks: MarkFile[]; readonly others: unknown[] } {
  const marks: MarkFile[] = [];
  const others: unknown[] = [];
  for (const record of records) {
    const mark = markSchema.safeParse(record);
    if (mark.success) marks.push(mark.data);
    else others.push(record);
  }
  return { marks, others };
}
