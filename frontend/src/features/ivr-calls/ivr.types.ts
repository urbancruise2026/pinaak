export type FollowupStatus = "missed" | "trying" | "connected";
export type HoursFilter = "all" | "working" | "non_working";
export type Direction = "incoming" | "outgoing";
// Missed-calls board tabs: pending = missed + trying, connected = completed
export type MissedTab = "" | "pending" | "connected";

export interface IvrFilters {
  from: string; // YYYY-MM-DD (IST)
  to: string;
  agent: string; // MyOperator agent name, "" = all
  direction: "" | Direction;
  hours: HoursFilter;
  search: string;
  timeFrom: string; // HH:MM custom time window, "" = off
  timeTo: string;
  department: string; // IVR department / route name, "" = all
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

// Customer + latest lead matched from the customers / leads tables by phone.
export interface EnquiryInfo {
  callType: string; // JOB / COMPANY / VENDOR / SERVICES / OTHER (or the typed "other" text)
  purpose: string | null;
  action: string | null; // PRESALES / HR / OTHER
  remarks: string | null;
  date: string | null;
}

export interface ContactInfo {
  enquiry?: EnquiryInfo | null; // from other_enquiries
  customerId: number | null;
  name: string | null;
  leadId: number | null;
  leadStatus: string | null;
  remarks: string | null;
  lostReason: string | null; // only when the lead is LOST
  leadDate: string | null;
}

export interface CallRow {
  uid: string;
  phone: string;
  countryCode?: string; // "91" - shown only; matching uses the last 10 digits
  contact: ContactInfo | null;
  callTime: string; // "YYYY-MM-DD HH:mm:ss" IST
  via: string | null;
  direction: Direction;
  response: string;
  missedBy: string | null;
  receivedBy: string | null;
  transferredTo: string | null;
  durationSec: number;
  recordingFile: string | null;
  isWorkingHours: number;
}

export type CallSortKey = "date" | "direction" | "response" | "department" | "receivedBy" | "missedBy" | "lead";
export interface CallSort {
  key: CallSortKey;
  order: "asc" | "desc";
}

export interface CallStats {
  total: number;
  pending: number; // missed + not connected
  connected: number;
  withLead: number;
  leadByStatus: { status: string; count: number }[];
}

export interface CallsResult extends Paged<CallRow> {
  stats?: CallStats;
  workingHours: { start: string; end: string; sundayStart: string; sundayEnd: string };
}

export interface SummaryTotals {
  total: number;
  incoming: number;
  outgoing: number;
  incomingConnected: number;
  incomingMissedByAgent: number;
  droppedInIvr: number;
  voicemail: number;
  outgoingConnected: number;
  outgoingNotConnected: number;
  talkSec: number;
  workingHoursCalls: number;
  nonWorkingHoursCalls: number;
  unansweredResolved: number; // unanswered incoming calls that got connected later
  unansweredPending: number; // unanswered incoming calls still not reached
}

export interface AgentSummary {
  agentName: string;
  incomingAnswered: number;
  incomingUnanswered: number;
  outgoingConnected: number;
  outgoingNotConnected: number;
  talkSec: number;
}

export interface HourSeries {
  total: number[]; // 24 values
  missed: number[]; // not connected
}

export interface SummaryResult {
  totals: SummaryTotals;
  unansweredByHour: number[]; // 24 values, hour of day (IST)
  hourly: { incoming: HourSeries; outgoing: HourSeries };
  unansweredByDepartment: {
    department: string;
    total: number;
    droppedInIvr: number;
    missedByAgent: number;
    voicemail: number;
  }[];
  unassigned: Omit<AgentSummary, "agentName">; // calls that never reached any agent
  agents: AgentSummary[];
}

export type AgentStateKind = "break" | "busy" | "available";

export interface AgentState {
  agent: string;
  state: AgentStateKind;
  detail: string;
}

export interface MissedRow {
  uid: string;
  phone: string;
  countryCode?: string;
  contact: ContactInfo | null;
  callTime: string;
  via: string | null;
  response: string;
  missedBy: string | null;
  durationSec: number;
  droppedInIvr: number;
  // effective status (automatic, with manual "connected" override)
  followupStatus: FollowupStatus;
  manualStatus: FollowupStatus | null;
  manualAttempts: number;
  note: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  // later calls to / from the same number
  customerCalls: number; // customer called us again (includes this call)
  repeatCount?: number; // missed calls from this number in the selected period (shown once)
  firstCallTime?: string;
  customerConnected: number;
  customerConnectedAt: string | null;
  ourAttempts: number; // our agents called the customer
  ourConnected: number;
  ourConnectedAt: string | null;
  agentStates: AgentState[];
}

export interface MissedCounts {
  missed: number;
  trying: number;
  connected: number;
  pending: number; // missed + trying
  converted?: number; // missed calls whose number has a lead
  leadByStatus?: { status: string; count: number }[];
}

export interface MissedResult extends Paged<MissedRow> {
  counts: MissedCounts;
}

export interface BreakRow {
  id: number;
  agentId: number | null;
  agentName: string | null;
  pressedBy: string | null;
  startedAt: string;
  endedAt: string | null;
  isOpen: number;
  reason: string | null;
  moState: string | null;
  moError: string | null;
  durationMin: number;
  missedDuringBreak: number;
}

export interface BreakAgentSummary {
  agentId: number | null;
  agentName: string | null;
  breaks: number;
  totalMinutes: number;
  missedDuringBreak: number;
}

export interface BreakReport {
  items: BreakRow[];
  summary: BreakAgentSummary[];
  unavailable?: (Unavailable & { agentId: number; agentName: string })[];
}

export type BreakLevel = "green" | "orange" | "red";

export interface BreakSlot {
  label: string; // "Break" | "Tea break"
  start: string; // HH:MM
  end: string;
}

// Running break compared with the Shift schedule:
// green = inside the scheduled time, orange = outside it, red = over the end of the slot.
export interface BreakInfo {
  status: BreakLevel;
  minutes: number;
  overMinutes?: number;
  slot: BreakSlot | null;
  message: string;
}

export interface TeamBreak extends BreakInfo {
  breakId: number;
  agentId: number;
  agentName: string;
  startedAt: string;
}

export interface BreakPreview {
  onBreak: TeamBreak[];
  total: number; // including this agent
  level: "none" | "orange" | "red";
  message: string | null;
  mySlots: BreakSlot[];
  mySchedule: { status: "green" | "orange"; message: string };
}

export interface BreakAlert {
  level: "orange" | "red";
  count: number;
  at: string;
  message: string;
  agents: { agentName: string; startedAt: string; status: BreakLevel; message: string }[];
}

export interface OpenBreak {
  info?: BreakInfo;
  id: number;
  agentId: number;
  staffName: string | null;
  startedAt: string;
  reason: string | null;
  moState: string | null;
}

export interface MyBreakAgent {
  id: number;
  name: string;
  linked: boolean; // has a MyOperator user id
  openBreak: OpenBreak | null;
  shiftEnded?: boolean; // pressed End shift, waiting for Start shift
  shiftEndedAt?: string | null;
  afterShift?: boolean; // after shift end: button is "End shift"
  weekOffToday?: boolean;
}

export interface MyBreakState {
  syncEnabled: boolean;
  maxMinutes: number;
  team?: TeamBreak[];
  agents: MyBreakAgent[];
}

export interface BreakActionResult {
  kind?: "break" | "shift_end" | "shift_start";
  crowd?: BreakAlert | null;
  agent: string;
  moState: string | null;
  warning: string | null;
}

export interface IvrAccess {
  staffId: number;
  canManage: boolean;
  level: "full" | "limited" | "none";
  clickToCall?: boolean;
}

export interface StaffHit {
  id: number;
  name: string;
  roleName: string | null;
}

export interface AccessMapAgent {
  id: number;
  ivrName: string;
  hasUuid: number;
  isActive: number;
  logins: { staffId: number; name: string; roleName: string | null }[];
}

export interface MyOperatorSyncResult {
  totalUsers: number;
  linked: { name: string; uuid: string }[];
  unmatched: { name: string; uuid: string }[];
}

export interface IvrAgent {
  id: number;
  ivrName: string;
  staffId: number | null;
  staffName: string | null;
  isActive: number;
  myoperatorUuid: string | null;
}

export interface PresalesStaff {
  id: number;
  name: string;
  aliasName: string | null;
  shortName: string | null;
}

export interface AgentsResult {
  agents: IvrAgent[];
  staff: PresalesStaff[];
}

export interface SyncResult {
  skipped?: boolean;
  reason?: string;
  from?: string;
  to?: string;
  fetched?: number;
  saved?: number;
  skippedEntries?: number;
}

export interface AttemptRow {
  id: number;
  staffId: number | null;
  staffName: string | null;
  note: string | null;
  attemptedAt: string;
}

// ---- live board (admins) ----
export type LiveState = "on_call" | "calling" | "ringing" | "break" | "free" | "unavailable";

export interface Unavailable {
  kind: "leave" | "weekoff" | "paused" | "offduty";
  label: string;
}

export interface LiveAgent {
  id: number;
  name: string;
  state: LiveState;
  call: { phone: string; name: string | null; direction: string; since: string } | null;
  unavailable?: Unavailable | null;
  break: { startedAt: string; status: BreakLevel; message: string } | null;
}

export interface LiveCall {
  callId: string;
  direction: string;
  phone: string;
  name: string | null;
  department: string | null;
  state: "on_call" | "calling" | "ringing" | "in_ivr";
  startedAt: string;
  agents: { id: number; name: string; state: string }[];
}

export interface LiveStatus {
  at: string;
  counts: { onCall: number; ringing: number; onBreak: number; free: number; unavailable: number };
  agents: LiveAgent[];
  calls: LiveCall[];
}

export interface TeamBreakNotice {
  at: string;
  count: number;
  level: "none" | "orange" | "red";
  breaks: TeamBreak[];
  offDuty?: { breakId: number; agentId: number; agentName: string; startedAt: string }[];
}

export interface MissedReminder {
  eligible: boolean;
  agents?: string[];
  pending: number;
  latest: string | null;
}
