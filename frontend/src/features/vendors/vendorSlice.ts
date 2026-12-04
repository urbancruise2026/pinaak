import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";

import {
  createVendorAPI,
  deleteVendorAPI,
  getAllVendorsAPI,
  getAllAccessCitiesAPI,
  getVendorByIdAPI,
  updateVendorAPI,
  updateVendorStatusAPI,
  updateVendorVerificationAPI,
  getRegionByStateIdAPI,
  getVendorsMissingFieldsAPI,
  getVendorMissingFieldsAPI,
  type CityResponse,
  type VendorResponse,
  type VendorStatus,
  type VendorUpdateData,
  type VendorVerification,
  type StateRegionResponse,
  type MissingFieldsSummary,
  type VendorMissingFields,
} from "./vendorApi";

import type { VendorFormData } from "./components/vendorComponents/types";

/* ═══════════════════════════════════════
   THUNKS
═══════════════════════════════════════ */

export const createVendorThunk = createAsyncThunk<
  VendorResponse,
  VendorFormData,
  { rejectValue: string }
>("vendor/createVendor", async (vendorData, { rejectWithValue }) => {
  try {
    return await createVendorAPI(vendorData);
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to create vendor");
  }
});

export const getVendorByIdThunk = createAsyncThunk<
  VendorResponse | null,
  number,
  { rejectValue: string }
>("vendor/getVendorById", async (id, { rejectWithValue }) => {
  try {
    return await getVendorByIdAPI(id);
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to fetch vendor");
  }
});

export const updateVendorThunk = createAsyncThunk<
  VendorResponse,
  {
    id: number;
    vendorData: VendorUpdateData;
  },
  { rejectValue: string }
>(
  "vendor/updateVendor",
  async ({ id, vendorData }, { rejectWithValue, dispatch }) => {
    try {
      const response = await updateVendorAPI(id, vendorData);

      // Save ke baad vendor dobara fetch karo, taaki nayi garages ki `id`
      // aur bank details state me aa jayein. Nahi to dobara save karne par
      // nayi garages (bina id) duplicate ho jayengi.
      await dispatch(getVendorByIdThunk(id));

      return response;
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update vendor");
    }
  },
);

export const getVendorsThunk = createAsyncThunk<
  VendorResponse[],
  void,
  { rejectValue: string }
>("vendor/getVendors", async (_, { rejectWithValue }) => {
  try {
    return await getAllVendorsAPI();
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to fetch vendors");
  }
});

export const updateVendorStatusThunk = createAsyncThunk<
  { id: number; status: VendorStatus },
  { id: number; status: VendorStatus },
  { rejectValue: string }
>("vendor/updateStatus", async ({ id, status }, { rejectWithValue }) => {
  try {
    return await updateVendorStatusAPI(id, status);
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to update status");
  }
});

export const updateVendorVerificationThunk = createAsyncThunk<
  { id: number; verification: VendorVerification },
  { id: number; verification: VendorVerification },
  { rejectValue: string }
>(
  "vendor/updateVerification",
  async ({ id, verification }, { rejectWithValue }) => {
    try {
      return await updateVendorVerificationAPI(id, verification);
    } catch (error: any) {
      return rejectWithValue(error.message || "Failed to update verification");
    }
  },
);

export const deleteVendorThunk = createAsyncThunk<
  number,
  number,
  { rejectValue: string }
>("vendor/delete", async (id, { rejectWithValue }) => {
  try {
    return await deleteVendorAPI(id);
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to delete vendor");
  }
});

export const getAllAccessCitiesThunk = createAsyncThunk<
  CityResponse[],
  void,
  { rejectValue: string }
>("vendor/getAllAccessCities", async (_, { rejectWithValue }) => {
  try {
    return await getAllAccessCitiesAPI();
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to fetch cities");
  }
});

export const getRegionByStateIdThunk = createAsyncThunk<
  StateRegionResponse | null,
  number,
  { rejectValue: string }
>("vendor/getRegionByStateId", async (stateId, { rejectWithValue }) => {
  try {
    return await getRegionByStateIdAPI(stateId);
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to fetch region for state");
  }
});

// saare vendors ke missing (null / empty) fields
// dispatch(getVendorsMissingFieldsThunk(true)) => sirf incomplete vendors
export const getVendorsMissingFieldsThunk = createAsyncThunk<
  {
    totalVendors: number;
    summary: MissingFieldsSummary;
    vendors: VendorMissingFields[];
  },
  boolean | void,
  { rejectValue: string }
>("vendor/getMissingFields", async (onlyIncomplete, { rejectWithValue }) => {
  try {
    return await getVendorsMissingFieldsAPI(Boolean(onlyIncomplete));
  } catch (error: any) {
    return rejectWithValue(error.message || "Failed to fetch missing fields");
  }
});

// ek vendor ke missing fields
export const getVendorMissingFieldsThunk = createAsyncThunk<
  VendorMissingFields | null,
  number,
  { rejectValue: string }
>("vendor/getVendorMissingFields", async (id, { rejectWithValue }) => {
  try {
    return await getVendorMissingFieldsAPI(id);
  } catch (error: any) {
    return rejectWithValue(
      error.message || "Failed to fetch vendor missing fields",
    );
  }
});

/* ═══════════════════════════════════════
   STATE
═══════════════════════════════════════ */

interface VendorState {
  vendors: VendorResponse[];

  cities: CityResponse[];
  citiesLoading: boolean;

  currentVendor: VendorResponse | null;
  selectedVendor: VendorResponse | null;
  loading: boolean;
  error: string | null;
  successMessage: string | null;
  isSuccess: boolean;
  vendorId: number | null;

  stateRegion: StateRegionResponse | null;
  stateRegionLoading: boolean;

  // missing fields (saare vendors)
  missingFields: VendorMissingFields[];
  missingSummary: MissingFieldsSummary;
  missingTotalVendors: number;
  missingFieldsLoading: boolean;

  // missing fields (ek vendor)
  vendorMissing: VendorMissingFields | null;
  vendorMissingLoading: boolean;
}

const initialState: VendorState = {
  vendors: [],

  cities: [],
  citiesLoading: false,

  currentVendor: null,
  selectedVendor: null,
  loading: false,
  error: null,
  successMessage: null,
  isSuccess: false,
  vendorId: null,

  stateRegion: null,
  stateRegionLoading: false,

  missingFields: [],
  missingSummary: {},
  missingTotalVendors: 0,
  missingFieldsLoading: false,

  vendorMissing: null,
  vendorMissingLoading: false,
};

// vendors list (table) me dikhne wale fields, jo update hone par list me bhi badlenge
const LIST_FIELDS = [
  "name",
  "email",
  "phone",
  "shortName",
  "region",
  "vendorCategory",
] as const;

/* ═══════════════════════════════════════
   SLICE
═══════════════════════════════════════ */

const vendorSlice = createSlice({
  name: "vendor",

  initialState,

  reducers: {
    resetSuccess: (state) => {
      state.successMessage = null;
      state.isSuccess = false;
    },

    clearError: (state) => {
      state.error = null;
    },

    setCurrentVendor: (state, action: PayloadAction<VendorResponse | null>) => {
      state.currentVendor = action.payload;
    },

    clearSelectedVendor: (state) => {
      state.selectedVendor = null;
    },

    clearStateRegion: (state) => {
      state.stateRegion = null;
      state.stateRegionLoading = false;
    },

    clearMissingFields: (state) => {
      state.missingFields = [];
      state.missingSummary = {};
      state.missingTotalVendors = 0;
      state.missingFieldsLoading = false;
      state.vendorMissing = null;
      state.vendorMissingLoading = false;
    },

    clearVendorState: (state) => {
      state.vendors = [];
      state.cities = [];
      state.citiesLoading = false;
      state.currentVendor = null;
      state.selectedVendor = null;
      state.loading = false;
      state.error = null;
      state.successMessage = null;
      state.isSuccess = false;
      state.vendorId = null;
      state.stateRegion = null;
      state.stateRegionLoading = false;
      state.missingFields = [];
      state.missingSummary = {};
      state.missingTotalVendors = 0;
      state.missingFieldsLoading = false;
      state.vendorMissing = null;
      state.vendorMissingLoading = false;
    },
  },

  extraReducers: (builder) => {
    builder

      // ═══════════════════════════════════════
      // CREATE VENDOR
      // ═══════════════════════════════════════

      .addCase(createVendorThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
        state.isSuccess = false;
      })

      .addCase(createVendorThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.currentVendor = action.payload;
        state.selectedVendor = action.payload;
        state.vendorId = action.payload?.id ?? null;
        state.successMessage =
          action.payload?.message || "Vendor created successfully";
        state.isSuccess = true;
      })

      .addCase(createVendorThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Failed to create vendor";
        state.isSuccess = false;
      })

      // ═══════════════════════════════════════
      // UPDATE VENDOR
      // ═══════════════════════════════════════

      .addCase(updateVendorThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.successMessage = null;
        state.isSuccess = false;
      })

      .addCase(updateVendorThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.successMessage = "Vendor updated successfully";
        state.isSuccess = true;

        // list ki row me sirf wahi fields badlo jo form se bheje gaye
        // (currentVendor / selectedVendor getVendorByIdThunk se refresh ho jate hain)
        const { id, vendorData } = action.meta.arg;
        const row = state.vendors.find((x: any) => x.id === id) as any;
        if (row) {
          LIST_FIELDS.forEach((key) => {
            const value = (vendorData as any)[key];
            if (value !== undefined) row[key] = value;
          });
        }
      })

      .addCase(updateVendorThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Failed to update vendor";
        state.isSuccess = false;
      })

      // ═══════════════════════════════════════
      // GET ALL VENDORS
      // ═══════════════════════════════════════

      .addCase(getVendorsThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })

      .addCase(getVendorsThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.vendors = action.payload;
        state.error = null;
      })

      .addCase(getVendorsThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Failed to fetch vendors";
      })

      // ═══════════════════════════════════════
      // GET VENDOR BY ID
      // ═══════════════════════════════════════

      .addCase(getVendorByIdThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })

      .addCase(getVendorByIdThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.currentVendor = action.payload;
        state.selectedVendor = action.payload;
        state.vendorId = action.payload?.id ?? null;
        state.error = null;
      })

      .addCase(getVendorByIdThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Failed to fetch vendor";
      })

      // ═══════════════════════════════════════
      // UPDATE VENDOR STATUS
      // ═══════════════════════════════════════

      .addCase(updateVendorStatusThunk.pending, (state) => {
        state.error = null;
        state.successMessage = null;
      })

      .addCase(updateVendorStatusThunk.fulfilled, (state, action) => {
        const vendor = state.vendors.find(
          (x: any) => x.id === action.payload.id,
        );
        if (vendor) (vendor as any).status = action.payload.status;

        state.successMessage = `Vendor marked ${action.payload.status}`;
        state.isSuccess = true;
      })

      .addCase(updateVendorStatusThunk.rejected, (state, action) => {
        state.error = action.payload || "Failed to update status";
        state.isSuccess = false;
      })

      // ═══════════════════════════════════════
      // UPDATE VENDOR VERIFICATION
      // ═══════════════════════════════════════

      .addCase(updateVendorVerificationThunk.pending, (state) => {
        state.error = null;
        state.successMessage = null;
      })

      .addCase(updateVendorVerificationThunk.fulfilled, (state, action) => {
        const vendor = state.vendors.find(
          (x: any) => x.id === action.payload.id,
        );
        if (vendor) (vendor as any).verification = action.payload.verification;

        state.successMessage = `Verification marked ${action.payload.verification}`;
        state.isSuccess = true;
      })

      .addCase(updateVendorVerificationThunk.rejected, (state, action) => {
        state.error = action.payload || "Failed to update verification";
        state.isSuccess = false;
      })

      // ═══════════════════════════════════════
      // DELETE VENDOR
      // ═══════════════════════════════════════

      .addCase(deleteVendorThunk.pending, (state) => {
        state.error = null;
        state.successMessage = null;
      })

      .addCase(deleteVendorThunk.fulfilled, (state, action) => {
        state.vendors = state.vendors.filter(
          (x: any) => x.id !== action.payload,
        );

        if (state.selectedVendor?.id === action.payload) {
          state.selectedVendor = null;
        }
        if (state.currentVendor?.id === action.payload) {
          state.currentVendor = null;
        }

        // missing-fields list se bhi hata do
        state.missingFields = state.missingFields.filter(
          (x) => x.vendorId !== action.payload,
        );

        state.successMessage = "Vendor deleted successfully";
        state.isSuccess = true;
      })

      .addCase(deleteVendorThunk.rejected, (state, action) => {
        state.error = action.payload || "Failed to delete vendor";
        state.isSuccess = false;
      })

      // ═══════════════════════════════════════
      // GET ALL ACCESS CITIES
      // ═══════════════════════════════════════

      .addCase(getAllAccessCitiesThunk.pending, (state) => {
        state.citiesLoading = true;
        state.error = null;
      })

      .addCase(getAllAccessCitiesThunk.fulfilled, (state, action) => {
        state.citiesLoading = false;
        state.cities = action.payload;
        state.error = null;
      })

      .addCase(getAllAccessCitiesThunk.rejected, (state, action) => {
        state.citiesLoading = false;
        state.error = action.payload || "Failed to fetch cities";
      })

      // ═══════════════════════════════════════
      // GET REGION BY STATE ID
      // ═══════════════════════════════════════

      .addCase(getRegionByStateIdThunk.pending, (state) => {
        state.stateRegionLoading = true;
        state.error = null;
      })

      .addCase(getRegionByStateIdThunk.fulfilled, (state, action) => {
        state.stateRegionLoading = false;
        state.stateRegion = action.payload;
        state.error = null;
      })

      .addCase(getRegionByStateIdThunk.rejected, (state, action) => {
        state.stateRegionLoading = false;
        state.stateRegion = null;
        state.error = action.payload || "Failed to fetch region for state";
      })

      // ═══════════════════════════════════════
      // MISSING FIELDS (saare vendors)
      // ═══════════════════════════════════════

      .addCase(getVendorsMissingFieldsThunk.pending, (state) => {
        state.missingFieldsLoading = true;
        state.error = null;
      })

      .addCase(getVendorsMissingFieldsThunk.fulfilled, (state, action) => {
        state.missingFieldsLoading = false;
        state.missingFields = action.payload.vendors;
        state.missingSummary = action.payload.summary;
        state.missingTotalVendors = action.payload.totalVendors;
      })

      .addCase(getVendorsMissingFieldsThunk.rejected, (state, action) => {
        state.missingFieldsLoading = false;
        state.error = action.payload || "Failed to fetch missing fields";
      })

      // ═══════════════════════════════════════
      // MISSING FIELDS (ek vendor)
      // ═══════════════════════════════════════

      .addCase(getVendorMissingFieldsThunk.pending, (state) => {
        state.vendorMissingLoading = true;
        state.error = null;
      })

      .addCase(getVendorMissingFieldsThunk.fulfilled, (state, action) => {
        state.vendorMissingLoading = false;
        state.vendorMissing = action.payload;
      })

      .addCase(getVendorMissingFieldsThunk.rejected, (state, action) => {
        state.vendorMissingLoading = false;
        state.error = action.payload || "Failed to fetch vendor missing fields";
      });
  },
});

export const {
  resetSuccess,
  clearError,
  setCurrentVendor,
  clearSelectedVendor,
  clearStateRegion,
  clearMissingFields,
  clearVendorState,
} = vendorSlice.actions;

export default vendorSlice.reducer;
