import { pool } from "../../config/mySqlDB.js";
import { generateUUID } from "../../utils/uuid.js";
import { fyMonthWhere, resolveFinancialYear } from "../../utils/financialYear.js";

export const CALL_TYPES = ["JOB", "COMPANY", "VENDOR", "SERVICES", "OTHER"];
export const ACTIONS = ["PRESALES", "HR", "OTHER"];
export const STATUSES = ["PENDING", "COMPLETED"];

const clean = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());

// Normalises the vehicles array and returns a JSON string (or null if empty)
const cleanVehicles = (list) => {
  if (!Array.isArray(list)) return null;
  const out = list
    .map((v) => ({
      vehicleType: clean(v?.vehicleType),
      vehicleNumber: clean(v?.vehicleNumber),
      seats: clean(v?.seats),
    }))
    .filter((v) => v.vehicleType || v.vehicleNumber || v.seats);
  return out.length ? JSON.stringify(out) : null;
};

// MySQL returns JSON columns already parsed; MariaDB returns a string
const parseRow = (row) => {
  if (!row) return row;
  let vehicles = row.vehicles;
  if (typeof vehicles === "string") {
    try {
      vehicles = JSON.parse(vehicles);
    } catch {
      vehicles = [];
    }
  }
  return { ...row, vehicles: vehicles ?? [] };
};

const SELECT_FIELDS = `
  id, uuid,
  first_name AS firstName,
  last_name AS lastName,
  CONCAT_WS(' ', first_name, last_name) AS fullName,
  phone,
  call_type AS callType,
  call_type_other AS callTypeOther,
  purpose,
  action,
  action_other AS actionOther,
  remarks,
  travel_company_name AS travelCompanyName,
  address,
  vendor_name AS vendorName,
  vendor_contact_no AS vendorContactNo,
  vehicle_details AS vehicles,
  tech_stack AS techStack,
  job_role AS jobRole,
  company_name AS companyName,
  company_address AS companyAddress,
  company_other_info AS companyOtherInfo,
  client_name AS clientName,
  ta_name AS taName,
  ba_name AS baName,
  booking_id AS bookingId,
  DATE_FORMAT(trip_date, '%Y-%m-%d') AS tripDate,
  itinerary,
  issues,
  status,
  completed_at AS completedAt,
  completed_by AS completedBy,
  created_by AS createdBy,
  created_at AS createdAt,
  updated_at AS updatedAt
`;

export const getOtherEnquiryById = async (id) => {
  const [rows] = await pool.query(
    `SELECT ${SELECT_FIELDS} FROM other_enquiries WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ? parseRow(rows[0]) : null;
};

export const insertOtherEnquiry = async (data, userId) => {
  const uuid = generateUUID();
  const [result] = await pool.execute(
    `INSERT INTO other_enquiries
      (uuid, first_name, last_name, phone, call_type, call_type_other,
       purpose, action, action_other, remarks, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuid,
      clean(data.firstName),
      clean(data.lastName),
      clean(data.phone),
      data.callType,
      data.callType === "OTHER" ? clean(data.callTypeOther) : null,
      clean(data.purpose),
      data.action,
      data.action === "OTHER" ? clean(data.actionOther) : null,
      clean(data.remarks),
      userId ?? null,
    ],
  );
  return getOtherEnquiryById(result.insertId);
};

export const updateOtherEnquiry = async (id, data, userId) => {
  const isVendor = data.callType === "VENDOR";
  const isServices = data.callType === "SERVICES";
  const isJob = data.callType === "JOB";
  const isCompany = data.callType === "COMPANY";

  // only keep the fields that belong to the selected call type
  const only = (flag, value) => (flag ? clean(value) : null);

  const [result] = await pool.execute(
    `UPDATE other_enquiries SET
       first_name = ?, last_name = ?, phone = ?, call_type = ?, call_type_other = ?,
       purpose = ?, action = ?, action_other = ?, remarks = ?,
       travel_company_name = ?, address = ?, vendor_name = ?, vendor_contact_no = ?,
       vehicle_details = ?,
       tech_stack = ?, job_role = ?,
       company_name = ?, company_address = ?, company_other_info = ?,
       client_name = ?, ta_name = ?, ba_name = ?, booking_id = ?,
       trip_date = ?, itinerary = ?, issues = ?,
       updated_by = ?
     WHERE id = ?`,
    [
      clean(data.firstName),
      clean(data.lastName),
      clean(data.phone),
      data.callType,
      data.callType === "OTHER" ? clean(data.callTypeOther) : null,
      clean(data.purpose),
      data.action,
      data.action === "OTHER" ? clean(data.actionOther) : null,
      clean(data.remarks),
      // VENDOR
      only(isVendor, data.travelCompanyName),
      only(isVendor, data.address),
      only(isVendor, data.vendorName),
      only(isVendor, data.vendorContactNo),
      isVendor ? cleanVehicles(data.vehicles) : null,
      // JOB
      only(isJob, data.techStack),
      only(isJob, data.jobRole),
      // COMPANY
      only(isCompany, data.companyName),
      only(isCompany, data.companyAddress),
      only(isCompany, data.companyOtherInfo),
      // SERVICES
      only(isServices, data.clientName),
      only(isServices, data.taName),
      only(isServices, data.baName),
      only(isServices, data.bookingId),
      only(isServices, data.tripDate),
      only(isServices, data.itinerary),
      only(isServices, data.issues),
      userId ?? null,
      id,
    ],
  );
  if (result.affectedRows === 0) return null;
  return getOtherEnquiryById(id);
};

export const markOtherEnquiryComplete = async (id, userId) => {
  const [result] = await pool.execute(
    `UPDATE other_enquiries
        SET status = 'COMPLETED', completed_at = NOW(), completed_by = ?, updated_by = ?
      WHERE id = ? AND status <> 'COMPLETED'`,
    [userId ?? null, userId ?? null, id],
  );
  // affectedRows 0 = not found OR already completed; getById tells them apart
  return {
    updated: result.affectedRows > 0,
    enquiry: await getOtherEnquiryById(id),
  };
};

export const getOtherEnquiries = async ({
  page = 1,
  limit = 50,
  search = "",
  callType = "",
  action = "",
  status = "",
  month = null,
  year = null,
}) => {
  const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
  const limitNumber = Math.min(parseInt(limit, 10) || 50, 200);
  const offset = (pageNumber - 1) * limitNumber;

  let where = "WHERE 1=1";
  const values = [];

  if (search && search.trim()) {
    const like = `%${search.trim()}%`;
    where += ` AND (CONCAT_WS(' ', first_name, last_name) LIKE ? OR phone LIKE ? OR purpose LIKE ?)`;
    values.push(like, like, like);
  }
  if (callType && CALL_TYPES.includes(callType.toUpperCase())) {
    where += ` AND call_type = ?`;
    values.push(callType.toUpperCase());
  }
  if (action && ACTIONS.includes(action.toUpperCase())) {
    where += ` AND action = ?`;
    values.push(action.toUpperCase());
  }
  if (status && STATUSES.includes(status.toUpperCase())) {
    where += ` AND status = ?`;
    values.push(status.toUpperCase());
  }
  if (month) {
    // year = Financial Year start year; month 1-12 inside that FY
    const fy = resolveFinancialYear(year);
    const f = fyMonthWhere("created_at", fy, parseInt(month, 10));
    where += ` AND ${f.clause}`;
    values.push(...f.params);
  }

  const [[rows], [countRows]] = await Promise.all([
    pool.query(
      `SELECT ${SELECT_FIELDS} FROM other_enquiries ${where}
       ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...values, limitNumber, offset],
    ),
    pool.query(`SELECT COUNT(*) AS total FROM other_enquiries ${where}`, values),
  ]);

  const total = parseInt(countRows[0].total, 10);
  return {
    enquiries: rows.map(parseRow),
    total,
    page: pageNumber,
    totalPages: Math.ceil(total / limitNumber),
  };
};