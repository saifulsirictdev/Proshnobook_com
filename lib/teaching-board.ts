import { z } from "zod";

export const boardTools = [
  "select",
  "pen",
  "highlight",
  "eraser",
  "line",
  "arrow",
  "ellipse",
  "rect",
  "text",
] as const;
export type BoardTool = (typeof boardTools)[number];
const point = z.tuple([
  z.number().finite().min(0).max(1280),
  z.number().finite().min(0).max(960),
]);
export type BoardPoint = z.infer<typeof point>;
export const boardMarkSchema = z.object({
  id: z.string().min(1).max(100),
  tool: z.enum([
    "pen",
    "highlight",
    "line",
    "arrow",
    "ellipse",
    "rect",
    "text",
  ]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  width: z.number().min(1).max(24),
  points: z.array(point).min(1).max(1000),
  text: z.string().max(500).optional(),
});
export type BoardMark = z.infer<typeof boardMarkSchema>;
export const boardDeckSchema = z
  .record(z.string().max(200), z.array(boardMarkSchema).max(200))
  .superRefine((deck, ctx) => {
    let points = 0,
      marks = 0;
    for (const list of Object.values(deck)) {
      marks += list.length;
      for (const mark of list) points += mark.points.length;
    }
    if (Object.keys(deck).length > 250 || points > 50000 || marks > 2500)
      ctx.addIssue({
        code: "custom",
        message:
          "বোর্ডের লেখা বেশি হয়েছে। কিছু লেখা মুছে বা কম স্লাইড নিয়ে কাজ করুন।",
      });
  });
export type BoardDeck = z.infer<typeof boardDeckSchema>;
export const boardDraftSchema = z.object({
  version: z.literal(1),
  signature: z.string().max(100),
  slides: boardDeckSchema,
});
export type BoardHistory = {
  past: BoardMark[][];
  present: BoardMark[];
  future: BoardMark[][];
};
export const emptyBoardHistory = (): BoardHistory => ({
  past: [],
  present: [],
  future: [],
});
export function commitBoard(h: BoardHistory, marks: BoardMark[]): BoardHistory {
  z.array(boardMarkSchema).max(200).parse(marks);
  return {
    past: [...h.past, h.present].slice(-30),
    present: marks,
    future: [],
  };
}
export function undoBoard(h: BoardHistory): BoardHistory {
  if (!h.past.length) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1],
    future: [h.present, ...h.future].slice(0, 30),
  };
}
export function redoBoard(h: BoardHistory): BoardHistory {
  if (!h.future.length) return h;
  return {
    past: [...h.past, h.present].slice(-30),
    present: h.future[0],
    future: h.future.slice(1),
  };
}
export function boardPoint(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): BoardPoint {
  return [
    Math.max(
      0,
      Math.min(width, ((x - rect.left) / Math.max(1, rect.width)) * width),
    ),
    Math.max(
      0,
      Math.min(height, ((y - rect.top) / Math.max(1, rect.height)) * height),
    ),
  ];
}
/** Shape/stroke hit testing in slide coordinates. Eraser deletes ink objects only. */
export function boardHit(mark: BoardMark, p: BoardPoint): boolean {
  const a = mark.points[0],
    b = mark.points[mark.points.length - 1],
    pad = Math.max(10, mark.width * 1.5);
  const segment = (a: BoardPoint, b: BoardPoint) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = dx * dx + dy * dy,
      t = l
        ? Math.max(
            0,
            Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l),
          )
        : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= pad;
  };
  if (mark.tool === "text")
    return (
      p[0] >= a[0] - pad &&
      p[0] <= a[0] + Math.min(500, (mark.text?.length || 1) * 18) + pad &&
      p[1] >= a[1] - 40 - pad &&
      p[1] <= a[1] + pad
    );
  if (mark.tool === "rect")
    return (
      segment(a, [b[0], a[1]]) ||
      segment([b[0], a[1]], b) ||
      segment(b, [a[0], b[1]]) ||
      segment([a[0], b[1]], a)
    );
  if (mark.tool === "ellipse") {
    const rx = Math.abs(b[0] - a[0]) / 2,
      ry = Math.abs(b[1] - a[1]) / 2;
    if (rx < 1 || ry < 1) return segment(a, b);
    return (
      Math.abs(
        Math.hypot(
          (p[0] - (a[0] + b[0]) / 2) / rx,
          (p[1] - (a[1] + b[1]) / 2) / ry,
        ) - 1,
      ) *
        Math.min(rx, ry) <=
      pad
    );
  }
  if (mark.tool === "line" || mark.tool === "arrow") return segment(a, b);
  if (mark.points.length === 1) return segment(a, a);
  return mark.points.slice(1).some((q, i) => segment(mark.points[i], q));
}
