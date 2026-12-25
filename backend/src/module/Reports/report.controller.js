import {
  getAgingReport,
  getLeadCountByDateForYear,
  getLongWeekendReport,
  getMonthlyDateWiseStatusReport,
  getMonthlyEnquiry,
  getMonthlyReportTwo,
  getMonthlyStatusWiseReport,
  getPreSalesLeadAssignmentReport,
  getTimeEnquiryReport,
  getWebsiteToLeadAgingReport,
} from "./report.model.js";
import {
  formatFinancialYear,
  getFinancialYearFromQuery,
  resolveFyMonth,
} from "../../utils/financialYear.js";
import { ApiResponse } from "../../utils/ApiResponse.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { hrmsPool } from "../../config/mySqlDB.js";
import { getCityIdsByZoneIds } from "./report.service.js";
import { findZoneCityRegion } from "../Assign/assign.service.js";

export const monthlyEnquiryReport = asyncHandler(async (req, res) => {
  // `year` / `fy` = Financial Year start year; omitted => all years
  const year = getFinancialYearFromQuery(req.query, { defaultToCurrent: false });

  const { cityIds: scopedCityIds } = await findZoneCityRegion(req);

  const cityIds =
    scopedCityIds?.length > 0 ? scopedCityIds : req.user?.city_ids || [];

  const data = await getMonthlyEnquiry(year, cityIds);
  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        {
          year: year ?? "all",
          financialYear: year ? formatFinancialYear(year) : "all",
          data: data || [],
        },
        "Monthly enquiry report fetched successfully",
      ),
    );
});

export const getLeadCountByAdviserForMonthController = asyncHandler(
  async (req, res) => {
    // year = Financial Year start year; month 1-12 (Jan-Mar fall in FY year + 1)
    const fyMonth = resolveFyMonth(req.query.month, req.query.year ?? req.query.fy);

    const { cityIds } = await findZoneCityRegion(req);

    const data = await getPreSalesLeadAssignmentReport(
      cityIds,
      fyMonth.month,
      fyMonth.calendarYear,
    );

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          {
            ...data,
            year: fyMonth.financialYear, // FY start year (API contract)
            calendarYear: data.year,
            financialYear: formatFinancialYear(fyMonth.financialYear),
          },
          "Success",
        ),
      );
  },
);

export const getMonthlyStatusWiseReportController = asyncHandler(
  async (req, res) => {
    const fyMonth = resolveFyMonth(req.query.month, req.query.year ?? req.query.fy);

    const { advisorId: scopeAdvisorId = null, cityIds = [] } =
      await findZoneCityRegion(req);

    const result = await getMonthlyStatusWiseReport(
  cityIds,
  fyMonth.month,
  fyMonth.calendarYear,
  scopeAdvisorId,
  req.query.includeInactive === "true",
);
    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          {
            ...result,
            year: fyMonth.financialYear, // FY start year (API contract)
            calendarYear: result.year,
            financialYear: formatFinancialYear(fyMonth.financialYear),
          },
          "Success",
        ),
      );
  },
);

export const timeEnquiryReport = async (req, res) => {
  try {
    const year = getFinancialYearFromQuery(req.query);

    const data = await getTimeEnquiryReport(year);

    res.json({
      success: true,
      year,
      financialYear: formatFinancialYear(year),
      data: data || [],
    });
  } catch (error) {
    console.error("❌ Time Enquiry Controller Error:", error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      message: "Server Error: " + error.message,
    });
  }
};

export const getMonthlyDateWiseStatusReportController = asyncHandler(
  async (req, res) => {
    const fyMonth = resolveFyMonth(req.query.month, req.query.year ?? req.query.fy);

    const { cityIds } = await findZoneCityRegion(req);

    const result = await getMonthlyDateWiseStatusReport(
      cityIds,
      fyMonth.month,
      fyMonth.calendarYear,
    );

    return res.status(200).json({
      success: true,
      year: fyMonth.financialYear, // FY start year (API contract)
      financialYear: formatFinancialYear(fyMonth.financialYear),
      data: result,
    });
  },
);

export const longWeekendReport = asyncHandler(async (req, res) => {
  const year = getFinancialYearFromQuery(req.query);
  const { cityIds } = await findZoneCityRegion(req);

  const data = await getLongWeekendReport(year, cityIds);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { year, financialYear: formatFinancialYear(year), data: data || [] },
        "Long weekend report fetched successfully",
      ),
    );
});

export const monthlyreporttwo = asyncHandler(async (req, res) => {
  // `year` / `fy` = Financial Year start year; omitted => all years
  const year = getFinancialYearFromQuery(req.query, { defaultToCurrent: false });

  const { cityIds } = await findZoneCityRegion(req);

  const data = await getMonthlyReportTwo(year, cityIds);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        {
          year: year ?? "all",
          financialYear: year ? formatFinancialYear(year) : "all",
          data: data || [],
        },
        "Monthly report two fetched successfully",
      ),
    );
});

export const getAgingReportController = asyncHandler(async (req, res) => {
  const year = getFinancialYearFromQuery(req.query);

  const { cityIds: scopedCityIds } = await findZoneCityRegion(req);

  const cityIds =
    scopedCityIds?.length > 0 ? scopedCityIds : req.user?.city_ids || [];

  const data = await getAgingReport(year, cityIds);

  return res
    .status(200)
    .json(
      new ApiResponse(200, data || [], "Aging report fetched successfully"),
    );
});

export const getWebsiteToLeadAgingReportController = asyncHandler(
  async (req, res) => {
    const year = getFinancialYearFromQuery(req.query);

    const { cityIds: scopedCityIds } = await findZoneCityRegion(req);

    const cityIds =
      scopedCityIds?.length > 0 ? scopedCityIds : req.user?.city_ids || [];

    const data = await getWebsiteToLeadAgingReport(year, cityIds);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          data || [],
          "Website to Lead aging report fetched successfully",
        ),
      );
  },
);
