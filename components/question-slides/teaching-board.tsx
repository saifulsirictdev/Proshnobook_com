"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  MousePointer2,
  Pencil,
  Highlighter,
  Eraser,
  Minus,
  MoveUpRight,
  Circle,
  Square,
  Type,
  Undo2,
  Redo2,
  Trash2,
  Maximize,
  Minimize,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  boardDeckSchema,
  boardDraftSchema,
  boardHit,
  boardPoint,
  commitBoard,
  emptyBoardHistory,
  redoBoard,
  undoBoard,
  type BoardDeck,
  type BoardHistory,
  type BoardMark,
  type BoardPoint,
  type BoardTool,
} from "@/lib/teaching-board";

export function useTeachingBoard(signature: string) {
  const [histories, setHistories] = useState<Record<string, BoardHistory>>({}),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [tool, setTool] = useState<BoardTool>("select"),
    [color, setColor] = useState("#ffe066"),
    [width, setWidth] = useState(4),
    [includeInk, setIncludeInk] = useState(true);
  const storage = `qb:board:${signature}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storage);
      if (raw) {
        const draft = boardDraftSchema.parse(JSON.parse(raw));
        if (draft.signature === signature)
          setHistories(
            Object.fromEntries(
              Object.entries(draft.slides).map(([k, present]) => [
                k,
                { ...emptyBoardHistory(), present },
              ]),
            ),
          );
      }
    } catch {
      setError(
        "সেভ করা বোর্ডের লেখা পড়া যায়নি। পুরোনো খসড়া নিজে থেকে মুছে ফেলা হয়নি।",
      );
    }
    setReady(true);
  }, [signature, storage]);
  const slides: BoardDeck = Object.fromEntries(
    Object.entries(histories).map(([k, h]) => [k, h.present]),
  );
  const blocked = useRef(false);
  // Avoid overwriting an unreadable draft; permit saving again only after an explicit edit.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storage);
      if (raw && !boardDraftSchema.safeParse(JSON.parse(raw)).success)
        blocked.current = true;
    } catch {
      blocked.current = true;
    }
  }, [storage]);
  useEffect(() => {
    if (!ready || blocked.current) return;
    try {
      localStorage.setItem(
        storage,
        JSON.stringify(
          boardDraftSchema.parse({ version: 1, signature, slides }),
        ),
      );
    } catch {
      setError(
        "বোর্ডের লেখা ব্রাউজারে সেভ হয়নি। ট্যাব বন্ধের আগে আঁকাসহ PPTX ডাউনলোড করুন।",
      );
    }
  }, [histories, ready, signature, storage]);
  function edit(id: string, marks: BoardMark[]) {
    const valid = boardDeckSchema.safeParse({ ...slides, [id]: marks });
    if (!valid.success) {
      setError("বোর্ডের লেখা/পয়েন্টের সীমা হয়েছে। কিছু আঁকা মুছে তারপর লিখুন।");
      return;
    }
    blocked.current = false;
    setError("");
    setHistories((all) => ({
      ...all,
      [id]: commitBoard(all[id] ?? emptyBoardHistory(), marks),
    }));
  }
  return {
    slides,
    tool,
    setTool,
    color,
    setColor,
    width,
    setWidth,
    includeInk,
    setIncludeInk,
    error,
    edit,
    history: (id: string) => histories[id] ?? emptyBoardHistory(),
    undo: (id: string) => {
      blocked.current = false;
      setHistories((all) => ({
        ...all,
        [id]: undoBoard(all[id] ?? emptyBoardHistory()),
      }));
    },
    redo: (id: string) => {
      blocked.current = false;
      setHistories((all) => ({
        ...all,
        [id]: redoBoard(all[id] ?? emptyBoardHistory()),
      }));
    },
  };
}
export type TeachingBoardState = ReturnType<typeof useTeachingBoard>;

export function BoardInk({
  marks,
  width,
  height,
  interactive = false,
}: {
  marks: BoardMark[];
  width: number;
  height: number;
  interactive?: boolean;
}) {
  return (
    <svg
      className="qe-board-ink"
      data-board-ink
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      style={{ pointerEvents: "none" }}
    >
      {marks.map((mark) => {
        const a = mark.points[0],
          b = mark.points[mark.points.length - 1],
          base = {
            stroke: mark.color,
            strokeWidth:
              mark.tool === "highlight" ? mark.width * 3 : mark.width,
            fill: "none",
            strokeLinecap: "round" as const,
            strokeLinejoin: "round" as const,
            opacity: mark.tool === "highlight" ? 0.35 : 1,
          };
        let content;
        if (mark.tool === "text")
          content = (
            <text
              x={a[0]}
              y={a[1]}
              fill={mark.color}
              fontSize={Math.max(18, mark.width * 6)}
              fontFamily="inherit"
            >
              {(mark.text || "").split("\n").map((line, i) => (
                <tspan key={i} x={a[0]} dy={i ? "1.25em" : 0}>
                  {line}
                </tspan>
              ))}
            </text>
          );
        else if (mark.tool === "rect")
          content = (
            <rect
              {...base}
              x={Math.min(a[0], b[0])}
              y={Math.min(a[1], b[1])}
              width={Math.abs(b[0] - a[0])}
              height={Math.abs(b[1] - a[1])}
            />
          );
        else if (mark.tool === "ellipse")
          content = (
            <ellipse
              {...base}
              cx={(a[0] + b[0]) / 2}
              cy={(a[1] + b[1]) / 2}
              rx={Math.abs(b[0] - a[0]) / 2}
              ry={Math.abs(b[1] - a[1]) / 2}
            />
          );
        else if (mark.tool === "line" || mark.tool === "arrow") {
          const angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
            len = Math.max(16, mark.width * 4);
          content = (
            <>
              <line {...base} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
              {mark.tool === "arrow" && (
                <path
                  {...base}
                  d={`M ${b[0] - len * Math.cos(angle - 0.45)} ${b[1] - len * Math.sin(angle - 0.45)} L ${b[0]} ${b[1]} L ${b[0] - len * Math.cos(angle + 0.45)} ${b[1] - len * Math.sin(angle + 0.45)}`}
                />
              )}
            </>
          );
        } else
          content = (
            <polyline
              {...base}
              points={(mark.points.length === 1
                ? [a, [a[0] + 0.1, a[1] + 0.1]]
                : mark.points
              )
                .map((p) => p.join(","))
                .join(" ")}
            />
          );
        return (
          <g key={mark.id} data-board-mark={mark.tool}>
            {content}
          </g>
        );
      })}
    </svg>
  );
}

export function BoardSurface({
  marks,
  tool,
  color,
  width,
  slideWidth,
  slideHeight,
  onChange,
  onText,
}: {
  marks: BoardMark[];
  tool: BoardTool;
  color: string;
  width: number;
  slideWidth: number;
  slideHeight: number;
  onChange: (marks: BoardMark[]) => void;
  onText: (p: BoardPoint) => void;
}) {
  const [pending, setPending] = useState<BoardMark | null>(null),
    [erasing, setErasing] = useState<BoardMark[] | null>(null);
  const active = useRef<{
    pointer: number;
    mark: BoardMark;
    remaining: BoardMark[];
  } | null>(null);
  const coords = (e: PointerEvent<SVGSVGElement>) =>
    boardPoint(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
      slideWidth,
      slideHeight,
    );
  function finish(e: PointerEvent<SVGSVGElement>, cancel = false) {
    const a = active.current;
    if (!a || a.pointer !== e.pointerId) return;
    active.current = null;
    setPending(null);
    setErasing(null);
    if (!cancel) {
      if (tool === "eraser") onChange(a.remaining);
      else onChange([...marks, a.mark]);
    }
  }
  return (
    <>
      <BoardInk
        marks={erasing ?? marks}
        width={slideWidth}
        height={slideHeight}
      />
      {pending && (
        <BoardInk marks={[pending]} width={slideWidth} height={slideHeight} />
      )}
      {tool !== "select" && (
        <svg
          className={`qe-board-surface qe-board-tool-${tool}`}
          viewBox={`0 0 ${slideWidth} ${slideHeight}`}
          width={slideWidth}
          height={slideHeight}
          aria-label="ইন্টার‌্যাক্টিভ লেখার বোর্ড"
          role="application"
          onPointerDown={(e) => {
            if (e.button !== 0 || active.current) return;
            e.preventDefault();
            e.stopPropagation();
            const p = coords(e);
            if (tool === "text") {
              onText(p);
              return;
            }
            const mark: BoardMark = {
              id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              tool: tool === "eraser" ? "pen" : tool,
              color,
              width,
              points: [p],
            };
            active.current = { pointer: e.pointerId, mark, remaining: marks };
            e.currentTarget.setPointerCapture(e.pointerId);
            if (tool === "eraser") {
              active.current.remaining = marks.filter((m) => !boardHit(m, p));
              setErasing(active.current.remaining);
            } else setPending(mark);
          }}
          onPointerMove={(e) => {
            const a = active.current;
            if (!a || a.pointer !== e.pointerId) return;
            e.preventDefault();
            const p = coords(e);
            if (tool === "eraser") {
              a.remaining = a.remaining.filter((m) => !boardHit(m, p));
              setErasing(a.remaining);
              return;
            }
            if (["pen", "highlight"].includes(tool)) {
              if (a.mark.points.length >= 1000) return;
              const prev = a.mark.points[a.mark.points.length - 1];
              if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1) return;
              a.mark = { ...a.mark, points: [...a.mark.points, p] };
            } else a.mark = { ...a.mark, points: [a.mark.points[0], p] };
            setPending(a.mark);
          }}
          onPointerUp={(e) => finish(e)}
          onPointerCancel={(e) => finish(e, true)}
          onLostPointerCapture={(e) => {
            if (active.current?.pointer === e.pointerId) finish(e, true);
          }}
        />
      )}
    </>
  );
}
const tools = [
  ["select", "স্লাইড সম্পাদনা", MousePointer2],
  ["pen", "কলম", Pencil],
  ["highlight", "হাইলাইটার", Highlighter],
  ["eraser", "ইরেজার", Eraser],
  ["line", "সরলরেখা", Minus],
  ["arrow", "তীর", MoveUpRight],
  ["ellipse", "বৃত্ত", Circle],
  ["rect", "আয়তক্ষেত্র", Square],
  ["text", "টেক্সট বক্স", Type],
] as const;
export function BoardTools({
  board,
  id,
  busy,
  classMode,
  onClassMode,
  onClear,
}: {
  board: TeachingBoardState;
  id: string;
  busy: boolean;
  classMode: boolean;
  onClassMode: () => void;
  onClear: () => void;
}) {
  const [collapsed, setCollapsed] = useState(classMode),
    h = board.history(id);
  return (
    <div
      className="qe-board-toolbar"
      role="group"
      aria-label="টিচিং বোর্ডের সরঞ্জাম"
    >
      <div className="qe-board-toolbar-heading">
        <strong>টিচিং বোর্ড</strong>
        <span>
          {board.tool === "select" ? "প্রশ্ন সম্পাদনা মোড" : "লেখা–আঁকা মোড"}
        </span>
        <button
          type="button"
          aria-label={collapsed ? "টুল দেখান" : "টুল গুটান"}
          title={collapsed ? "টুল দেখান" : "টুল গুটান"}
          className="qe-btn qe-board-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          {classMode ? (
            <Pencil size={21} />
          ) : collapsed ? (
            <ChevronUp size={16} />
          ) : (
            <ChevronDown size={16} />
          )}
          <span>{collapsed ? "টুল দেখান" : "টুল গুটান"}</span>
        </button>
        <button
          type="button"
          className="qe-btn"
          disabled={busy}
          onClick={onClassMode}
          aria-label={classMode ? "ক্লাস মোড বন্ধ" : "পূর্ণস্ক্রিন ক্লাস"}
          title={classMode ? "ক্লাস মোড বন্ধ" : "পূর্ণস্ক্রিন ক্লাস"}
        >
          {classMode ? <Minimize size={16} /> : <Maximize size={16} />}{" "}
          <span>{classMode ? "ক্লাস মোড বন্ধ" : "পূর্ণস্ক্রিন ক্লাস"}</span>
        </button>
      </div>
      {!collapsed && (
        <div className="qe-board-tool-row">
          <fieldset disabled={busy} className="qe-board-tool-fields">
            {tools.map(([t, label, Icon]) => (
              <button
                type="button"
                key={t}
                title={label}
                aria-label={label}
                aria-pressed={board.tool === t}
                className={`qe-board-tool ${board.tool === t ? "qe-selected" : ""}`}
                onClick={() => board.setTool(t)}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
            <label className="qe-board-color">
              রং
              <input
                aria-label="কলমের রং"
                type="color"
                value={board.color}
                onChange={(e) => board.setColor(e.target.value)}
              />
            </label>
            <label>
              দাগের পুরুত্ব
              <select
                aria-label="দাগের পুরুত্ব"
                value={board.width}
                onChange={(e) => board.setWidth(Number(e.target.value))}
              >
                {[2, 4, 6, 10, 16, 24].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="qe-board-tool"
              aria-label="বোর্ড Undo"
              title="Undo"
              disabled={!h.past.length}
              onClick={() => board.undo(id)}
            >
              <Undo2 size={19} />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="qe-board-tool"
              aria-label="বোর্ড Redo"
              title="Redo"
              disabled={!h.future.length}
              onClick={() => board.redo(id)}
            >
              <Redo2 size={19} />
              <span>Redo</span>
            </button>
            <button
              type="button"
              className="qe-board-tool"
              disabled={!h.present.length}
              aria-label="আঁকা মুছুন"
              title="আঁকা মুছুন"
              onClick={onClear}
            >
              <Trash2 size={19} />
              <span>আঁকা মুছুন</span>
            </button>
          </fieldset>
        </div>
      )}
      {!collapsed && (
        <p className="qe-muted">
          কলম বেছে আঙুল, মাউস বা স্টাইলাস দিয়ে লিখুন। ইরেজার শুধু আঁকা বস্তু
          মোছে; মূল প্রশ্ন অক্ষত থাকে। প্রতি স্লাইডের লেখা আলাদা সেভ হয়।
        </p>
      )}
    </div>
  );
}
