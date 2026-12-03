import api from "@/lib/axioInstance";

export type CallType = "inbound" | "outbound";

// Only used on outbound times. "" = general outbound.
export type CallPurpose = "" | "last_day_missed" | "corp_calling";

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
  return res.data.data;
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