const { query } = require("../config/database");

const getSaleOrderSummary = async (memberId, filters) => {
  const result = await query(
    `SELECT public.get_sale_order_summary(
      $1::INTEGER, $2::DATE, $3::DATE, $4::TEXT, $5::TEXT,
      $6::TEXT, $7::TEXT, $8::TEXT, $9::INTEGER, $10::INTEGER
    ) AS result`,
    [
      memberId,
      filters.startDate || null,
      filters.endDate || null,
      filters.category || null,
      filters.gender || null,
      filters.status || null,
      filters.sortBy || "order_date",
      filters.direction || "DESC",
      filters.minAge || null,
      filters.maxAge || null,
    ],
  );
  return result.rows[0].result;
};

module.exports = { getSaleOrderSummary };
