import RichPaperText from "./rich-paper-text";
import { answerParts, answerLines, equalitySteps } from "@/lib/paper-answers";
import { lineDirection, needsPerLineDirection } from "@/lib/arabic-rtl";
export default function PaperAnswer({
  explanation,
  answers,
  cq = false,
}: {
  explanation?: string;
  answers?: Record<string, string>;
  cq?: boolean;
}) {
  const parts = answerParts(explanation, answers, cq);
  // Mixed Bengali+Arabic answers (Arabic 2nd paper) get per-line
  // direction; pure-Arabic answers (Arabic 1st paper) render unchanged.
  const perLine = needsPerLineDirection(
    parts.map((part) => part.text).join("\n"),
  );
  return (
    <div className="paper-answer-steps">
      {parts.map((part, i) => (
        <div className="paper-answer-part" key={i}>
          {part.label && <b className="paper-answer-label">({part.label})</b>}
          <div className="paper-answer-content">
            {answerLines(part.text).map((line, j) => {
              const steps = equalitySteps(line);
              return steps ? (
                <div className="paper-equation-steps" key={j}>
                  {steps.right.map((right, k) => (
                    <div className="paper-equation-row" key={k}>
                      <div className="paper-equation-left">
                        {k === 0 && <RichPaperText text={steps.left} />}
                      </div>
                      <span className="paper-equation-equals">=</span>
                      <div className="paper-equation-right">
                        <RichPaperText text={right} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : perLine ? (
                <div
                  key={j}
                  dir={lineDirection(line)}
                  style={{
                    textAlign:
                      lineDirection(line) === "rtl" ? "right" : "left",
                    unicodeBidi: "isolate",
                  }}
                >
                  <RichPaperText text={line} />
                </div>
              ) : (
                <div key={j}>
                  <RichPaperText text={line} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
