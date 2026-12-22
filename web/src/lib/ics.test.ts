import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIcs } from "./ics.ts";

const NOW = new Date(Date.UTC(2026, 11, 13, 15, 0, 0));

test("an all-day deadline with two reminders and discreet text", () => {
  const ics = buildIcs({ date: "2027-01-04", title: "Letter deadline", description: "Check your letter, for details; thanks" }, NOW, "x@noticeguard");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270104\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270105\r\n/);
  assert.match(ics, /TRIGGER:-P3D\r\n/);
  assert.match(ics, /TRIGGER:-P1D\r\n/);
  assert.match(ics, /DESCRIPTION:Check your letter\\, for details\\; thanks\r\n/);
  assert.match(ics, /DTSTAMP:20261213T150000Z\r\n/);
});

test("an appointment keeps its local time and lasts an hour", () => {
  const ics = buildIcs({ date: "2027-01-12", time: "10:30", title: "Letter deadline", description: "x" }, NOW, "y@noticeguard");
  assert.match(ics, /DTSTART:20270112T103000\r\n/);
  assert.match(ics, /DTEND:20270112T113000\r\n/);
});

test("the year rolls over for an all-day event on December 31", () => {
  assert.match(buildIcs({ date: "2026-12-31", title: "t", description: "d" }, NOW), /DTEND;VALUE=DATE:20270101/);
});
