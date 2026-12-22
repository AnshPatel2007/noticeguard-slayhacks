// What kind of letter is this? Each type has weighted phrase signals in English and Spanish.
// This is data: improving recognition means editing patterns here, with a test for each change.

import { unicodeRegExp } from "../text/regex.ts";

export type NoticeType =
  | "interview" | "documents" | "renewal" | "denied" | "adverse" | "work"
  | "approval" | "overpayment" | "periodic" | "scam" | "other";

export type Flag = "missed" | "procedural" | "noncompliance" | "closing" | "ipv" | "combined" | "scheduled" | "mixed" | "managedCare" | "planResolution" | "planFavorable";

export interface Signal {
  id: string;
  re: RegExp;
  w: number;
  flag?: Flag;
}

export interface NoticeTypeDef {
  type: NoticeType;
  signals: Signal[];
  /** Minimum score to count at all. */
  min: number;
}

const s =(id: string, pattern: string, w: number, flag?: Flag): Signal => ({ id, re: unicodeRegExp(pattern), w, flag });

export const TYPES: NoticeTypeDef[] = [
  {
    type: "interview", min: 4, signals: [
      s("interview", String.raw`\binterview\b`, 2),
      s("interview-scheduled", String.raw`\binterview\b[^.]{0,60}\b(scheduled|is on|will be on|appointment|is set|at \d)|\b(scheduled|appointment)\b[^.]{0,40}\binterview\b`, 4, "scheduled"),
      s("phone-interview", String.raw`\b(phone|telephone|in-person|in person)\s+interview\b`, 3),
      s("we-will-call", String.raw`\bwe will (call|phone) you\b`, 2, "scheduled"),
      s("missed", String.raw`\b(missed|did not (complete|attend|keep|have|do)|didn't (complete|attend|keep)|have not (completed|done|had)|haven't (completed|done)|were not (available|home) for|(were|was) (unable|not able) to (complete|do|hold)|could not (complete|reach you for)|no-show)\b[^.]{0,50}\binterview\b`, 6, "missed"),
      s("nomi", String.raw`\bnotice of missed interview\b|\bNOMI\b`, 7, "missed"),
      s("reschedule", String.raw`\breschedul`, 2),
      s("es-interview", String.raw`\bentrevista\b`, 2),
      s("es-scheduled", String.raw`\bentrevista\b[^.]{0,60}\b(programada|est[aá] (fijada|programada)|ser[aá] el|cita)\b`, 4, "scheduled"),
      s("es-missed", String.raw`\b(no complet[oó]|falt[oó] a|no asisti[oó] a|perdi[oó]|no (pudimos|se pudo) completar|no realiz[oó])\b[^.]{0,40}\bentrevista\b|\bentrevista (no realizada|perdida|no completada)\b`, 6, "missed"),
    ],
  },
  {
    type: "documents", min: 5, signals: [
      s("need-proof", String.raw`\b(we need|we still need|please send|you must send|send us|provide|submit|turn in|return)\b[^.]{0,80}\b(proof|verification|documents?|papers|information|copies|copy|records)\b`, 4),
      s("request-info", String.raw`\brequest for (information|verification|contact|additional information)\b`, 6),
      s("checklist", String.raw`\bverification (checklist|request)\b|\bdocuments? (needed|requested|we need)\b|\bchecklist\b`, 5),
      s("pending-verification", String.raw`\bpending verification\b|\bmissing (information|verification|documents?)\b`, 3),
      s("proof-of", String.raw`\bproof of\b`, 2),
      s("es-need", String.raw`\b(necesitamos|env[ií]e(nos)?|entregue|proporcione)\b[^.]{0,80}\b(prueba|comprobante|verificaci[oó]n|documentos?|informaci[oó]n|copias?)\b`, 4),
      s("es-proof", String.raw`\b(prueba|comprobante)s? de\b`, 2),
    ],
  },
  {
    type: "renewal", min: 5, signals: [
      s("recert", String.raw`\brecertif(y|ication|ied)\b`, 4),
      s("renew", String.raw`\brenew(al|ing)?\b`, 3),
      s("noe", String.raw`\bnotice of expiration\b|\btime to renew\b|\brenewal notice\b`, 6),
      // "Renewal form" also appears in closures ("you did not send back your renewal form").
      s("renewal-form", String.raw`\brenewal (form|packet|application)\b`, 3),
      s("ending-period", String.raw`\b(benefits|certification period|benefit period|coverage|eligibility)\b[^.]{0,40}\b(ends?|will end|expires?|will expire)\b`, 4),
      s("redetermination", String.raw`\bredetermination\b|\b(annual|eligibility|periodic) review\b`, 4),
      s("es-renew", String.raw`\b(renovaci[oó]n|renovar|recertificaci[oó]n|recertificar)\b`, 4),
    ],
  },
  {
    type: "denied", min: 5, signals: [
      s("app-denied", String.raw`\b(application|request|applications)\b[^.]{0,40}\b(is|was|has been|have been)\s+(denied|rejected|not approved)\b`, 7),
      s("we-deny", String.raw`\bwe (have )?(denied|are denying|deny|cannot approve|could not approve)\b`, 6),
      s("denial-notice", String.raw`\bnotice of denial\b|\bdenial notice\b|^\s*denial\b|\bnotice of ineligibility\b`, 6),
      s("denied", String.raw`\bdenied\b`, 3),
      s("not-eligible", String.raw`\b(not eligible|ineligible|do(es)? not qualify)\b`, 3),
      s("es-denied", String.raw`\b(negad[oa]|negamos|denegad[oa]|rechazad[oa])\b`, 5),
      s("es-not-eligible", String.raw`\bno (es|son) elegibles?\b|\bno califica\b`, 3),
    ],
  },
  {
    type: "adverse", min: 5, signals: [
      s("will-stop", String.raw`\b(benefits?|coverage|case|assistance|snap|medicaid|food assistance)\b[^.]{0,60}\bwill (stop|end|close|be closed|be discontinued|terminate|be terminated|be cancell?ed)\b`, 6),
      s("will-reduce", String.raw`\bwill (be reduced|decrease|go down|be lowered)\b|\b(reduc(ed|tion|ing)|decrease)\b[^.]{0,40}\b(benefits?|amount|allotment)\b`, 5),
      s("discontinued", String.raw`\b(discontinu(ed|e|ing)|terminat(ed|ion|ing)|canceled|cancelled)\b`, 3),
      s("case-closed", String.raw`\b(case|coverage)\b[^.]{0,30}\b(closed|closing|will close|is closing)\b`, 5, "closing"),
      s("is-ending", String.raw`\b(coverage|benefits|case|assistance)\s+(is|are)\s+(ending|stopping|closing|being (closed|terminated|cancell?ed|reduced))\b`, 6, "closing"),
      s("adverse-notice", String.raw`\bnotice of (adverse action|case action|action|change)\b|\bnotice of (intent|proposed action)\b`, 4),
      s("new-amount", String.raw`\b(new (benefit |monthly )?amount|change in your (benefits|allotment|benefit amount))\b`, 3),
      s("es-stop", String.raw`\b(terminar[aá]n?|se suspender[aá]n?|se cerrar[aá]|ser[aá] cerrad[oa]|se reducir[aá]n?|cancelar[aá]n?|termina(r[aá])? su)\b`, 5),
    ],
  },
  {
    type: "work", min: 6, signals: [
      s("work-req", String.raw`\bwork (requirements?|rules?)\b`, 5),
      s("abawd", String.raw`\bABAWD\b|\bable[- ]bodied adults? without dependents\b`, 7),
      s("time-limit", String.raw`\btime limit\b|\bcountable months?\b|\b(3|three) months? (in|of|within) (a )?(36|thirty-six|3|three)[- ]?(months?|years?)\b`, 4),
      s("80-hours", String.raw`\b80 hours\b|\beighty \(80\) hours\b`, 5),
      s("community-engagement", String.raw`\bcommunity engagement\b`, 7),
      s("exemption", String.raw`\bexempt(ion|ions)?\b`, 2),
      s("noncompliance", String.raw`\b(could not|were unable to|cannot) verify\b[^.]{0,80}\b(work|hours|requirement|activities|community engagement)\b|\b(non-?compliance|did not meet the (work|community engagement) requirement)\b`, 6, "noncompliance"),
      s("e-and-t", String.raw`\bemployment and training\b|\bE&T\b`, 3),
      s("es-work", String.raw`\brequisitos? de trabajo\b|\b80 horas\b|\bparticipaci[oó]n comunitaria\b`, 5),
      s("es-exempt", String.raw`\bexent[oa]s?\b|\bexenci[oó]n\b`, 2),
    ],
  },
  {
    type: "approval", min: 5, signals: [
      s("approved", String.raw`\b(you are|you have been|you were|your (application|household) (is|was|has been)|we (have )?)\s*approved\b`, 7),
      s("approval-notice", String.raw`\bnotice of approval\b|\bapproval notice\b|^\s*approved\b`, 6),
      s("will-receive", String.raw`\byou will (get|receive)\s+\$`, 4),
      s("eligible-for", String.raw`\byou are eligible for\b|\byou qualify for\b`, 3),
      s("eligibility-notice", String.raw`\bnotice of eligibility\b|\beligibility notice\b`, 4),
      // A decision table: "MONIQUE ELLIS   APPROVED   Medical Assistance - Adult".
      s("approved-row", String.raw`(?<!\bnot\s)\bapproved\b`, 2),
      s("es-approved", String.raw`\b(aprobad[oa]|aprobamos|fue aprobad[oa])\b`, 6),
    ],
  },
  {
    type: "overpayment", min: 5, signals: [
      s("overpaid", String.raw`\b(overpayment|over-?issuance|overpaid|paid too much|received more (benefits|than you should))\b`, 6),
      s("claim", String.raw`\b(claim against you|recipient claim|claim for repayment|repayment (agreement|plan)|you owe|must (re)?pay back|pay back)\b`, 4),
      s("ipv", String.raw`\b(intentional program violation|IPV|disqualification hearing|disqualif(ied|y|ication))\b`, 5, "ipv"),
      s("es-overpaid", String.raw`\b(sobrepago|pago en exceso|debe (devolver|reembolsar|pagar))\b`, 5),
    ],
  },
  {
    type: "periodic", min: 5, signals: [
      s("periodic", String.raw`\b(periodic|interim|semi-?annual|six-month|6-month|mid-?certification) report\b|\bSAR ?7\b|\bchange report form\b`, 6),
      s("es-periodic", String.raw`\binforme (peri[oó]dico|semestral|provisional)\b`, 6),
    ],
  },
  {
    type: "scam", min: 6, signals: [
      // A scam is recognised from several independent tactics, so one word a photo misreads can't
      // hide it. The tactics are the ones FTC and USDA scam warnings describe: payment in gift or
      // app-store cards and their codes, asking for the card number and PIN, a fee to unlock benefits.
      s("gift-card", String.raw`\b(gift ?cards?|itunes|google play card|steam card|prepaid card|tarjeta de regalo)\b`, 6),
      s("store-card-pay", String.raw`\b(pay|paid|payment|fee|pague|pago)\b[^.]{0,60}\b(google play|itunes|steam|app ?store)\b`, 6),
      s("card-codes", String.raw`\b(scratch(ed)? (off )?(the )?(back|silver|strip)|(photos?|pictures?|numbers?) of the (codes?|back of the cards?)|claim codes?|c[oó]digos? de (la )?tarjeta)\b`, 5),
      s("wire", String.raw`\b(wire (the )?money|western union|moneygram|bitcoin|crypto(currency)?|zelle|cash ?app|venmo)\b`, 5),
      s("pin", String.raw`\b(your (\d+-?digit |card |ebt )?pin|pin number|n[uú]mero de pin|send (us )?your (pin|card number))\b`, 5),
      // Card number and PIN asked for together; never a warning to keep them secret.
      s("card-and-pin", String.raw`^(?!.*\b(never|do not|don't|not share|keep|protect|nunca|no (le )?(d[eé]|comparta))\b).*(\bcard (number|#|no\b)|\bn[uú]mero de (la )?tarjeta)[^.]{0,80}\b(pin|nip)\b`, 5),
      s("urgent-fee", String.raw`\b(processing fee|fee to (keep|unlock|restore|reactivate)|(reactivation|unlock(ing)?|activation|release) fee|pay a fee|cuota de procesamiento)\b`, 4),
      s("act-now", String.raw`\b(within 24 hours|act now|immediately or|account (will be )?(suspended|locked|frozen)|card (is|has been|will be) (locked|suspended|blocked))\b`, 3),
      s("click", String.raw`\b(click (the|this) link|text back|reply with your)\b`, 3),
    ],
  },
];

/** Headings that start rights, hearings and other boilerplate sections. */
export const BOILERPLATE_HEADINGS = unicodeRegExp(String.raw`^\s*(your rights|rights and responsibilities|your right to|fair hearings?|how to (ask|request) (for )?a (fair )?hearing|if you disagree|if you think we|right to (appeal|a hearing)|appeal rights|keep(ing)? your benefits|continued benefits|important information|nondiscrimination|non-discrimination|language (assistance|help)|free legal|legal (help|aid|services)|other information|derechos|sus derechos|audiencia|si no est[aá] de acuerdo|informaci[oó]n importante|ayuda legal)`, "i");

/** A hypothetical sentence ("If we stop your benefits…") is weak evidence of what happened. */
export const CONDITIONAL = unicodeRegExp(String.raw`^\s*(if|unless|should|in case|when you|whenever|in the event|si|a menos que|en caso de)\b|\bif you (do not|don't|fail to|disagree|want|think|need|have|are|were)\b|\bsi (usted )?(no|est[aá]|quiere|necesita|tiene)\b`, "i");
