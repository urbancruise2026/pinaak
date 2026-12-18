import axiosInstance from "@/lib/axioInstance";

// ─────────────────────────────────────────────
// CONSTANTS & TYPES
// ─────────────────────────────────────────────

export const GAC_ACTIONS = [
  "RFQ",
  "Lost",
  "Ringing",
  "Call back",
  "Other",
] as const;

export type GacAction = (typeof GAC_ACTIONS)[number];

export interface WebsiteGacRecord {
  id: number;
  name: string;
  country_code: string;
  phone: string;
  city: string;
  action: GacAction | null;
  created_at: string;
  is_read: number;
  // 🆕 customers table (phone match) + latest lead
  customer_id: number | null;
  customer_name: string | null;
  lead_id: number | null;
  lead_status: string | null;
  // 🆕 IVR call logs (enquiry created_at ke baad ki calls, phone_key match)
  agent_calls: number; // total outgoing calls (agents ne kitni baar call kiya)
  agent_connected: number; // outgoing + connected
  customer_calls: number; // incoming calls (customer ne call kiya)
  last_call_time: string | null; // last IVR call ka time
}

// GAC list ke filters (city + date)
export interface GacFilters {
  city?: string; // "all" | "mumbai" | "delhi" ...
  date?: string; // "YYYY-MM-DD" | "all"
  statsDate?: string; // stats ka anchor din "YYYY-MM-DD" (date="all" ho to aaj)
  silent?: boolean; // true => loading skeleton nahi dikhana (sirf UI ke liye)
}

// Day-wise stats (sparkline + yesterday compare ke liye)
// Stat card / series ke keys (backend GacStatKey se same)
export type GacStatKey = "total" | "read" | "unread" | GacAction;

export interface GacStats {
  dates: string[]; // ["2026-12-02", ..., "2026-12-08"] (last = selected din)
  series: Record<GacStatKey, number[]>; // har key ke liye dates jitni length
}

// /website-gac/gac ka data: list + stats ek hi response me
export interface GacListPayload {
  list: WebsiteGacRecord[];
  stats: GacStats | null;
}
// Trip bookings ke filters (city + date)
export interface TripBookingFilters {
  city?: string; // "all" | "mumbai" | "delhi" ...
  date?: string; // "YYYY-MM-DD" | "all"
}
export interface TripBookingRecord {
  id: number;
  firstName: string;
  middleName: string;
  lastName: string;
  customerPhone: string;
  country_code: string;
  customerEmail: string;
  message: string;
  pickupAddress: string;
  pickup_date: string;
  dropAddress: string;
  drop_date: string;
  itinerary: string;
  passengerTotal: number;
  baggageTotal: number;
  vehicle_model: string;
  city: string;
  vehicle_category: string;
  created_at: string;
  is_read: number;
}

export interface CreateTripBookingPayload {
  pickup_address: string;
  pickup_date: string;
  drop_address: string;
  drop_date: string;
  travel_itinerary: string;
  passengers: string;
  baggages: string;
  vehicle_category: string;
  vehicle_model: string;
  full_name: string;
  country_code: string;
  phone: string;
  email?: string;
  trip_message?: string;
}

export interface CreateWebsiteGacPayload {
  name: string;
  phone: string;
  country_code: string;
  city: string;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
  count?: number;
  message?: string;
}

// ─── CREATE WEBSITE GAC ──────────────────────────────────────

export const createWebsiteGacApi = async (
  payload: CreateWebsiteGacPayload,
): Promise<WebsiteGacRecord> => {
  try {
    const response = await axiosInstance.post<ApiResponse<WebsiteGacRecord>>(
      "/website-gac/gac",
      payload,
    );

    console.log("✅ Create Website GAC:", response.data);

    return response.data.data;
  } catch (error: any) {
    console.error(
      "❌ Create Website GAC Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to create Website GAC",
    );
  }
};

// ─────────────────────────────────────────────
// GET ALL WEBSITE GAC  (city + date filter)
// ─────────────────────────────────────────────

export const getWebsiteGacApi = async (
  filters: GacFilters = {},
): Promise<{
  data: WebsiteGacRecord[];
  count: number;
  stats: GacStats | null;
}> => {
  try {
    const { city, date, statsDate } = filters;

    const params: Record<string, string> = {};
    if (city && city !== "all") params.city = city;
    if (date && date !== "all") params.date = date;
    if (statsDate) params.stats_date = statsDate;

    const response = await axiosInstance.get<
      ApiResponse<GacListPayload | WebsiteGacRecord[]>
    >("/website-gac/gac", { params });

    const payload = response.data.data;

    let rows: WebsiteGacRecord[] = [];
    let stats: GacStats | null = null;

    if (Array.isArray(payload)) {
      // purana format (sirf array)
      rows = payload;
    } else if (payload && Array.isArray((payload as GacListPayload).list)) {
      rows = (payload as GacListPayload).list;
      stats = (payload as GacListPayload).stats ?? null;
    } else {
      console.error("❌ /website-gac/gac ka response format galat:", payload);
    }

    return {
      data: rows,
      count: response.data.count ?? rows.length,
      stats,
    };
  } catch (error: any) {
    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to fetch Website GAC",
    );
  }
};

// ─── CREATE TRIP BOOKING ─────────────────────────────────

export const createTripBookingApi = async (
  payload: CreateTripBookingPayload,
): Promise<TripBookingRecord> => {
  try {
    const response = await axiosInstance.post<ApiResponse<TripBookingRecord>>(
      "/website-gac/trip-bookings",
      payload,
    );

    console.log("✅ Create Trip Booking:", response.data);

    return response.data.data;
  } catch (error: any) {
    console.error(
      "❌ Create Trip Booking Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to create trip booking",
    );
  }
};

// ─────────────────────────────────────────────
// GET ALL TRIP BOOKINGS
// ─────────────────────────────────────────────

export const getTripBookingsApi = async (
  filters: TripBookingFilters = {},
): Promise<{
  data: TripBookingRecord[];
  count: number;
}> => {
  try {
    const { city, date } = filters;

    const params: Record<string, string> = {};
    if (city && city !== "all") params.city = city;
    if (date && date !== "all") params.date = date;

    const response = await axiosInstance.get<ApiResponse<TripBookingRecord[]>>(
      "/website-gac/trip-bookings",
      { params },
    );

    console.log("✅ Get Trip Bookings:", response.data);

    return {
      data: response.data.data ?? [],
      count: response.data.count ?? response.data.data?.length ?? 0,
    };
  } catch (error: any) {
    console.error(
      "❌ Get Trip Bookings Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to fetch trip bookings",
    );
  }
};

// ─── GET TRIP BOOKING BY ID ─────────────────────────────

export const getTripBookingByIdApi = async (
  id: string | number,
): Promise<TripBookingRecord> => {
  try {
    const response = await axiosInstance.get<ApiResponse<TripBookingRecord>>(
      `/website-gac/trip-bookings/${id}`,
    );

    console.log("✅ Get Trip Booking By Id:", response.data);

    return response.data.data;
  } catch (error: any) {
    console.error(
      "❌ Get Trip Booking By Id Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to fetch trip booking",
    );
  }
};

// ─── MARK TRIP BOOKING AS READ ─────────────────────────────
// (GAC ka manual "mark read" hata diya — ab IVR calls se auto read hota hai)

export const markTripBookingReadApi = async (id: number): Promise<void> => {
  try {
    await axiosInstance.patch(`/website-gac/trip-bookings/${id}/read`);
  } catch (error: any) {
    console.error(
      "❌ Mark Trip Booking Read Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to mark trip booking as read",
    );
  }
};

// ─── UPDATE WEBSITE GAC ACTION ─────────────────────────────

export const updateWebsiteGacActionApi = async (
  id: number,
  action: GacAction,
): Promise<{ id: number; action: GacAction; is_read: number | null }> => {
  try {
    const res = await axiosInstance.patch<
      ApiResponse<{ id: number | string; action: GacAction; is_read: number | null }>
    >(`/website-gac/gac/${id}/action`, { action });

    // keep the original number id (server may return a string)
    return { id, action, is_read: res.data.data?.is_read ?? null };
  } catch (error: any) {
    console.error(
      "❌ Update Website GAC Action Error:",
      error.response?.data || error.message,
    );

    throw new Error(
      error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "Failed to update action",
    );
  }
};

export interface PendingItem {
  id: number; name: string; country_code: string; phone: string; city: string; created_at: string;
}
export interface PendingEnquiries {
  gac: { count: number; items: PendingItem[] };
  gaq: { count: number; items: PendingItem[] };
}
export const getPendingEnquiriesApi = async (): Promise<PendingEnquiries> => {
  const res = await axiosInstance.get<ApiResponse<PendingEnquiries>>("/website-gac/pending");
  return res.data.data;
};
