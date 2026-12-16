import { getMonthlyEnquiry } from "./hoursreport.model.js";
import {
  getFinancialYearFromQuery,
  formatFinancialYear,
} from "../../utils/financialYear.js";

export const monthlyEnquiryReport = async (req, res) => {
  try {
    // `year` / `fy` = Financial Year start year (2026 => FY 2026-27)
    const year = getFinancialYearFromQuery(req.query);

  
    const data = await getMonthlyEnquiry(year);
    

    res.json({
      success: true,
      year,
      financialYear: formatFinancialYear(year),
      data: data || []
    });

  } catch (error) {
    console.error("❌ Report Controller Error:", error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      message: "Server Error: " + error.message
    });
  }
};