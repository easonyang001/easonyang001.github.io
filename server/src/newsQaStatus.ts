export type QaStatus = "pass" | "needs_review" | "none";

// publish_gate.py (CRITIC_LANGUAGES) holds a draft that lacks one of these reports.
const REQUIRED_LANGUAGES = ["zh-TW", "en"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** One result for a draft's per-language critic reports, no more lenient than publish_gate.py's critic check. */
export function summarizeQaReport(report: unknown): QaStatus {
  if (!isRecord(report) || Object.keys(report).length === 0) return "none";

  const passed = (language: string) => {
    const entry = report[language];
    return (
      isRecord(entry) &&
      entry.status === "pass" &&
      Array.isArray(entry.unsupported_claims) &&
      entry.unsupported_claims.length === 0
    );
  };
  return [...REQUIRED_LANGUAGES, ...Object.keys(report)].every(passed) ? "pass" : "needs_review";
}
