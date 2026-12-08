import axiosInstance from "@/lib/axioInstance";

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// Backend list response: { data: DsrRecord[], pagination: {...} }
export interface DsrListResponse {
  data: any[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const extractError = (error: any, fallback: string) => {
  const apiError = error.response?.data;
  return new Error(
    apiError?.error ||
      apiError?.message ||
      apiError?.details ||
      error.message ||
      fallback,
  );
};

// ─── CREATE DSR ───────────────────────────────────────────────────────────────
export const createDsrApi = async (dsrData: Record<string, any>) => {
  try {
    const response = await axiosInstance.post<ApiResponse<any>>(
      "/dsr/create",
      dsrData,
    );
    return response.data.data;
  } catch (error: any) {
    console.error("Create DSR Error:", error.response?.data || error.message);
    throw extractError(error, "Failed to create DSR");
  }
};

// ─── UPDATE DSR ───────────────────────────────────────────────────────────────
// Backend route: PUT /dsr/update/:id
export const updateDsrApi = async (
  id: string,
  dsrData: Record<string, any>,
) => {
  try {
    const response = await axiosInstance.put<ApiResponse<any>>(
      `/dsr/update/${id}`,
      dsrData,
    );
    return response.data.data;
  } catch (error: any) {
    console.error("Update DSR Error:", error.response?.data || error.message);
    throw extractError(error, "Failed to update DSR");
  }
};

// ─── GET DSR BY ID ────────────────────────────────────────────────────────────
// NOTE: backend me abhi GET /dsr/:id route nahi hai. Use karne se pehle add karo.
export const getDsrByIdApi = async (id: string) => {
  try {
    const response = await axiosInstance.get<ApiResponse<any>>(`/dsr/${id}`);
    return response.data.data;
  } catch (error: any) {
    console.error(
      "Get DSR By ID Error:",
      error.response?.data || error.message,
    );
    throw extractError(error, "Failed to fetch DSR details");
  }
};

// ─── GET ALL DSR ──────────────────────────────────────────────────────────────
export const getAllDsrApi = async (
  params: Record<string, any>,
): Promise<DsrListResponse> => {
  try {
    const response = await axiosInstance.get<ApiResponse<DsrListResponse>>(
      "/dsr/getAll",
      { params },
    );
    return response.data.data;
  } catch (error: any) {
    console.error("Get All DSR Error:", error.response?.data || error.message);
    throw extractError(error, "Failed to fetch DSR list");
  }
};
