import type { CatalogRun } from "@/lib/api/reviewer";

/** Plain-language names for every check in the contract and its coverage limits. */
const checks: Record<string, string> = {
  P01: "Decision is clearly marked",
  P02: "Specific reason for the denial",
  P03: "Law or regulation cited",
  P04: "Right to a fair hearing",
  P05: "Right to an agency conference",
  P06: "SNAP office phone number",
  P07: "Budget calculation included",
  P08: "Time limit to ask for a hearing",
  QA01: "Reason matches the case decision",
  QA02: "Notice is consistent with itself",
  L01: "State hearing procedures",
  L02: "Additional federal notice details",
  L03: "Categorical eligibility instructions",
  L04: "Household-caused delay",
  L05: "Continued benefits",
  L06: "Universal effective date",
  L07: "District template fidelity",
};

const findings: Record<string, string> = {
  "P02:omission": "No reason is given for the denial",
  "P02:vague_basis": "The denial reason is too vague",
  "P04:omission": "The fair-hearing right is missing",
  "P04:denied_right": "The notice says there is no right to a hearing",
  "P05:omission": "The agency conference right is missing",
  "P06:omission": "The SNAP office phone number is missing",
  "P08:omission": "No time limit is given to ask for a hearing",
  "P08:incorrect_deadline": "The hearing deadline is wrong",
  "QA01:case_mismatch": "The stated reason does not match the case decision",
  "QA02:contradiction": "The notice contradicts itself",
};

export const roleNames = { notice: "Decision notice", rights: "Rights sheet", budget: "Budget worksheet" } as const;

export const statusNames: Record<string, string> = {
  introduced: "New in revision",
  resolved: "Fixed in revision",
  persistent: "In both versions",
  ambiguous: "Needs matching review",
  unassessed: "Not compared",
  finding: "Problem found",
};

export function checkName(check: string) {
  return checks[check] ?? check;
}

export function findingName(check: string, defect: string | null | undefined) {
  return (defect && findings[`${check}:${defect}`]) ?? checkName(check);
}

export function isPilotCheck(check: string) {
  return check.startsWith("P") || check.startsWith("QA");
}

export function humanize(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

/** Who reached the conclusion shown for a check in this run. */
export function decidedBy(audit: CatalogRun, check: string): "ai" | "rules" {
  return audit.semantic_checks_used.includes(check) ? "ai" : "rules";
}

export function artifactName(audit: CatalogRun, artifact: number) {
  const role = audit.run.packet.artifacts[artifact - 1]?.role;
  return role ? roleNames[role] : `Document ${artifact}`;
}

export function pageName(audit: CatalogRun, [artifact, page]: [number, number]) {
  const pages = audit.run.packet.artifacts[artifact - 1]?.pages.length ?? 1;
  return pages > 1 ? `${artifactName(audit, artifact)}, page ${page}` : artifactName(audit, artifact);
}

export const aiStatus: Record<CatalogRun["semantic"]["status"], string> = {
  mock: "AI review off. Rules engine only.",
  validated: "AI review included. Recorded Gemini judgments, re-verified against this notice.",
  skipped: "AI review skipped. The packet is incomplete, unreadable or out of scope, so AI judgments would not be reliable.",
  unavailable: "No recorded AI review exists for this exact notice. Rules engine only.",
  failed: "The AI request failed. Rules engine results are shown.",
  invalid: "The AI response was rejected. Rules engine results are shown.",
};

/** Status wording when the AI judgments came from the visitor's own device. */
export const onDeviceStatus: Record<string, string> = {
  validated: "Chrome's built-in Gemini Nano compared the stated reason with the case record on this device. NoticeGuard verified its answer before using it. This model was tested only on development notices, not in the evaluation.",
  invalid: "The on-device model's reply was not in the expected format, so it was not used. Rules engine only.",
  unavailable: "The on-device model did not run for this notice. Rules engine only.",
  skipped: "AI review skipped. The packet is incomplete, unreadable or out of scope, so AI judgments would not be reliable.",
};
