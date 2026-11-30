"use client";
import { useRef, type CSSProperties, type ReactNode } from "react";
import RichPaperText from "@/components/paper-builder/rich-paper-text";
import { paperFonts } from "@/lib/paper-fonts";
import {
  defaultSlideBox,
  moveSlideBox,
  slideSize,
  slideThemes,
  type DeckSlide,
  type SlideSettings,
  type SlideEdit,
  type SlideBox,
} from "@/lib/question-slides";
export type BoxKey = "text" | "stimulus" | "options" | "answer" | "image";
export function SlideStage({
  slide,
  settings,
  edit = {},
  onBox,
  onText,
  onSelect,
  selected,
  overlay,
}: {
  slide: DeckSlide;
  settings: SlideSettings;
  edit?: SlideEdit;
  onBox?: (key: BoxKey, box: SlideBox) => void;
  onText?: (key: Exclude<BoxKey, "image">) => void;
  onSelect?: (key: BoxKey) => void;
  selected?: BoxKey;
  overlay?: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null),
    drag = useRef<{
      key: BoxKey;
      x: number;
      y: number;
      box: SlideBox;
      moved: boolean;
      resize?: boolean;
    } | null>(null),
    didDrag = useRef(false);
  const t = slideThemes.find((t) => t.id === settings.theme)!,
    size = slideSize(settings.ratio),
    q = slide.question;
  const answer = slide.kind === "answer",
    media = !!q && (q.images.length > 0 || !!q.stimulus),
    stack =
      media || ["greenboard", "stack", "chalkgrid"].includes(settings.theme);
  function block(key: BoxKey, children: ReactNode, style: CSSProperties = {}) {
    const b = edit.boxes?.[key] ?? defaultSlideBox(key, q, settings);
    return (
      <div
        key={key}
        className={`qe-slide-block qe-block-${key} ${onBox ? "qe-draggable" : ""} ${selected === key ? "qe-block-selected" : ""}`}
        data-slide-block={key}
        tabIndex={onBox ? 0 : undefined}
        role={onBox ? "group" : undefined}
        aria-label={
          onBox
            ? `${{ text: "প্রশ্ন", stimulus: "উদ্দীপক", options: "অপশন", answer: "উত্তর", image: "চিত্র" }[key]} — টেনে সরান, তীর চিহ্নে নড়ান`
            : undefined
        }
        style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, ...style }}
        onPointerDown={
          onBox
            ? (e) => {
                if (e.button !== 0) return;
                onSelect?.(key);
                didDrag.current = false;
                drag.current = {
                  key,
                  x: e.clientX,
                  y: e.clientY,
                  box: b,
                  moved: false,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            : undefined
        }
        onPointerMove={
          onBox
            ? (e) => {
                const d = drag.current,
                  rect = stage.current?.getBoundingClientRect();
                if (!d || d.key !== key || !rect) return;
                const dx = e.clientX - d.x,
                  dy = e.clientY - d.y;
                if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
                if (d.moved) {
                  didDrag.current = true;
                  onBox(
                    key,
                    d.resize
                      ? {
                          ...d.box,
                          w: Math.max(
                            5,
                            Math.min(
                              96,
                              100 - d.box.x,
                              d.box.w + (dx / rect.width) * 100,
                            ),
                          ),
                        }
                      : moveSlideBox(
                          d.box,
                          (dx / rect.width) * 100,
                          (dy / rect.height) * 100,
                        ),
                  );
                }
              }
            : undefined
        }
        onPointerUp={
          onBox
            ? () => {
                drag.current = null;
              }
            : undefined
        }
        onPointerCancel={
          onBox
            ? () => {
                drag.current = null;
              }
            : undefined
        }
        onClick={
          onText
            ? () => {
                if (!didDrag.current && key !== "image") onText(key);
              }
            : undefined
        }
        onKeyDown={
          onBox
            ? (e) => {
                const moves: Record<string, [number, number]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                };
                const d = moves[e.key];
                if (d) {
                  e.preventDefault();
                  onBox(
                    key,
                    moveSlideBox(
                      b,
                      d[0] * (e.shiftKey ? 5 : 1),
                      d[1] * (e.shiftKey ? 5 : 1),
                    ),
                  );
                } else if (e.key === "Enter" && key !== "image") {
                  e.preventDefault();
                  onText?.(key);
                }
              }
            : undefined
        }
      >
        {children}
        {key === "image" && onBox && (
          <button
            className="qe-image-resize"
            aria-label="চিত্রের মাপ টেনে বদলান"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              e.stopPropagation();
              didDrag.current = true;
              drag.current = {
                key,
                x: e.clientX,
                y: e.clientY,
                box: b,
                moved: true,
                resize: true,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                e.stopPropagation();
                onBox(key, {
                  ...b,
                  w: Math.max(
                    5,
                    Math.min(
                      96,
                      100 - b.x,
                      b.w + (e.key === "ArrowRight" ? 1 : -1),
                    ),
                  ),
                });
              }
            }}
          />
        )}
      </div>
    );
  }
  const textSize = settings.fontSize,
    stemSize = settings.separateSizes
      ? settings.stemSize
      : Math.max(16, textSize - 5),
    optSize = settings.separateSizes ? settings.optionSize : textSize,
    ansSize = settings.separateSizes ? settings.answerSize : textSize;
  const showAnswers = answer || settings.layout === "highlight";
  return (
    <div
      ref={stage}
      className={`qe-slide qe-theme-${t.id} ${t.grid ? "qe-slide-grid" : ""}`}
      data-slide-canvas
      data-slide-kind={slide.kind}
      style={
        {
          width: size.width,
          height: size.height,
          backgroundColor: t.bg,
          color: t.fg,
          fontFamily: paperFonts[settings.font],
          "--qe-accent": t.accent,
          "--qe-panel": t.panel,
        } as CSSProperties
      }
    >
      <div className="qe-slide-top">
        <span>{settings.header}</span>
        <span>
          সেট {settings.set}
          {answer ? " · উত্তর" : ""}
        </span>
      </div>
      {(edit.logo ?? settings.logo) && (
        <img
          className="qe-slide-logo"
          src={edit.logo ?? settings.logo}
          alt="নিজের লোগো"
        />
      )}
      {q && settings.firstTitle && q.number === 1 && !answer && (
        <div className="qe-slide-first-title">{settings.title}</div>
      )}
      {q && (
        <>
          {block(
            "text",
            <>
              <RichPaperText
                text={`${q.number.toLocaleString("bn-BD")}. ${edit.text ?? q.text}`}
              />
              {settings.source && q.source && (
                <small
                  className="qe-slide-source"
                  style={{
                    fontSize: settings.separateSizes
                      ? settings.sourceSize
                      : Math.max(12, textSize * 0.6),
                  }}
                >
                  [{q.source}]
                </small>
              )}
            </>,
            { fontSize: textSize },
          )}
          {!answer &&
            (q.stimulus || edit.stimulus) &&
            block(
              "stimulus",
              <RichPaperText text={edit.stimulus ?? q.stimulus} />,
              { fontSize: stemSize },
            )}
          {!answer &&
            q.images.length > 0 &&
            block(
              "image",
              <div className="qe-slide-images">
                {q.images.map((im, i) => (
                  <img
                    src={im.src}
                    key={i}
                    alt={im.alt}
                    draggable={false}
                    style={{
                      maxHeight: Math.min(
                        (size.height * 0.42) / q.images.length,
                        300,
                      ),
                    }}
                  />
                ))}
              </div>,
            )}
          {!answer &&
            settings.options &&
            (q.options.length > 0 || q.parts.length > 0) &&
            block(
              "options",
              <div
                className={`qe-slide-options ${stack ? "qe-slide-options-stack" : ""}`}
              >
                {(q.options.length
                  ? q.options
                  : q.parts.map((p) => ({ ...p, correct: false }))
                ).map((o, i) => (
                  <div
                    key={o.key}
                    className={`qe-slide-option ${showAnswers && o.correct ? "qe-slide-correct" : ""}`}
                  >
                    {(settings.optionLabels || !q.options.length) && (
                      <b>{["ক", "খ", "গ", "ঘ"][i] ?? String(i + 1)}</b>
                    )}
                    <span>
                      <RichPaperText text={edit.options?.[o.key] ?? o.text} />
                    </span>
                  </div>
                ))}
              </div>,
              { fontSize: optSize },
            )}
          {answer &&
            block(
              "answer",
              <>
                <strong className="qe-answer-label">উত্তর</strong>
                <div>
                  <RichPaperText
                    text={
                      (edit.answer ?? q.answer) ||
                      "এই প্রশ্নের উত্তর সংরক্ষিত নেই।"
                    }
                  />
                </div>
                {settings.explanation &&
                  (edit.explanation ?? q.explanation) !==
                    (edit.answer ?? q.answer) &&
                  (q.explanation || edit.explanation) && (
                    <div className="qe-slide-explanation">
                      <strong>ব্যাখ্যা: </strong>
                      <RichPaperText text={edit.explanation ?? q.explanation} />
                    </div>
                  )}
              </>,
              { fontSize: ansSize },
            )}
          {!answer &&
            settings.layout === "highlight" &&
            settings.explanation &&
            (q.explanation || edit.explanation) &&
            block(
              "answer",
              <RichPaperText text={edit.explanation ?? q.explanation} />,
              { fontSize: stemSize },
            )}
          {!answer && settings.layout === "workspace" && (
            <div className="qe-writing-space" aria-label="লেখার ফাঁকা জায়গা" />
          )}
        </>
      )}
      <div className="qe-slide-footer">{settings.footer}</div>
      {overlay}
    </div>
  );
}
export function slideOverflow(canvas: HTMLElement): string | null {
  const rect = canvas.getBoundingClientRect();
  for (const el of Array.from(
    canvas.querySelectorAll<HTMLElement>("[data-slide-block]"),
  )) {
    const r = el.getBoundingClientRect();
    if (
      r.right > rect.right + 2 ||
      r.bottom > rect.bottom - 12 ||
      r.left < rect.left - 1 ||
      el.scrollWidth > el.clientWidth + 2
    )
      return el.dataset.slideBlock ?? "লেখা";
  }
  return null;
}
