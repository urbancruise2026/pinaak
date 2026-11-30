import { pool } from "../../config/mySqlDB.js";
import { generateUUID } from "../../utils/uuid.js";

export const CALL_TYPES = ["JOB", "COMPANY", "VENDOR", "SERVICES", "OTHER"];
export const ACTIONS = ["PRESALES", "HR", "OTHER"];

const clean = (v) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim());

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
  const [result] = await pool.execute(
    `UPDATE other_enquiries SET
       first_name = ?, last_name = ?, phone = ?, call_type = ?, call_type_other = ?,
       purpose = ?, action = ?, action_other = ?, remarks = ?, updated_by = ?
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
      userId ?? null,
      id,
    ],
  );
  if (result.affectedRows === 0) return null;
  return getOtherEnquiryById(id);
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
  created_by AS createdBy,
  created_at AS createdAt,
  updated_at AS updatedAt
`;

export const getOtherEnquiryById = async (id) => {
  const [rows] = await pool.query(
    `SELECT ${SELECT_FIELDS} FROM other_enquiries WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
};

export const getOtherEnquiries = async ({
  page = 1,
  limit = 50,
  search = "",
  callType = "",
  action = "",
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
  if (month) {
    const y = year ? parseInt(year, 10) : new Date().getFullYear();
    const m = parseInt(month, 10);
    where += ` AND created_at >= ? AND created_at < ?`;
    values.push(new Date(y, m - 1, 1), new Date(y, m, 1));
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
    enquiries: rows,
    total,
    page: pageNumber,
    totalPages: Math.ceil(total / limitNumber),
  };
};