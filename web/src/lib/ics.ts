// Calendar files (.ics) for deadlines. The file is made in the browser and opened by the person's
// own calendar app. Its text is deliberately discreet ("Letter deadline"): calendars sync to the
// cloud and are sometimes shared, so it never names the program or a case number.

export interface CalendarEvent {
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM, local
  title: string;
  description: string;
}

function stamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

export function buildIcs(event: CalendarEvent, now = new Date(), uid = `${Math.random().toString(36).slice(2)}@noticeguard`): string {
  const day = event.date.replace(/-/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NoticeGuard//Letter deadline//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp(now)}`,
  ];
  if (event.time) {
    const [h, m] = event.time.split(":");
    const endHour = String(Math.min(23, Number(h) + 1)).padStart(2, "0");
    lines.push(`DTSTART:${day}T${h}${m}00`, `DTEND:${day}T${endHour}${m}00`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${nextDay(event.date).replace(/-/g, "")}`);
  }
  lines.push(`SUMMARY:${escapeText(event.title)}`, `DESCRIPTION:${escapeText(event.description)}`);
  for (const trigger of ["-P3D", "-P1D"]) {
    lines.push("BEGIN:VALARM", `TRIGGER:${trigger}`, "ACTION:DISPLAY", `DESCRIPTION:${escapeText(event.title)}`, "END:VALARM");
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/** Saves the calendar file through the browser's own download, without any network request. */
export function downloadIcs(event: CalendarEvent, filename = "letter-deadline.ics") {
  const blob = new Blob([buildIcs(event)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
