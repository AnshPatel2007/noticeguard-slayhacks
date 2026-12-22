// Example letters for the Examples page, the demo and the tests. Every person, agency, address,
// case number and web address is invented, and phone numbers use the fictional 555-01xx range.
// Agency names are made up on purpose, so no example passes for a real state's letter.
// Dates are set relative to today, so the examples never go stale.

import { addDays, isoToDays, parseIso, toIso, weekday } from "../engine/dates/civil.ts";
import { holidayOn, isWeekend } from "../engine/dates/holidays.ts";
import type { ISODate, Lang, Program } from "../engine/types.ts";
import type { MessageKey } from "../i18n/en.ts";

export type ExampleId = "documents" | "adverse" | "interview" | "work" | "denied" | "renewalEs" | "scam";

export interface Example {
  id: ExampleId;
  lang: Lang;
  program: Program | null;
  title: MessageKey;
  body: MessageKey;
  text: (today: ISODate) => string;
}

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_ES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const closed = (iso: ISODate) => isWeekend(iso) || Boolean(holidayOn(iso));
/** The first business day on or after this date. */
function workdayFrom(iso: ISODate): ISODate {
  let d = iso;
  while (closed(d)) d = addDays(d, 1);
  return d;
}
/** The last business day on or before this date. */
function workdayUntil(iso: ISODate): ISODate {
  let d = iso;
  while (closed(d)) d = addDays(d, -1);
  return d;
}
function endOfMonth(iso: ISODate, monthsLater = 0): ISODate {
  const { y, m } = parseIso(iso);
  const index = y * 12 + (m - 1) + monthsLater + 1; // the month after the target month
  return addDays(toIso(Math.floor(index / 12), (index % 12) + 1, 1), -1);
}

const long = (iso: ISODate, withDay = false) => {
  const { y, m, d } = parseIso(iso);
  return `${withDay ? `${DAYS_EN[weekday(iso)]}, ` : ""}${MONTHS_EN[m - 1]} ${d}, ${y}`;
};
const numeric = (iso: ISODate) => {
  const { y, m, d } = parseIso(iso);
  return `${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}/${y}`;
};
const spanish = (iso: ISODate) => {
  const { y, m, d } = parseIso(iso);
  return `${d} de ${MONTHS_ES[m - 1]} de ${y}`;
};

/** The letter's own date: a business day a few days before today (letters take time to arrive). */
export const noticeDateFor = (today: ISODate) => workdayUntil(addDays(today, -3));

const COUNTY = `LAKEVIEW COUNTY DEPARTMENT OF HUMAN SERVICES
Family Assistance Office
210 Harbor Street, Lakeview`;
const STATE_HEALTH = `DEPARTMENT OF HEALTH COVERAGE
Medicaid Program
PO Box 4100, Capital City`;

export const EXAMPLES: Example[] = [
  {
    id: "documents",
    lang: "en",
    program: "snap",
    title: "examples.documents.title",
    body: "examples.documents.body",
    text: (today) => {
      const n = noticeDateFor(today);
      const due = workdayFrom(addDays(n, 13));
      return `${COUNTY}

Date: ${numeric(n)}
Case number: 4471-0932

Jordan Rivera
48 Elm Court, Apt 2
Lakeview

REQUEST FOR INFORMATION
Supplemental Nutrition Assistance Program (SNAP)

We are working on your SNAP application. We need more information to decide if you can get SNAP.

Please send us the papers checked below by ${long(due)}.
[X] Proof of income for the last 30 days, such as pay stubs
[X] Proof of rent, such as a lease or rent receipt
[ ] Proof of child care costs
[X] Photo ID

You can mail, fax, or upload your papers, or bring them to our office.
Fax: (217) 555-0143
Upload: www.lakeview-benefits.example/upload

If you cannot get these papers, call us at (217) 555-0142. We can help you get them.

If we do not get the papers by ${long(due)}, we may deny your application.

YOUR RIGHTS
If you disagree with any action we take, you can ask for a fair hearing. Call (217) 555-0150 or write to the Office of Hearings.`;
    },
  },
  {
    id: "adverse",
    lang: "en",
    program: "medicaid",
    title: "examples.adverse.title",
    body: "examples.adverse.body",
    text: (today) => {
      const n = noticeDateFor(today);
      const ends = endOfMonth(addDays(n, 12));
      return `${STATE_HEALTH}

Notice date: ${long(n)}
Case number: MC-208-3391

Jordan Rivera
48 Elm Court, Apt 2
Lakeview

NOTICE OF ACTION: YOUR MEDICAID COVERAGE WILL END

Your Medicaid coverage will end on ${long(ends)}.

Why: We asked you for proof of your income. We did not get it.

What you can do:
- If you send the proof of income before ${long(ends)}, we will look at your case again.
- Call us at (217) 555-0166 if you have questions.

YOUR RIGHT TO A FAIR HEARING
If you think we made a mistake, you can ask for a fair hearing. You must ask within 60 days of the date of this notice.

KEEPING YOUR COVERAGE DURING A HEARING
If you ask for a fair hearing before the effective date of this action, your coverage will stay the same until the hearing decision. If the hearing decision says we were right, you may have to pay back the cost of the services you got while you waited.

To ask for a hearing, call (217) 555-0170 or write to: Office of Fair Hearings, PO Box 4200, Capital City.

Free legal help may be available. Call Lakeview Legal Services at (217) 555-0185.`;
    },
  },
  {
    id: "interview",
    lang: "en",
    program: "snap",
    title: "examples.interview.title",
    body: "examples.interview.body",
    text: (today) => {
      const n = noticeDateFor(today);
      const missed = workdayUntil(addDays(n, -2));
      const due = workdayFrom(addDays(n, 14));
      return `${COUNTY}
Supplemental Nutrition Assistance Program (SNAP)

Date of notice: ${numeric(n)}
Case number: 4471-5520

NOTICE OF MISSED INTERVIEW

Jordan Rivera,

You missed your SNAP interview on ${long(missed, true)}.

You must call us to set up a new interview by ${long(due)}. Call (217) 555-0142, Monday to Friday, 8:00 a.m. to 4:30 p.m.

If you do not call by ${long(due)}, your application will be denied.

If you already did your interview, you do not need to do anything.`;
    },
  },
  {
    id: "work",
    lang: "en",
    program: "medicaid",
    title: "examples.work.title",
    body: "examples.work.body",
    text: (today) => {
      const n = noticeDateFor(today);
      return `${STATE_HEALTH}

Date: ${long(n)}
Member ID: 7730-2214-08

WE COULD NOT CONFIRM THAT YOU MET THE WORK REQUIREMENT

Jordan Rivera,

Some adults with Medicaid must work, volunteer, go to school, or do job training for at least 80 hours a month, unless they are exempt.

We could not confirm that you met this rule.

What you need to do: You have 30 days from the date of this notice to show that you met the rule or that you are exempt. Send pay stubs, school or training records, or volunteer records. If you are exempt, tell us why.

You can report online at www.healthcoverage.example, by phone at (217) 555-0166, or by mail.

If you do not respond in time, your Medicaid may end. If we end your coverage, we will send you a notice that explains how to ask for a fair hearing.`;
    },
  },
  {
    id: "denied",
    lang: "en",
    program: "snap",
    title: "examples.denied.title",
    body: "examples.denied.body",
    text: (today) => {
      const n = noticeDateFor(today);
      const applied = workdayUntil(addDays(n, -32));
      const reopen = workdayFrom(addDays(n, 30));
      return `${COUNTY}
Supplemental Nutrition Assistance Program (SNAP)

Date: ${long(n)}
Case number: 4471-8801

NOTICE OF DENIAL

Jordan Rivera,

Your application for SNAP dated ${long(applied)} is denied.

Reason: We did not get the proof of income we asked for.

If you give us the proof of income by ${long(reopen)}, we will reopen your application. You will not need to apply again.

You can also apply again at any time, online at www.lakeview-benefits.example or at our office.

YOUR RIGHT TO A FAIR HEARING
If you think this decision is wrong, you can ask for a fair hearing. You have 90 days from the date of this notice to ask. Call (217) 555-0150 or write to us.

Free legal help: Lakeview Legal Services, (217) 555-0185.

Questions? Call (217) 555-0142.`;
    },
  },
  {
    id: "renewalEs",
    lang: "es",
    program: "snap",
    title: "examples.renewalEs.title",
    body: "examples.renewalEs.body",
    text: (today) => {
      const n = noticeDateFor(today);
      // The benefit period ends at the end of next month; the form is due by the 15th of that month.
      const ends = endOfMonth(n, 1);
      const { y, m } = parseIso(ends);
      const due = toIso(y, m, 15);
      return `DEPARTAMENTO DE SERVICIOS HUMANOS DEL CONDADO DE LAKEVIEW
Programa de Asistencia Nutricional Suplementaria (SNAP)

Fecha: ${spanish(n)}
Número de caso: 4471-6610

AVISO DE RENOVACIÓN

Jordan Rivera:

Su periodo de beneficios de SNAP termina el ${spanish(ends)}. Para seguir recibiendo beneficios, debe renovar.

Llene el formulario de renovación que viene con esta carta y envíelo antes del ${spanish(due)}. También debe hacer una entrevista. Lo llamaremos para programarla.

Si entrega el formulario después de esa fecha, sus beneficios podrían retrasarse o terminar.

Puede enviar el formulario por correo, por fax al (217) 555-0143 o en línea en www.lakeview-benefits.example.

¿Preguntas? Llame al (217) 555-0142.`;
    },
  },
  {
    id: "scam",
    lang: "en",
    program: null,
    title: "examples.scam.title",
    body: "examples.scam.body",
    text: () => `ALERT: Your EBT card has been LOCKED due to suspicious activity. To unlock it and keep your SNAP benefits, call 217-555-0199 now and give your card number and PIN. You can also pay a $5 unlock fee with a gift card. Act within 24 hours or your benefits will be cancelled.`,
  },
];

export const exampleById = (id: string) => EXAMPLES.find((e) => e.id === id);

/** Days from today to a date, for tests. */
export const daysFrom = (today: ISODate, iso: ISODate) => isoToDays(iso) - isoToDays(today);
