import type { CatalogRun } from "@/lib/api/reviewer";

/*
 * Everything a reader sees about a check, in plain words. The checks' identifiers (P02, QA01 …)
 * and the engine's vocabulary ("packet", "case record", "rules engine") stay out of the interface.
 */

/** The checks a reader sees, in the order a reader thinks about a denial notice. */
export const CHECK_ORDER = ["P02", "QA01", "P04", "P08", "P05", "P06", "QA02"];

/** Neutral names: used in tables, the checklist and the "not checked" list. */
const checks: Record<string, string> = {
  P01: "Decision is clearly marked",
  P02: "Specific reason for the denial",
  P03: "Law or regulation cited",
  P04: "Right to a fair hearing",
  P05: "Right to an agency conference",
  P06: "SNAP office phone number",
  P07: "Budget calculation included",
  P08: "90-day deadline to ask for a hearing",
  QA01: "Reason matches the case file",
  QA02: "No contradictions",
  L01: "How to ask for a hearing (state procedures)",
  L02: "Other federal notice details",
  L03: "Categorical eligibility instructions",
  L04: "Delays caused by the household",
  L05: "Continued benefits",
  L06: "Effective date",
  L07: "Faithful to the county's official form",
};

/** What a met requirement looks like, stated positively. */
const met: Record<string, string> = {
  P02: "Gives a specific reason",
  QA01: "Reason matches the case file",
  P04: "Offers the right to a fair hearing",
  P05: "Offers an agency conference",
  P06: "Gives the SNAP office phone number",
  P08: "States the 90-day hearing deadline",
  QA02: "No contradictions found",
};

/** Problem titles: what is wrong, in the reader's words. */
const findings: Record<string, string> = {
  "P02:omission": "No reason is given for the denial",
  "P02:vague_basis": "The reason is too vague",
  "P04:omission": "The right to a fair hearing is missing",
  "P04:denied_right": "The notice says there is no right to a hearing",
  "P05:omission": "The agency conference is not offered",
  "P06:omission": "The SNAP office phone number is missing",
  "P08:omission": "No deadline is given to ask for a hearing",
  "P08:incorrect_deadline": "The hearing deadline is wrong",
  "QA01:case_mismatch": "The reason does not match the case file",
  "QA02:contradiction": "The notice contradicts itself",
};

/** How to fix each problem. Each states only what the requirement asks for. */
const fixes: Record<string, string> = {
  "P02:omission": "Add a sentence that tells the household exactly why the application was denied: the household's actual problem, such as which document was missing and when it was due, or which limit was exceeded.",
  "P02:vague_basis": "Replace the general statement with the household's actual problem, such as which document was missing and when it was due, or which limit was exceeded. “You are not eligible” is not a reason.",
  "P04:omission": "Add a sentence telling the household they have the right to ask for a fair hearing.",
  "P04:denied_right": "Remove the statement that a hearing cannot be requested. A household whose application is denied has the right to ask for a fair hearing.",
  "P05:omission": "Add a sentence offering an agency conference: an informal meeting with the local agency to review the decision. It is separate from the fair hearing.",
  "P06:omission": "Add the phone number of the SNAP office the household can call. A hearing line, fax or legal-aid number does not count.",
  "P08:omission": "Add the deadline: the household has 90 days from the date of the notice to ask for a fair hearing.",
  "P08:incorrect_deadline": "Change the deadline to 90 days from the date of the notice.",
  "QA01:case_mismatch": "Make the notice give the same reason as the case file, so the household learns the real reason for the denial.",
  "QA02:contradiction": "Make the two statements agree, so the household is not left guessing which one is true.",
};

/** For checks NoticeGuard could not settle: the question for the reader, and what to look for. */
const questions: Record<string, [string, string]> = {
  P02: ["Is the reason specific?", "The notice must say exactly why the application was denied: the household's actual problem, such as a missing document and when it was due, or which limit was exceeded. “You are not eligible” is not enough."],
  QA01: ["Does the reason match the case file?", "The reason in the notice should be the same as the reason on file."],
  QA02: ["Does the notice contradict itself?", "Look for two different dates, amounts or deadlines for the same thing, or a decision stated two ways, such as both approved and denied."],
  P04: ["Is the right to a fair hearing offered?", "The notice or an enclosure must tell the household they can ask for a fair hearing."],
  P05: ["Is an agency conference offered?", "The notice or an enclosure must offer an agency conference, an informal review with the local agency."],
  P06: ["Is the SNAP office phone number given?", "The household needs a number for the SNAP office itself. A hearing line, fax or legal-aid number does not count."],
  P08: ["Is the 90-day hearing deadline stated?", "The household has 90 days from the date of the notice to ask for a fair hearing, and the notice must say so."],
};

export const roleNames = { notice: "Notice", rights: "Enclosure", budget: "Budget worksheet" } as const;

export function checkName(check: string) {
  return checks[check] ?? check;
}

export function metName(check: string) {
  return met[check] ?? checkName(check);
}

export function findingName(check: string, defect: string | null | undefined) {
  return (defect && findings[`${check}:${defect}`]) ?? checkName(check);
}

export function fixFor(check: string, defect: string | null | undefined) {
  return defect ? fixes[`${check}:${defect}`] : undefined;
}

export function question(check: string): [string, string] {
  return questions[check] ?? [checkName(check), ""];
}

export function isPilotCheck(check: string) {
  return check.startsWith("P") || check.startsWith("QA");
}

/** Server explanations use the engine's vocabulary; say the same thing in the reader's words. */
export function plain(text: string) {
  return text
    .replace(/\bpacket\b/g, "mailing")
    .replace(/\bPacket\b/g, "Mailing")
    .replace(/\bthe case record\b/g, "the case file")
    .replace(/\bcase record\b/g, "case file")
    .replace(/\bThe AI reviewer\b/g, "The AI")
    .replace(/ needs? the AI reviewer or a person\./g, " needs your review.")
    .replace(/; the AI reviewer or a person must confirm\./g, "; please check.");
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
