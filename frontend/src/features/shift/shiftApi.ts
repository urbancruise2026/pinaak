import api from "@/lib/axioInstance";

export type CallType = "inbound" | "outbound";

// Only used on outbound times. "" = general outbound.
export type CallPurposeDay = "today" | "last_day";
export type CallPurposeType = "missed" | "gac" | "gaq" | "whatsapp" | "corp_calling";
// One or more options joined by commas, e.g. "today_gac,today_gaq,last_day_missed" ("" = general outbound)
export type CallPurpose = string;

export type CallWindow = {
  type: CallType;
  purpose: CallPurpose;
  start: string; // "HH:MM"
  end: string;
};

export type ShiftAgent = {
  id: number;
  ivrName: string;
  staffName: string | null;
  isActive: boolean;

  // Link to the HRMS staff record (uc_staff.id)
  hrmsStaffId: number | null;
  hrmsStaffName: string | null;

  // Paused only inside the Shift module (not taking calls for now)
  isPaused: boolean;
  pausedUntil: string; // YYYY-MM-DD or "" (until admin resumes)
  pausedReason: string;

  // Office timing (Mon-Sat). Sunday has its own timing, default 10:30 - 18:30
  shiftStart: string; // "HH:MM" or ""
  shiftEnd: string;
  sundayStart: string;
  sundayEnd: string;

  weekOff: number[]; // 0 = Sunday ... 6 = Saturday

  break1Start: string;
  break1End: string;
  break2Start: string;
  break2End: string;

  callWindows: CallWindow[]; // inbound / outbound duty times
  cityIds: number[]; // ordered: index 0 = priority 1
};

export type ShiftCity = {
  id: number;
  name: string;
  isActive: boolean;
};

export type ShiftAgentPayload = Pick<
  ShiftAgent,
  | "shiftStart"
  | "shiftEnd"
  | "sundayStart"
  | "sundayEnd"
  | "weekOff"
  | "break1Start"
  | "break1End"
  | "break2Start"
  | "break2End"
  | "callWindows"
  | "cityIds"
>;

export async function fetchShiftAgents(): Promise<ShiftAgent[]> {
  const res = await api.get("/shift/agents");
  const list: ShiftAgent[] = res.data.data;
  // Older saved values (gac, gaq, whatsapp, corp_calling) count as "Today"
  const LEGACY = ["gac", "gaq", "whatsapp", "corp_calling"];
  const fix = (p: string) =>
    (p || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => (LEGACY.includes(x) ? `today_${x}` : x))
      .join(",");
  return list.map((a) => ({
    ...a,
    callWindows: a.callWindows.map((w) => ({ ...w, purpose: fix(w.purpose) })),
  }));
}

export async function saveShiftAgent(
  agentId: number,
  payload: ShiftAgentPayload,
) {
  await api.put(`/shift/agents/${agentId}`, payload);
}

export async function fetchShiftCities(): Promise<ShiftCity[]> {
  const res = await api.get("/shift/cities");
  return res.data.data;
}

export async function createShiftCity(name: string): Promise<ShiftCity> {
  const res = await api.post("/shift/cities", { name });
  return res.data.data;
}

export async function updateShiftCity(
  id: number,
  data: { name?: string; isActive?: boolean },
) {
  await api.put(`/shift/cities/${id}`, data);
}

export async function createShiftAgent(payload: {
  ivrName: string;
  staffName?: string;
}): Promise<number> {
  const res = await api.post("/shift/agents", payload);
  return res.data.data.id;
}

export type HrmsStaff = {
  id: number;
  employeeId: string | null;
  name: string;
  workShift: string | null;
  shiftTiming: string | null;
  weeklyOff: string | null;
  parsed: { start: string | null; end: string | null; weekOff: number[] | null };
};

export type ShiftAbsence = {
  agentId: number;
  date: string; // YYYY-MM-DD
  kind: "leave" | "absent" | "paused";
  leaveType: string;
  half: boolean;
};

export async function searchHrmsStaff(q: string): Promise<HrmsStaff[]> {
  const res = await api.get("/shift/hrms-staff", { params: { q } });
  return res.data.data;
}

export async function linkShiftAgent(
  agentId: number,
  hrmsStaffId: number | null,
  sync = true,
): Promise<{ synced: { timing: boolean; weekOff: boolean } }> {
  const res = await api.put(`/shift/agents/${agentId}/link`, {
    hrmsStaffId,
    sync,
  });
  return res.data.data;
}

export async function fetchShiftAbsences(
  from: string,
  to: string,
): Promise<ShiftAbsence[]> {
  const res = await api.get("/shift/absences", { params: { from, to } });
  return res.data.data;
}

export type CallFlowData = {
  weeks: number;
  from: string;
  to: string;
  offsetMin: number;
  avgHandleSec: number;
  totalCalls: number;
  directionCheck: { direction: string; response: string; count: number }[];
  days: { inbound: number[]; missed: number[]; outbound: number[] }[];
};

export async function fetchCallFlow(weeks = 8): Promise<CallFlowData> {
  const res = await api.get("/shift/call-flow", { params: { weeks } });
  return res.data.data;
}

export async function pauseShiftAgent(
  agentId: number,
  payload: { paused: boolean; until?: string; reason?: string },
) {
  await api.put(`/shift/agents/${agentId}/pause`, payload);
}

export type CallRangeData = {
  from: string;
  to: string;
  slots: { inbound: number[]; missed: number[]; outbound: number[] };
  daily: { date: string; inbound: number; missed: number; outbound: number }[];
};

export async function fetchCallRange(
  from: string,
  to: string,
): Promise<CallRangeData> {
  const res = await api.get("/shift/call-flow/range", { params: { from, to } });
  return res.data.data;
}