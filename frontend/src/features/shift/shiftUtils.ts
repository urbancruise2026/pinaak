import type {
  CallPurpose,
  CallWindow,
  ShiftAgent,
  ShiftAgentPayload,
} from "./shiftApi";

export const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const DEFAULT_SUNDAY = { start: "10:30", end: "18:30" };

/** Options an admin can pick when adding an outbound calling time. */
export const CALL_PURPOSES: { value: CallPurpose; label: string }[] = [
  { value: "", label: "General outbound" },
  { value: "last_day_missed", label: "Last day missed" },
  { value: "corp_calling", label: "Corp calling" },
  { value: "gac", label: "GAC" },
  { value: "gaq", label: "GAQ" },
  { value: "whatsapp", label: "WhatsApp" },
];

/** Chip colour per outbound option (blue/emerald are the defaults). */
export const purposeClass = (p: CallPurpose | undefined, fallback: string) => {
  switch (p) {
    case "last_day_missed":
      return "bg-amber-100 text-amber-800";
    case "corp_calling":
      return "bg-violet-100 text-violet-800";
    case "gac":
      return "bg-rose-100 text-rose-800";
    case "gaq":
      return "bg-cyan-100 text-cyan-800";
    case "whatsapp":
      return "bg-lime-100 text-lime-800";
    default:
      return fallback;
  }
};

export const purposeLabel = (p?: CallPurpose) =>
  p ? (CALL_PURPOSES.find((x) => x.value === p)?.label ?? "") : "";

/* ---------- time helpers ---------- */

export const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export const fromMin = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function fmt12(t: string) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ap}`;
}

export const fmtRange = (s: string, e: string) => `${fmt12(s)} – ${fmt12(e)}`;

/** "9:30 AM – 12:00 PM (Last day missed)" */
export const fmtWindow = (w: {
  start: string;
  end: string;
  purpose?: CallPurpose;
}) => {
  const label = purposeLabel(w.purpose);
  return `${fmtRange(w.start, w.end)}${label ? ` (${label})` : ""}`;
};

/* ---------- payload / validation ---------- */

export const toPayload = (a: ShiftAgent): ShiftAgentPayload => ({
  shiftStart: a.shiftStart,
  shiftEnd: a.shiftEnd,
  sundayStart: a.sundayStart,
  sundayEnd: a.sundayEnd,
  weekOff: [...a.weekOff],
  break1Start: a.break1Start,
  break1End: a.break1End,
  break2Start: a.break2Start,
  break2End: a.break2End,
  callWindows: a.callWindows.map((w) => ({ ...w, purpose: w.purpose ?? "" })),
  cityIds: [...a.cityIds],
});

const pairErr = (label: string, s: string, e: string) => {
  if (!s && !e) return null;
  if (!s || !e) return `${label}: set both start and end`;
  if (toMin(e) <= toMin(s)) return `${label}: end must be after start`;
  return null;
};

/** Returns an error text for a draft, or null if it can be saved. */
export function validateDraft(d: ShiftAgentPayload): string | null {
  const err =
    pairErr("Office timing", d.shiftStart, d.shiftEnd) ||
    pairErr("Sunday timing", d.sundayStart, d.sundayEnd) ||
    pairErr("Lunch", d.break1Start, d.break1End) ||
    pairErr("Tea break", d.break2Start, d.break2End);
  if (err) return err;

  if (
    d.break1Start &&
    d.break2Start &&
    toMin(d.break1Start) < toMin(d.break2End) &&
    toMin(d.break2Start) < toMin(d.break1End)
  ) {
    return "Lunch and tea break overlap";
  }

  if (d.weekOff.length >= 7) return "An agent cannot be off all 7 days";

  for (const w of d.callWindows) {
    const label = w.type === "inbound" ? "Incoming" : "Outbound";
    if (!w.start || !w.end) return `${label}: set both start and end`;
    if (toMin(w.end) <= toMin(w.start))
      return `${label}: end must be after start`;
    if (
      d.shiftStart &&
      d.shiftEnd &&
      (toMin(w.start) < toMin(d.shiftStart) || toMin(w.end) > toMin(d.shiftEnd))
    ) {
      return `${label} ${fmtRange(w.start, w.end)} is outside office timing`;
    }
  }

  // Overlap is only checked inside the same type: an agent can take
  // incoming and outbound at the same time.
  for (const type of ["inbound", "outbound"] as const) {
    const sorted = d.callWindows
      .filter((w) => w.type === type && w.start && w.end)
      .sort((a, b) => toMin(a.start) - toMin(b.start));
    for (let i = 1; i < sorted.length; i++) {
      if (toMin(sorted[i].start) < toMin(sorted[i - 1].end)) {
        return type === "inbound"
          ? "Two incoming times overlap"
          : "Two outbound times overlap";
      }
    }
  }

  return null;
}

/* ---------- roster (who works / who takes which calls on a day) ---------- */

/** Office hours of an agent on a weekday (0 = Sunday), or null if off / not set. */
export function officeFor(agent: ShiftAgent, dow: number) {
  if (agent.weekOff.includes(dow)) return null;
  if (dow === 0) {
    return {
      start: agent.sundayStart || DEFAULT_SUNDAY.start,
      end: agent.sundayEnd || DEFAULT_SUNDAY.end,
    };
  }
  if (agent.shiftStart && agent.shiftEnd) {
    return { start: agent.shiftStart, end: agent.shiftEnd };
  }
  return null;
}

/** Call duty windows of an agent on a weekday, cut down to that day's office hours. */
export function windowsFor(agent: ShiftAgent, dow: number): CallWindow[] {
  const office = officeFor(agent, dow);
  if (!office) return [];
  const o = { s: toMin(office.start), e: toMin(office.end) };

  return agent.callWindows
    .map((w) => {
      const s = Math.max(toMin(w.start), o.s);
      const e = Math.min(toMin(w.end), o.e);
      return {
        type: w.type,
        purpose: w.purpose ?? "",
        start: fromMin(s),
        end: fromMin(e),
      } as CallWindow;
    })
    .filter((w) => toMin(w.end) > toMin(w.start));
}

export type SlotEntry = { agent: ShiftAgent; purpose: CallPurpose };

export type Slot = {
  start: number; // minutes from midnight
  end: number;
  inbound: SlotEntry[];
  outbound: SlotEntry[];
};

export function buildRoster(agents: ShiftAgent[], dow: number) {
  const active = agents.filter((a) => a.isActive);
  const off = active.filter((a) => a.weekOff.includes(dow));
  const notOff = active.filter((a) => !a.weekOff.includes(dow));
  const working = notOff.filter((a) => officeFor(a, dow));
  const noOffice = notOff.filter((a) => !officeFor(a, dow));

  if (working.length === 0) {
    return { working, off, noOffice, slots: [] as Slot[] };
  }

  const starts = working.map((a) => toMin(officeFor(a, dow)!.start));
  const ends = working.map((a) => toMin(officeFor(a, dow)!.end));
  const from = Math.floor(Math.min(...starts) / 30) * 30;
  const to = Math.ceil(Math.max(...ends) / 30) * 30;

  const wins = new Map(working.map((a) => [a.id, windowsFor(a, dow)]));

  const slots: Slot[] = [];
  for (let s = from; s < to; s += 30) {
    const entries = (type: CallWindow["type"]): SlotEntry[] =>
      working.flatMap((a) => {
        const w = wins
          .get(a.id)!
          .find(
            (x) =>
              x.type === type && toMin(x.start) < s + 30 && toMin(x.end) > s,
          );
        return w ? [{ agent: a, purpose: w.purpose ?? "" }] : [];
      });

    slots.push({
      start: s,
      end: s + 30,
      inbound: entries("inbound"),
      outbound: entries("outbound"),
    });
  }

  return { working, off, noOffice, slots };
}

/* ---------- current week (Monday to Sunday) as dates ---------- */

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

/** Dates of this week keyed by day of week (0 = Sun ... 6 = Sat). */
export function weekDates() {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  const monday = new Date(base);
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));

  const byDow: Record<number, string> = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    byDow[d.getDay()] = ymd(d);
  }
  return { from: ymd(monday), to: byDow[0], byDow };
}