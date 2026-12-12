const crypto = require("crypto");

const RAZORPAYX_BASE_URL = "https://api.razorpay.com/v1";

function validateIFSC(ifsc) {
  const normalized = String(ifsc || "").trim().toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalized)) {
    throw new Error("Invalid IFSC code format (expected 11 characters, e.g. HDFC0000123)");
  }
  return normalized;
}

function validateAccountNumber(accountNo) {
  const normalized = String(accountNo || "").replace(/\s+/g, "").trim();
  if (!/^\d{9,18}$/.test(normalized)) {
    throw new Error("Invalid bank account number (must be 9 to 18 digits)");
  }
  return normalized;
}

function maskBankAccount(accountNo) {
  const digits = String(accountNo || "").replace(/\s+/g, "").trim();
  if (!digits) return "";
  if (digits.length <= 4) return "*".repeat(digits.length);
  return `${"X".repeat(digits.length - 4)}${digits.slice(-4)}`;
}

function getAuthHeader() {
  const keyId = process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_ID.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_KEY_SECRET.trim();
  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set");
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

async function razorpayRequest(path, options = {}) {
  const res = await fetch(`${RAZORPAYX_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: getAuthHeader(),
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const desc =
      (data && data.error && (data.error.description || data.error.reason)) ||
      data.message ||
      `RazorpayX API error (${res.status})`;
    const err = new Error(desc);
    err.statusCode = res.status;
    throw err;
  }
  return data;
}

async function createContact(vendor) {
  const payload = {
    name: String(vendor.name || "Vendor").trim().slice(0, 50),
    type: "vendor",
    reference_id: `vendor_${vendor.id}`,
  };
  if (vendor.email) payload.email = String(vendor.email).trim();
  if (vendor.phone) payload.contact = String(vendor.phone).replace(/\D/g, "").slice(-10);

  const data = await razorpayRequest("/contacts", { method: "POST", body: payload });
  return data.id;
}

async function createFundAccount(contactId, vendor) {
  const ifsc = validateIFSC(vendor.ifsc);
  const accountNumber = validateAccountNumber(vendor.bank_account_no);
  const holderName = String(vendor.bank_holder_name || vendor.name || "").trim();
  if (!holderName) {
    throw new Error("Bank account holder name is required");
  }

  const data = await razorpayRequest("/fund_accounts", {
    method: "POST",
    body: {
      contact_id: contactId,
      account_type: "bank_account",
      bank_account: {
        name: holderName,
        ifsc,
        account_number: accountNumber,
      },
    },
  });
  return data.id;
}

async function createPayout({ fundAccountId, amountPaise, referenceId, idempotencyKey }) {
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER && process.env.RAZORPAYX_ACCOUNT_NUMBER.trim();
  if (!accountNumber) {
    throw new Error("RAZORPAYX_ACCOUNT_NUMBER must be set");
  }
  return razorpayRequest("/payouts", {
    method: "POST",
    headers: { "X-Payout-Idempotency": idempotencyKey },
    body: {
      account_number: accountNumber,
      fund_account_id: fundAccountId,
      amount: amountPaise,
      currency: "INR",
      mode: "IMPS",
      purpose: "payout",
      queue_if_low_balance: false,
      reference_id: referenceId,
    },
  });
}

function verifyWebhook(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET.trim();
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const sigBuf = Buffer.from(String(signature).trim(), "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = {
  validateIFSC,
  validateAccountNumber,
  maskBankAccount,
  createContact,
  createFundAccount,
  createPayout,
  verifyWebhook,
};
