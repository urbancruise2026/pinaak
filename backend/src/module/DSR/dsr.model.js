import { pool } from "../../config/mySqlDB.js";
import { ApiError } from "../../utils/ApiError.js";

// ---------- helpers ----------
const toNum = (v) => {
  if (v === "" || v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
};

const toIntOrNull = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
};

const toStr = (v) => {
  if (v === "" || v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const toDate = (v) => toStr(v); // "YYYY-MM-DD" ya null

// customer_amount / vendor_amount JSON string bhi ho sakta hai, array bhi
const parseArray = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

// Payment rows ko dsr_payments ke format me convert karo
const buildPaymentRows = (dsrId, type, list) => {
  const p = type === "customer" ? "customer" : "vendor";
  return (
    list
      .map((r) => ({
        date: toDate(r[`${p}PaymentDate`]),
        ucBank: toStr(r[`${p}UcBankName`]),
        bank: toStr(r[`${p}BankName`]),
        txn: toStr(r[`${p}TransactionId`]),
        booking: toNum(r[`${p}BookingAmount`]),
        other: toNum(r[`${p}OtherAmount`]),
        remarks: toStr(r[`${p}PaymentRemarks`]),
        enteredBy: toStr(r[`${p}EnteredBy`]),
      }))
      // bilkul khaali row skip karo
      .filter((r) => r.date || r.txn || r.booking || r.other)
      .map((r) => [
        dsrId,
        type,
        r.date,
        r.ucBank,
        r.bank,
        r.txn,
        r.booking,
        r.other,
        r.remarks,
        r.enteredBy,
      ])
  );
};

// ---------- existing check ----------
export const getDsrByLeadId = async (leadId) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id FROM dsr WHERE lead_id = ? LIMIT 1`,
      [leadId],
    );
    return rows[0] ?? null;
  } catch (error) {
    console.error("getDsrByLeadId error:", error);
    throw error;
  }
};

// ---------- create ----------
export const createDsrModel = async (payload) => {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // 1. dsr (core)
    const [dsrRes] = await conn.execute(
      `INSERT INTO dsr
        (lead_id, customer_id, advisor_id, dsr_date, full_name, company_name,
         booking_id, trip_start_date, trip_end_date, trip_days,
         pickup_point, itinerary_point, drop_point, pickup_pax, quote_occasion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.leadId,
        payload.customerId,
        payload.advisorId ?? null,
        toDate(payload.dsrDate),
        toStr(payload.fullName),
        toStr(payload.companyName),
        toStr(payload.bookingId),
        toDate(payload.tripStartDate),
        toDate(payload.tripEndDate),
        toIntOrNull(payload.tripDays) ?? 0,
        toStr(payload.pickupPoint),
        toStr(payload.itineraryPoint),
        toStr(payload.dropPoint),
        toIntOrNull(payload.pickupPax),
        toStr(payload.quoteOccasion),
      ],
    );
    const dsrId = dsrRes.insertId;

    // 2. vehicle
    const [vehRes] = await conn.execute(
      `INSERT INTO dsr_vehicles
        (dsr_id, vehicle_type, category, vehicle_no, driver_name, vendor_name)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        dsrId,
        toStr(payload.dsrVehicles),
        toStr(payload.dsrCategory),
        toStr(payload.vehNo),
        toStr(payload.vehicleDriver),
        toStr(payload.vehicleVendorName),
      ],
    );
    const vehicleId = vehRes.insertId;

    // 3. vendor billing
    await conn.execute(
      `INSERT INTO dsr_vendor_billing
        (dsr_vehicle_id, vendor_rate, gst_amt, toll, park_tax,
         customer_to_vendor, outstanding, payment_amount, balance_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vehicleId,
        toNum(payload.vendorRate),
        toNum(payload.vendorGstAmt),
        toNum(payload.vendorToll),
        toNum(payload.vendorParkTax),
        toNum(payload.customerToVendor),
        toNum(payload.vendorOutstanding),
        toNum(payload.vendorPaymentAmount),
        toNum(payload.vendorBalanceAmount),
      ],
    );

    // 4. customer quote
    await conn.execute(
      `INSERT INTO dsr_quotes
        (dsr_id, customer_rate, toll, park_tax, gst_amt, total, tds, remaining_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dsrId,
        toNum(payload.quoteCustomerRate),
        toNum(payload.quoteCustomerToll),
        toNum(payload.quoteParkTax),
        toNum(payload.quoteGstAmt),
        toNum(payload.quoteTotal),
        toNum(payload.quoteTds),
        toNum(payload.quoteRemainingAmount),
      ],
    );

    // 5. TA
    await conn.execute(
      `INSERT INTO dsr_ta (dsr_id, payment_status, rate, pay, balance_amount)
       VALUES (?, ?, ?, ?, ?)`,
      [
        dsrId,
        toStr(payload.taPaymentStatus),
        toNum(payload.taRate),
        toNum(payload.taPay),
        toNum(payload.taBalanceAmount),
      ],
    );

    // 6. UC
    await conn.execute(
      `INSERT INTO dsr_uc
        (dsr_id, payment_status, final_balance, before_amount, final_amount, gst)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        dsrId,
        toStr(payload.ucPaymentStatus),
        toNum(payload.ucFinalBalance),
        toNum(payload.ucBeforeAmount),
        toNum(payload.ucFinalAmount),
        toNum(payload.ucGst),
      ],
    );

    // 7. remarks
    await conn.execute(
      `INSERT INTO dsr_remarks
        (dsr_id, remarks_ts, remarks_mis, remarks_by_accounts, refund_cancel_share)
       VALUES (?, ?, ?, ?, ?)`,
      [
        dsrId,
        toStr(payload.remarksTS),
        toStr(payload.remarksMIS),
        toStr(payload.remarksByAccounts),
        toStr(payload.refundCancelShare),
      ],
    );

    // 8. feedback
    await conn.execute(
      `INSERT INTO dsr_feedback
        (dsr_id, feedback_by_ofcs, feedback_by_customer, google_rating, mobile_app_rating)
       VALUES (?, ?, ?, ?, ?)`,
      [
        dsrId,
        toStr(payload.feedbackByOfcs),
        toStr(payload.feedbackByCustomer),
        toIntOrNull(payload.googleRating),
        toIntOrNull(payload.mobileAppRating),
      ],
    );

    // 9. payments (customer + vendor)
    const paymentRows = [
      ...buildPaymentRows(
        dsrId,
        "customer",
        parseArray(payload.customer_amount),
      ),
      ...buildPaymentRows(dsrId, "vendor", parseArray(payload.vendor_amount)),
    ];

    if (paymentRows.length > 0) {
      await conn.query(
        `INSERT INTO dsr_payments
          (dsr_id, payment_type, payment_date, uc_bank_name, bank_name,
           transaction_id, booking_amount, other_amount, remarks, entered_by)
         VALUES ?`,
        [paymentRows],
      );
    }

    await conn.commit();

    return {
      id: dsrId,
      leadId: payload.leadId,
      bookingId: payload.bookingId ?? null,
      vehicleId,
      paymentsInserted: paymentRows.length,
    };
  } catch (error) {
    await conn.rollback();
    console.error("createDsrModel error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      throw new ApiError(409, "DSR with this booking ID already exists");
    }
    throw error;
  } finally {
    conn.release();
  }
};

// ---------- get all (list + search + pagination) ----------
// Response shape create payload jaisa hi rakha hai (camelCase),
// customer_amount / vendor_amount ab real arrays hain.
const mapPayment = (r) => {
  const p = r.payment_type; // "customer" | "vendor"
  return {
    [`${p}PaymentDate`]: r.payment_date,
    [`${p}UcBankName`]: r.uc_bank_name ?? "",
    [`${p}BankName`]: r.bank_name ?? "",
    [`${p}TransactionId`]: r.transaction_id ?? "",
    [`${p}BookingAmount`]: r.booking_amount,
    [`${p}OtherAmount`]: r.other_amount,
    [`${p}PaymentRemarks`]: r.remarks ?? "",
    [`${p}EnteredBy`]: r.entered_by ?? "",
  };
};

export const getAllDsrModel = async ({
  page = 1,
  limit = 10,
  search = "",
  dateFrom,
  dateTo,
} = {}) => {
  try {
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const offset = (pageNum - 1) * limitNum;

    const where = [];
    const params = [];

    if (search && String(search).trim()) {
      const like = `%${String(search).trim()}%`;
      where.push(
        `(d.booking_id LIKE ? OR d.full_name LIKE ? OR d.company_name LIKE ? OR v.vehicle_no LIKE ?)`,
      );
      params.push(like, like, like, like);
    }
    if (dateFrom) {
      where.push(`d.dsr_date >= ?`);
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push(`d.dsr_date <= ?`);
      params.push(dateTo);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    // Total count (pagination ke liye)
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM dsr d
       LEFT JOIN dsr_vehicles v
         ON v.id = (SELECT MIN(id) FROM dsr_vehicles WHERE dsr_id = d.id)
       ${whereSql}`,
      params,
    );
    const total = countRows[0].total;

    // Main rows (1:1 tables join + pehli vehicle)
    const [rows] = await pool.query(
      `SELECT
         d.id,
         d.lead_id               AS leadId,
         d.customer_id           AS customerId,
         d.advisor_id            AS advisorId,
         DATE_FORMAT(d.dsr_date, '%Y-%m-%d')         AS dsrDate,
         d.full_name             AS fullName,
         d.company_name          AS companyName,
         d.booking_id            AS bookingId,
         DATE_FORMAT(d.trip_start_date, '%Y-%m-%d')  AS tripStartDate,
         DATE_FORMAT(d.trip_end_date, '%Y-%m-%d')    AS tripEndDate,
         d.trip_days             AS tripDays,
         d.pickup_point          AS pickupPoint,
         d.itinerary_point       AS itineraryPoint,
         d.drop_point            AS dropPoint,
         d.pickup_pax            AS pickupPax,
         d.quote_occasion        AS quoteOccasion,
         d.created_at            AS createdAt,

         v.id                    AS vehicleId,
         v.vehicle_type          AS dsrVehicles,
         v.category              AS dsrCategory,
         v.vehicle_no            AS vehNo,
         v.driver_name           AS vehicleDriver,
         v.vendor_name           AS vehicleVendorName,

         q.customer_rate         AS quoteCustomerRate,
         q.toll                  AS quoteCustomerToll,
         q.park_tax              AS quoteParkTax,
         q.gst_amt               AS quoteGstAmt,
         q.total                 AS quoteTotal,
         q.tds                   AS quoteTds,
         q.remaining_amount      AS quoteRemainingAmount,

         vb.vendor_rate          AS vendorRate,
         vb.gst_amt              AS vendorGstAmt,
         vb.toll                 AS vendorToll,
         vb.park_tax             AS vendorParkTax,
         vb.customer_to_vendor   AS customerToVendor,
         vb.outstanding          AS vendorOutstanding,
         vb.payment_amount       AS vendorPaymentAmount,
         vb.balance_amount       AS vendorBalanceAmount,

         ta.payment_status       AS taPaymentStatus,
         ta.rate                 AS taRate,
         ta.pay                  AS taPay,
         ta.balance_amount       AS taBalanceAmount,

         uc.payment_status       AS ucPaymentStatus,
         uc.final_balance        AS ucFinalBalance,
         uc.before_amount        AS ucBeforeAmount,
         uc.final_amount         AS ucFinalAmount,
         uc.gst                  AS ucGst,

         r.remarks_ts            AS remarksTS,
         r.remarks_mis           AS remarksMIS,
         r.remarks_by_accounts   AS remarksByAccounts,
         r.refund_cancel_share   AS refundCancelShare,

         f.feedback_by_ofcs      AS feedbackByOfcs,
         f.feedback_by_customer  AS feedbackByCustomer,
         f.google_rating         AS googleRating,
         f.mobile_app_rating     AS mobileAppRating
       FROM dsr d
       LEFT JOIN dsr_vehicles v
         ON v.id = (SELECT MIN(id) FROM dsr_vehicles WHERE dsr_id = d.id)
       LEFT JOIN dsr_vendor_billing vb ON vb.dsr_vehicle_id = v.id
       LEFT JOIN dsr_quotes   q  ON q.dsr_id  = d.id
       LEFT JOIN dsr_ta       ta ON ta.dsr_id = d.id
       LEFT JOIN dsr_uc       uc ON uc.dsr_id = d.id
       LEFT JOIN dsr_remarks  r  ON r.dsr_id  = d.id
       LEFT JOIN dsr_feedback f  ON f.dsr_id  = d.id
       ${whereSql}
       ORDER BY d.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset],
    );

    // Payments: ek hi query me saare DSR ke liye
    const paymentsByDsr = {};
    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      const [payments] = await pool.query(
        `SELECT dsr_id, payment_type,
                DATE_FORMAT(payment_date, '%Y-%m-%d') AS payment_date,
                uc_bank_name, bank_name, transaction_id,
                booking_amount, other_amount, remarks, entered_by
         FROM dsr_payments
         WHERE dsr_id IN (?)
         ORDER BY payment_date ASC, id ASC`,
        [ids],
      );

      payments.forEach((p) => {
        if (!paymentsByDsr[p.dsr_id]) {
          paymentsByDsr[p.dsr_id] = { customer: [], vendor: [] };
        }
        paymentsByDsr[p.dsr_id][p.payment_type].push(mapPayment(p));
      });
    }

    const data = rows.map((row) => ({
      ...row,
      customer_amount: paymentsByDsr[row.id]?.customer ?? [],
      vendor_amount: paymentsByDsr[row.id]?.vendor ?? [],
    }));

    return {
      data,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    };
  } catch (error) {
    console.error("getAllDsrModel error:", error);
    throw error;
  }
};

// ---------- get by id (update se pehle existence check) ----------
export const getDsrById = async (id) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, lead_id FROM dsr WHERE id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  } catch (error) {
    console.error("getDsrById error:", error);
    throw error;
  }
};

// ---------- update ----------
// lead_id / customer_id change nahi hote (DSR ki identity hai).
// customer_amount / vendor_amount agar payload me aaye to us type ke saare
// payments delete karke naye insert hote hain; na aaye to untouched rehte hain.
export const updateDsrModel = async (id, payload) => {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // 1. dsr (core)
    await conn.execute(
      `UPDATE dsr SET
         advisor_id = ?, dsr_date = ?, full_name = ?, company_name = ?,
         booking_id = ?, trip_start_date = ?, trip_end_date = ?, trip_days = ?,
         pickup_point = ?, itinerary_point = ?, drop_point = ?,
         pickup_pax = ?, quote_occasion = ?
       WHERE id = ?`,
      [
        payload.advisorId ?? null,
        toDate(payload.dsrDate),
        toStr(payload.fullName),
        toStr(payload.companyName),
        toStr(payload.bookingId),
        toDate(payload.tripStartDate),
        toDate(payload.tripEndDate),
        toIntOrNull(payload.tripDays) ?? 0,
        toStr(payload.pickupPoint),
        toStr(payload.itineraryPoint),
        toStr(payload.dropPoint),
        toIntOrNull(payload.pickupPax),
        toStr(payload.quoteOccasion),
        id,
      ],
    );

    // 2. vehicle (pehli vehicle update, na ho to insert)
    const vehicleValues = [
      toStr(payload.dsrVehicles),
      toStr(payload.dsrCategory),
      toStr(payload.vehNo),
      toStr(payload.vehicleDriver),
      toStr(payload.vehicleVendorName),
    ];

    const [[vehRow]] = await conn.execute(
      `SELECT MIN(id) AS id FROM dsr_vehicles WHERE dsr_id = ?`,
      [id],
    );

    let vehicleId = vehRow?.id ?? null;
    if (vehicleId) {
      await conn.execute(
        `UPDATE dsr_vehicles SET
           vehicle_type = ?, category = ?, vehicle_no = ?,
           driver_name = ?, vendor_name = ?
         WHERE id = ?`,
        [...vehicleValues, vehicleId],
      );
    } else {
      const [vehRes] = await conn.execute(
        `INSERT INTO dsr_vehicles
          (dsr_id, vehicle_type, category, vehicle_no, driver_name, vendor_name)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, ...vehicleValues],
      );
      vehicleId = vehRes.insertId;
    }

    // 3. vendor billing (upsert - dsr_vehicle_id UNIQUE hai)
    await conn.execute(
      `INSERT INTO dsr_vendor_billing
        (dsr_vehicle_id, vendor_rate, gst_amt, toll, park_tax,
         customer_to_vendor, outstanding, payment_amount, balance_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         vendor_rate = VALUES(vendor_rate),
         gst_amt = VALUES(gst_amt),
         toll = VALUES(toll),
         park_tax = VALUES(park_tax),
         customer_to_vendor = VALUES(customer_to_vendor),
         outstanding = VALUES(outstanding),
         payment_amount = VALUES(payment_amount),
         balance_amount = VALUES(balance_amount)`,
      [
        vehicleId,
        toNum(payload.vendorRate),
        toNum(payload.vendorGstAmt),
        toNum(payload.vendorToll),
        toNum(payload.vendorParkTax),
        toNum(payload.customerToVendor),
        toNum(payload.vendorOutstanding),
        toNum(payload.vendorPaymentAmount),
        toNum(payload.vendorBalanceAmount),
      ],
    );

    // 4. quote (upsert - dsr_id UNIQUE)
    await conn.execute(
      `INSERT INTO dsr_quotes
        (dsr_id, customer_rate, toll, park_tax, gst_amt, total, tds, remaining_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         customer_rate = VALUES(customer_rate),
         toll = VALUES(toll),
         park_tax = VALUES(park_tax),
         gst_amt = VALUES(gst_amt),
         total = VALUES(total),
         tds = VALUES(tds),
         remaining_amount = VALUES(remaining_amount)`,
      [
        id,
        toNum(payload.quoteCustomerRate),
        toNum(payload.quoteCustomerToll),
        toNum(payload.quoteParkTax),
        toNum(payload.quoteGstAmt),
        toNum(payload.quoteTotal),
        toNum(payload.quoteTds),
        toNum(payload.quoteRemainingAmount),
      ],
    );

    // 5. TA
    await conn.execute(
      `INSERT INTO dsr_ta (dsr_id, payment_status, rate, pay, balance_amount)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         payment_status = VALUES(payment_status),
         rate = VALUES(rate),
         pay = VALUES(pay),
         balance_amount = VALUES(balance_amount)`,
      [
        id,
        toStr(payload.taPaymentStatus),
        toNum(payload.taRate),
        toNum(payload.taPay),
        toNum(payload.taBalanceAmount),
      ],
    );

    // 6. UC
    await conn.execute(
      `INSERT INTO dsr_uc
        (dsr_id, payment_status, final_balance, before_amount, final_amount, gst)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         payment_status = VALUES(payment_status),
         final_balance = VALUES(final_balance),
         before_amount = VALUES(before_amount),
         final_amount = VALUES(final_amount),
         gst = VALUES(gst)`,
      [
        id,
        toStr(payload.ucPaymentStatus),
        toNum(payload.ucFinalBalance),
        toNum(payload.ucBeforeAmount),
        toNum(payload.ucFinalAmount),
        toNum(payload.ucGst),
      ],
    );

    // 7. remarks
    await conn.execute(
      `INSERT INTO dsr_remarks
        (dsr_id, remarks_ts, remarks_mis, remarks_by_accounts, refund_cancel_share)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         remarks_ts = VALUES(remarks_ts),
         remarks_mis = VALUES(remarks_mis),
         remarks_by_accounts = VALUES(remarks_by_accounts),
         refund_cancel_share = VALUES(refund_cancel_share)`,
      [
        id,
        toStr(payload.remarksTS),
        toStr(payload.remarksMIS),
        toStr(payload.remarksByAccounts),
        toStr(payload.refundCancelShare),
      ],
    );

    // 8. feedback
    await conn.execute(
      `INSERT INTO dsr_feedback
        (dsr_id, feedback_by_ofcs, feedback_by_customer, google_rating, mobile_app_rating)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         feedback_by_ofcs = VALUES(feedback_by_ofcs),
         feedback_by_customer = VALUES(feedback_by_customer),
         google_rating = VALUES(google_rating),
         mobile_app_rating = VALUES(mobile_app_rating)`,
      [
        id,
        toStr(payload.feedbackByOfcs),
        toStr(payload.feedbackByCustomer),
        toIntOrNull(payload.googleRating),
        toIntOrNull(payload.mobileAppRating),
      ],
    );

    // 9. payments - jo type payload me aaya sirf usko replace karo
    let paymentsInserted = 0;
    const types = [
      ["customer", payload.customer_amount],
      ["vendor", payload.vendor_amount],
    ];

    for (const [type, raw] of types) {
      if (raw === undefined) continue; // payload me nahi aaya -> untouched

      await conn.execute(
        `DELETE FROM dsr_payments WHERE dsr_id = ? AND payment_type = ?`,
        [id, type],
      );

      const rows = buildPaymentRows(id, type, parseArray(raw));
      if (rows.length > 0) {
        await conn.query(
          `INSERT INTO dsr_payments
            (dsr_id, payment_type, payment_date, uc_bank_name, bank_name,
             transaction_id, booking_amount, other_amount, remarks, entered_by)
           VALUES ?`,
          [rows],
        );
        paymentsInserted += rows.length;
      }
    }

    await conn.commit();

    return {
      id: Number(id),
      bookingId: payload.bookingId ?? null,
      vehicleId,
      paymentsInserted,
    };
  } catch (error) {
    await conn.rollback();
    console.error("updateDsrModel error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      throw new ApiError(409, "DSR with this booking ID already exists");
    }
    throw error;
  } finally {
    conn.release();
  }
};
