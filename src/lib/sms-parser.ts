export interface ParsedPaymentSms {
  transactionCode: string;
  amount: number | null;
  senderName: string;
  senderPhone: string;
  paymentDate: string; // YYYY-MM-DD or ""
  paymentMethod: "M-Pesa" | "Bank Transfer" | "Other";
  accountHint: string;
  confidence: "high" | "partial" | "none";
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toIsoDate(year: number, month: number, day: number): string {
  let y = year;
  if (y < 100) y = 2000 + y;
  if (y < 2000 || y > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return "";
  }
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateFromSms(text: string): string {
  // ISO: 2026-04-05
  const iso = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(text);
  if (iso) {
    const res = toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (res) return res;
  }

  // M-Pesa / Kenyan format: on 5/4/26 or 05/04/2026 or 05-04-2026
  const dmy = /\b(?:on\s+|date[:\s]+)?(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/i.exec(text);
  if (dmy) {
    const res = toIsoDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    if (res) return res;
  }

  // Named month: 5 Apr 2026 or 5th April, 2026
  const named = /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(20\d{2}|\d{2})\b/.exec(text);
  if (named) {
    const m = MONTH_MAP[named[2].toLowerCase()];
    if (m) {
      const res = toIsoDate(Number(named[3]), m, Number(named[1]));
      if (res) return res;
    }
  }

  return "";
}

function titleCaseName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned === cleaned.toUpperCase()) {
    return cleaned
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return cleaned;
}

export function parsePaymentSms(rawInput: string): ParsedPaymentSms {
  const text = rawInput.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) {
    return {
      transactionCode: "",
      amount: null,
      senderName: "",
      senderPhone: "",
      paymentDate: "",
      paymentMethod: "M-Pesa",
      accountHint: "",
      confidence: "none",
    };
  }

  const isBank =
    /\b(equity|kcb|co-?op|cooperative|ncba|absa|stanbic|stanchart|standard chartered|i&m|dtb|family bank|pesalink|eft|rtgs|bank transfer|ft\d{5,}|credited to your account)\b/i.test(
      text
    );
  const isMpesa =
    /\b(m-?pesa|confirmed\.?|paybill|buy goods|pochi|fuliza|safaricom)\b/i.test(text) && !isBank;

  // 1. Transaction code
  let transactionCode = "";
  const mpesaLead = /^([A-Z0-9]{9,12})\s+confirmed\b/i.exec(text);
  if (mpesaLead && /[A-Z]/i.test(mpesaLead[1]) && /\d/.test(mpesaLead[1])) {
    transactionCode = mpesaLead[1].toUpperCase();
  }

  if (!transactionCode) {
    const mpesaAnywhere = /\b([A-Z][A-Z0-9]{9})\s+confirmed\b/i.exec(text);
    if (mpesaAnywhere) transactionCode = mpesaAnywhere[1].toUpperCase();
  }

  if (!transactionCode) {
    const refMatch =
      /\b(?:mpesa\s+(?:code|ref|receipt)|transaction\s+(?:code|id|ref(?:erence)?)|txn\s*(?:id|ref|code)?|ref(?:erence)?(?:\s*no\.?)?|receipt(?:\s*no\.?)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{5,24})\b/i.exec(
        text
      );
    if (refMatch) {
      const candidate = refMatch[1].replace(/[.,;]+$/, "").toUpperCase();
      if (!["NUMBER", "CONFIRMED", "AMOUNT", "ACCOUNT"].includes(candidate)) {
        transactionCode = candidate;
      }
    }
  }

  if (!transactionCode) {
    const ftMatch = /\b(FT[A-Z0-9]{8,18})\b/i.exec(text);
    if (ftMatch) transactionCode = ftMatch[1].toUpperCase();
  }

  // 2. Amount (first currency amount, ignoring "New M-PESA balance" or "Transaction cost")
  let amount: number | null = null;
  const strippedForAmount = text.replace(
    /\b(?:new\s+(?:m-?pesa\s+)?balance|transaction\s+cost|charges?|fee|available\s+balance)\b[^.]*/gi,
    ""
  );
  const amountMatch =
    /\b(?:kshs?|kes)\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\b/i.exec(
      strippedForAmount
    ) ||
    /\b(?:amount|amt)\s*[:=-]?\s*(?:kshs?|kes)?\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)\b/i.exec(
      strippedForAmount
    );
  if (amountMatch) {
    const parsed = Number(amountMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) {
      amount = parsed;
    }
  }

  // 3. Sender phone & name
  let senderName = "";
  let senderPhone = "";

  const fromMatch =
    /\bfrom\s+([A-Za-z][A-Za-z\s.'-]{1,50}?)(?:\s+((?:\+?254|0)[17]\d{8}|\d{9,12}))?(?=\s+(?:on|at|ref|for|via|account|a\/c|dated|in)\b|[.,;]|$)/i.exec(
      text
    );
  if (fromMatch) {
    senderName = titleCaseName(fromMatch[1]);
    if (fromMatch[2]) senderPhone = fromMatch[2];
  } else {
    const byMatch =
      /\b(?:sender|paid\s+by|deposited\s+by|by)\s*[:=-]?\s*([A-Za-z][A-Za-z\s.'-]{1,50}?)(?:\s+((?:\+?254|0)[17]\d{8}))?(?=\s+(?:on|at|ref|for|via)\b|[.,;]|$)/i.exec(
        text
      );
    if (byMatch) {
      senderName = titleCaseName(byMatch[1]);
      if (byMatch[2]) senderPhone = byMatch[2];
    }
  }

  if (!senderPhone) {
    const phoneMatch = /\b((?:\+?254|0)[17]\d{8})\b/.exec(text);
    if (phoneMatch) senderPhone = phoneMatch[1];
  }

  // 4. Account hint (e.g. "for account A4")
  let accountHint = "";
  const accMatch = /\bfor\s+account\s+([A-Za-z0-9\s/-]{1,20}?)(?=\s+on\b|[.,;]|$)/i.exec(text);
  if (accMatch) {
    accountHint = accMatch[1].trim();
  }

  // 5. Date
  const paymentDate = parseDateFromSms(text);

  const hits = [transactionCode, amount !== null, senderName, paymentDate].filter(Boolean).length;
  const confidence: ParsedPaymentSms["confidence"] =
    hits >= 3 ? "high" : hits >= 1 ? "partial" : "none";

  return {
    transactionCode,
    amount,
    senderName,
    senderPhone,
    paymentDate,
    paymentMethod: isBank ? "Bank Transfer" : isMpesa ? "M-Pesa" : "M-Pesa",
    accountHint,
    confidence,
  };
}
