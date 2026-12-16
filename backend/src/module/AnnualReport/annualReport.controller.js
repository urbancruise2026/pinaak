// E:\Pinnak\PINAK_BACKEND\src\module\AnnualReport\annualReport.controller.js
import { getAnnualReportData } from "./annualReport.model.js";
import {
  getFinancialYearFromQuery,
  formatFinancialYear,
} from "../../utils/financialYear.js";

// get all anual report here this controller
export const getAnnualReport = async (req, res) => {
  try {
    // `year` / `fy` = Financial Year start year (2026 => FY 2026-27)
    const year = getFinancialYearFromQuery(req.query);

    const data = await getAnnualReportData(year);
    

    res.json({
      success: true,
      year,
      financialYear: formatFinancialYear(year),
      ...data
    });

  } catch (error) {
    console.error("❌ Annual Report Controller Error:", error.message);
    res.status(error.statusCode || 500).json({
      success: false,
      message: "Server Error: " + error.message
    });
  }
};
