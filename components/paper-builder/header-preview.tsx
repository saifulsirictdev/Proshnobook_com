import {
  headerLabels,
  translateDefaultBranding,
  translateDefaultHeaderValue,
  type HeaderKey,
  type PaperHeaderConfig,
} from "@/lib/paper-header";
export default function HeaderPreview({
  header: h,
  setName,
  autoSet = false,
  sectionTitle,
  referenceModel = false,
}: {
  header: PaperHeaderConfig;
  setName?: string;
  autoSet?: boolean;
  sectionTitle?: string;
  referenceModel?: boolean;
}) {
  const f = h.fields;
  const language = h.language ?? "bn";
  const labels = headerLabels[language];
  const text = (key: HeaderKey) =>
    f[key].enabled
      ? translateDefaultHeaderValue(key, f[key].value, language)
      : "";
  const set = text("setCode")
    ? autoSet
      ? `${labels.set}: ${setName}`
      : text("setCode")
    : "";
  const branding = translateDefaultBranding(h.branding, language);
  if (referenceModel) return <div className="custom-paper-header english-reference-header" style={{textAlign:"center",marginBottom:"0.25em",paddingBottom:0,borderBottom:0,lineHeight:1.2}}>
    {text("institute") && <div style={{fontWeight:700,fontSize:"1.15em"}}>{text("institute")}</div>}
    {text("subject") && <div style={{borderBottom:"1px solid #000",fontWeight:700,paddingBottom:"0.15em"}}>{text("subject")}</div>}
    {set && <div style={{display:"table",margin:"0.15em auto",background:"#000",color:"#fff",fontSize:"1.6em",fontWeight:800,padding:"0.08em 0.5em",printColorAdjust:"exact"}}>{set}</div>}
    {text("program") && <div style={{fontWeight:700,fontSize:"1.15em"}}>{text("program")}</div>}
    {text("class") && <div>{text("class")}</div>}
    {text("subjectCode") && <div>{language === "ar" ? labels.subjectCode : "Subject Code"}: {text("subjectCode")}</div>}
    {(text("time") || text("fullMarks")) && <div style={{display:"flex",justifyContent:"space-between",fontSize:"0.85em"}}><span>{text("time") && `${language === "ar" ? labels.time : "Time"}: ${text("time")}`}</span><span>{text("fullMarks") && `${language === "ar" ? labels.fullMarks : "Full Marks"}: ${text("fullMarks")}`}</span></div>}
    {(["questionType","note","extraInfo","addNew","studentName","studentRoll"] as const).map(k=>text(k)?<div key={k}>{text(k)}</div>:null)}
    {h.mode === "dynamic" && h.layout === "branded" && branding && <div>{branding}</div>}
  </div>;
  return (
    <div
      dir={language === "ar" ? "rtl" : undefined}
      className={`custom-paper-header ${h.mode === "dynamic" ? "custom-paper-header-dynamic" : ""} ${h.layout === "branded" && h.mode === "dynamic" ? "custom-paper-header-branded" : ""}`}
    >
      {h.mode === "dynamic" && h.layout === "branded" && branding && (
        <div className="header-branding">{branding}</div>
      )}
      <div className="header-institute">{text("institute")}</div>
      {text("program") && (
        <div className="header-program">{text("program")}</div>
      )}
      {text("class") && <div>{text("class")}</div>}
      {text("subject") && <div>{text("subject")}</div>}
      {(set || text("subjectCode")) && (
        <div className="header-codes">
          {set && <div>{set}</div>}
          {text("subjectCode") && (
            <div>
              {labels.subjectCode}:{" "}
              <span className="header-code-boxes">
                {Array.from(text("subjectCode")).map((char, i) => (
                  <span key={i}>{char}</span>
                ))}
              </span>
            </div>
          )}
        </div>
      )}
      <div className="header-exam-row">
        <span>{text("time") && `${labels.time}– ${text("time")}`}</span>
        <strong>
          {sectionTitle || (f.questionType.enabled ? f.questionType.value : "")}
        </strong>
        <span>{text("fullMarks") && `${labels.fullMarks}– ${text("fullMarks")}`}</span>
      </div>
      {text("note") && (
        <p
          className={
            h.mode === "dynamic" && h.layout === "branded"
              ? "header-note-box"
              : "header-note"
          }
        >
          {text("note")}
        </p>
      )}
      {text("extraInfo") && <p className="header-extra">{text("extraInfo")}</p>}
      {text("addNew") && <p>{text("addNew")}</p>}
      {(text("studentName") || text("studentRoll")) && (
        <div className="header-student-row">
          {text("studentName") && <span>{text("studentName")}</span>}
          {text("studentRoll") && <span>{text("studentRoll")}</span>}
        </div>
      )}
    </div>
  );
}
