// server.ts
import "dotenv/config";
import express from "express";
import crypto from "crypto";
import fs2 from "fs";
import path2 from "path";
import zlib from "zlib";
import { fileURLToPath as fileURLToPath2 } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import * as XLSX from "xlsx";
import nodemailer from "nodemailer";
import Stripe from "stripe";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

// src/data/pricingCatalog.ts
var CREDIT_LEVELS = {
  basic: {
    id: "basic",
    label: "Basic",
    cost: 1,
    description: "Light, single-pass operations such as rotate, page numbers and info lookups."
  },
  standard: {
    id: "standard",
    label: "Standard",
    cost: 2,
    description: "Everyday processing: merge, split, convert, compress and edit operations."
  },
  advanced: {
    id: "advanced",
    label: "Advanced",
    cost: 3,
    description: "Heavier work: OCR, structural diagnosis, quality analysis and repair passes."
  },
  intensive: {
    id: "intensive",
    label: "Intensive",
    cost: 5,
    description: "Most demanding jobs: AI-assisted analysis, full document rebuilds and rescue runs."
  }
};
var FREE_CREDITS_ALLOWANCE = 5;
var MONTHLY_CREDITS = 100;
var ANNUAL_CREDITS = 600;
var PAGE_PRICE_INR = 9.9;
var PAYG_REFERENCE_PAGES = 10;
var PAYG_REFERENCE_PRICE_INR = 99;
var PAYG_MIN_PAGES = 10;
var PAYG_MAX_PAGES = 1e4;
var PROFESSIONAL_VALIDITY_DAYS = 30;
var BUSINESS_YEARLY_VALIDITY_DAYS = 365;
var BUSINESS_YEARLY_VALIDITY_MONTHS = 12;
function computePageTotal(pages, pricePerPageInr = PAGE_PRICE_INR) {
  const safePages = Number.isFinite(pages) && pages > 0 ? Math.floor(pages) : 0;
  return Math.round(safePages * pricePerPageInr * 100) / 100;
}
function clampPageQuantity(pages, min = PAYG_MIN_PAGES, max = PAYG_MAX_PAGES) {
  if (!Number.isFinite(pages)) return min;
  return Math.min(max, Math.max(min, Math.floor(pages)));
}
var CORE_PLANS = [
  {
    id: "free",
    name: "Free Starter",
    tagline: "Try DociPDF with no card required",
    priceInr: 0,
    billingCycleLabel: "Free starter allowance",
    creditsGranted: FREE_CREDITS_ALLOWANCE,
    creditsLabel: `${FREE_CREDITS_ALLOWANCE} welcome processing credits`,
    validityLabel: "Until the 5 free uses are consumed",
    validityDays: null,
    validityMonths: null,
    billingKind: "free",
    manualOneTimeOnly: true,
    features: [
      `${FREE_CREDITS_ALLOWANCE} welcome processing credits`,
      "Selected basic PDF tools",
      "Remaining uses shown in your dashboard",
      "Upgrade manually anytime \u2014 never auto-billed"
    ],
    ctaLabel: "Start Free"
  },
  {
    id: "pay_as_you_go",
    name: "Pay as You Go",
    tagline: "Buy pages only when you need them",
    priceInr: PAYG_REFERENCE_PRICE_INR,
    billingCycleLabel: "One-time page purchase \xB7 no subscription",
    creditsGranted: PAYG_REFERENCE_PAGES,
    creditsLabel: `${PAYG_REFERENCE_PAGES} pages from ${formatInrNumber(PAYG_REFERENCE_PRICE_INR)}`,
    validityLabel: "Pages remain until used (subject to admin expiry policy)",
    validityDays: null,
    validityMonths: null,
    billingKind: "one_time_credits",
    manualOneTimeOnly: true,
    features: [
      `${formatInrNumber(PAGE_PRICE_INR)} per page \u2014 choose any quantity`,
      `${PAYG_REFERENCE_PAGES} pages for ${formatInrNumber(PAYG_REFERENCE_PRICE_INR)} (reference pack)`,
      "Buy additional pages at any time, even with a balance",
      "Pages remain until used \xB7 no subscription",
      "One-time payment \xB7 zero automatic renewal"
    ],
    ctaLabel: "Buy Pages"
  },
  {
    id: "business_monthly",
    name: "Monthly",
    tagline: "All standard tools for 30 days",
    priceInr: 199,
    billingCycleLabel: "Manual 30-day one-time payment",
    creditsGranted: MONTHLY_CREDITS,
    creditsLabel: `${MONTHLY_CREDITS} processing credits for 30 days`,
    validityLabel: "30 days from activation \xB7 manual renewal",
    validityDays: PROFESSIONAL_VALIDITY_DAYS,
    validityMonths: null,
    billingKind: "manual_timed_access",
    manualOneTimeOnly: true,
    features: [
      `${MONTHLY_CREDITS} processing credits over 30 days`,
      "All standard PDF tools without per-document charges",
      "Fair-use, file-size and technical limits apply",
      "Ordinary OCR and basic document diagnostics included",
      "Excludes Advanced OCR and Advanced Document Diagnostics",
      "Excludes Intelligence Suite and repair services",
      "Manual renewal \u2014 no auto-renewal"
    ],
    ctaLabel: "Choose Monthly"
  },
  {
    id: "business_yearly",
    name: "Annual",
    tagline: "Best value \u2014 365 days, advanced tools included",
    priceInr: 899,
    billingCycleLabel: "Manual 365-day one-time payment",
    creditsGranted: ANNUAL_CREDITS,
    creditsLabel: `${ANNUAL_CREDITS} processing credits for 365 days`,
    validityLabel: "365 days from activation \xB7 manual renewal",
    validityDays: BUSINESS_YEARLY_VALIDITY_DAYS,
    validityMonths: BUSINESS_YEARLY_VALIDITY_MONTHS,
    billingKind: "manual_timed_access",
    manualOneTimeOnly: true,
    badge: "BEST VALUE",
    features: [
      `${ANNUAL_CREDITS} processing credits over 365 days`,
      "All standard PDF tools without per-document charges",
      "Advanced Document Diagnostics included",
      "Advanced OCR Suite included",
      "Fair-use, file-size and technical limits apply",
      "Intelligence Suite and repair services remain separately purchasable",
      "Manual renewal \u2014 no auto-renewal"
    ],
    ctaLabel: "Choose Annual"
  }
];
var PAID_CORE_PLANS = CORE_PLANS.slice(1);
var PLAN_MAP = {
  free: CORE_PLANS[0],
  pay_as_you_go: CORE_PLANS[1],
  business_monthly: CORE_PLANS[2],
  business_yearly: CORE_PLANS[3]
};
var EXCLUSIVE_TOOLS = [
  {
    id: "privacy_radar",
    itemName: "Privacy Radar",
    priceInr: 29,
    unitLabel: "per use",
    description: "Scans a document for emails, phone numbers, identifiers and financial data before you share it.",
    route: "privacy-radar"
  },
  {
    id: "layout_memory",
    itemName: "Layout Memory",
    priceInr: 29,
    unitLabel: "per use",
    description: "Learns a document\u2019s layout fingerprint so later versions can be checked for visual drift.",
    route: "layout-memory"
  },
  {
    id: "human_document_review",
    itemName: "Human Document Review",
    priceInr: 199,
    unitLabel: "per review",
    description: "A real specialist inspects and signs off complex, legal or high-stakes documents.",
    route: "human-review"
  },
  {
    id: "trust_checker",
    itemName: "Trust Checker",
    priceInr: 39,
    unitLabel: "per use",
    description: "Verifies whether a signed PDF still matches what was signed, and reports tampering.",
    route: "trust-check"
  },
  {
    id: "signature_checker",
    itemName: "Signature Checker",
    priceInr: 39,
    unitLabel: "per use",
    description: "Identifies who signed, when they signed, and whether the certificate can be trusted.",
    route: "trust-check"
  }
];
var EXCLUSIVE_TOOL_MAP = EXCLUSIVE_TOOLS.reduce((acc, tool) => {
  acc[tool.id] = tool;
  return acc;
}, {});
var ADDON_SERVICES = [
  {
    itemType: "simple_repair",
    itemName: "Simple Document Repair",
    priceInr: 49,
    description: "Single-pass header rebuild, whitespace cleanup, and page orientation fix."
  },
  {
    itemType: "advanced_repair",
    itemName: "Advanced Formatting Repair",
    priceInr: 69,
    description: "Deep cross-reference repair, line-wrap recovery, and table reconstruction."
  },
  {
    itemType: "document_dna_passport",
    itemName: "Document DNA Repair Passport",
    priceInr: 99,
    description: "Full structural diagnosis with verified before/after audit passport PDF."
  },
  {
    itemType: "human_review",
    itemName: "Human Document Review",
    priceInr: 199,
    description: "Dedicated specialist inspection and sign-off for high-stakes documents."
  },
  {
    itemType: "document_rescue",
    itemName: "Document Rescue",
    priceInr: 149,
    priceConfigurable: true,
    description: "Last-resort recovery for severely damaged files. Price and fulfilment set by the administrator."
  }
];
var ADDON_MAP = ADDON_SERVICES.reduce((acc, svc) => {
  acc[svc.itemType] = svc;
  return acc;
}, {});
var MONTHLY_RESTRICTED_DIAGNOSTICS = [
  "compare-pdfs",
  "visual-layout-diff",
  "broken-structure"
];
var MONTHLY_RESTRICTED_OCR = [
  "multilingual-ocr",
  "review-uncertain-ocr"
];
var MONTHLY_RESTRICTED_TOOLS = [
  ...MONTHLY_RESTRICTED_DIAGNOSTICS,
  ...MONTHLY_RESTRICTED_OCR
];
function formatInrNumber(amountInr) {
  const hasFraction = Math.abs(amountInr - Math.round(amountInr)) > 1e-3;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0
  }).format(amountInr);
}
function getYearlyPromotionalOffer() {
  const monthlyPriceInr = PLAN_MAP.business_monthly.priceInr;
  const yearlyPriceInr = PLAN_MAP.business_yearly.priceInr;
  const annualAtMonthlyRateInr = monthlyPriceInr * 12;
  const savingsInr = annualAtMonthlyRateInr - yearlyPriceInr;
  const approxMonthlyInr = Number((yearlyPriceInr / 12).toFixed(2));
  return {
    monthlyPriceInr,
    yearlyPriceInr,
    annualAtMonthlyRateInr,
    savingsInr,
    approxMonthlyInr,
    savingsHeadline: `Save ${formatInrNumber(savingsInr)} per year`,
    approxMonthlyHeadline: `Only ${formatInrNumber(approxMonthlyInr)} per month (approximately)`,
    promoBannerText: `Get 365 days of DociPDF Annual for just ${formatInrNumber(
      yearlyPriceInr
    )} instead of ${formatInrNumber(annualAtMonthlyRateInr)}. Save ${formatInrNumber(
      savingsInr
    )} with a single manual payment!`
  };
}
function addDaysToDate(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1e3);
}
function computeSubscriptionWindow(itemType, existingExpiresAtIso, now = /* @__PURE__ */ new Date(), configuredDays) {
  let startBase = now;
  let isRenewal = false;
  if (existingExpiresAtIso) {
    const parsedExisting = new Date(existingExpiresAtIso);
    if (!Number.isNaN(parsedExisting.getTime()) && parsedExisting.getTime() > now.getTime()) {
      startBase = parsedExisting;
      isRenewal = true;
    }
  }
  const validityDays = configuredDays ?? (itemType === "business_monthly" ? PROFESSIONAL_VALIDITY_DAYS : BUSINESS_YEARLY_VALIDITY_DAYS);
  const expiresDate = addDaysToDate(startBase, validityDays);
  return {
    activatedAt: now.toISOString(),
    expiresAt: expiresDate.toISOString(),
    validityDays,
    isRenewal
  };
}
var DEFAULT_PRICING_OVERRIDES = {
  paygPagePrice: PAGE_PRICE_INR,
  paygMinPages: PAYG_MIN_PAGES,
  paygMaxPages: PAYG_MAX_PAGES,
  businessMonthlyPrice: PLAN_MAP.business_monthly.priceInr,
  businessYearlyPrice: PLAN_MAP.business_yearly.priceInr,
  monthlyCredits: MONTHLY_CREDITS,
  annualCredits: ANNUAL_CREDITS,
  freeCredits: FREE_CREDITS_ALLOWANCE,
  creditLevelCosts: {
    basic: CREDIT_LEVELS.basic.cost,
    standard: CREDIT_LEVELS.standard.cost,
    advanced: CREDIT_LEVELS.advanced.cost,
    intensive: CREDIT_LEVELS.intensive.cost
  },
  exclusivePrices: Object.fromEntries(EXCLUSIVE_TOOLS.map((t) => [t.id, t.priceInr])),
  addonPrices: Object.fromEntries(ADDON_SERVICES.map((s) => [s.itemType, s.priceInr])),
  monthlyRestrictionEnabled: true
};
var clampNum = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
function normalizePricingOverrides(raw) {
  const r = raw ?? {};
  const base = DEFAULT_PRICING_OVERRIDES;
  const money = (value, max, fallback) => Math.round(clampNum(value, 0, max, fallback) * 100) / 100;
  const integer = (value, min, max, fallback) => Math.floor(clampNum(value, min, max, fallback));
  const mergeRecord = (incoming, fallback) => {
    const out2 = { ...fallback };
    if (incoming && typeof incoming === "object") {
      for (const key of Object.keys(fallback)) {
        if (incoming[key] !== void 0) out2[key] = money(incoming[key], 1e6, fallback[key]);
      }
    }
    return out2;
  };
  const out = {
    paygPagePrice: money(r.paygPagePrice, 1e5, base.paygPagePrice),
    // Purchase bounds: min at least 1, max at least min, both hard-capped.
    paygMinPages: Math.max(1, Math.floor(clampNum(r.paygMinPages, 1, 1e5, base.paygMinPages))),
    paygMaxPages: Math.max(1, Math.floor(clampNum(r.paygMaxPages, 1, 1e6, base.paygMaxPages))),
    businessMonthlyPrice: money(r.businessMonthlyPrice, 1e6, base.businessMonthlyPrice),
    businessYearlyPrice: money(r.businessYearlyPrice, 1e6, base.businessYearlyPrice),
    monthlyCredits: integer(r.monthlyCredits, 1, 1e4, base.monthlyCredits),
    annualCredits: integer(r.annualCredits, 1, 1e4, base.annualCredits),
    freeCredits: integer(r.freeCredits, 0, 1e4, base.freeCredits),
    creditLevelCosts: {
      basic: integer(r.creditLevelCosts?.basic, 0, 1e3, base.creditLevelCosts.basic),
      standard: integer(r.creditLevelCosts?.standard, 0, 1e3, base.creditLevelCosts.standard),
      advanced: integer(r.creditLevelCosts?.advanced, 0, 1e3, base.creditLevelCosts.advanced),
      intensive: integer(r.creditLevelCosts?.intensive, 0, 1e3, base.creditLevelCosts.intensive)
    },
    exclusivePrices: mergeRecord(r.exclusivePrices, base.exclusivePrices),
    addonPrices: mergeRecord(r.addonPrices, base.addonPrices),
    monthlyRestrictionEnabled: typeof r.monthlyRestrictionEnabled === "boolean" ? r.monthlyRestrictionEnabled : base.monthlyRestrictionEnabled
  };
  if (out.paygMaxPages < out.paygMinPages) out.paygMaxPages = out.paygMinPages;
  return out;
}

// src/data/toolsCatalog.ts
var TOOLS_CATALOG = [
  // A. Organise PDF
  {
    id: "merge-pdf",
    name: "Merge PDF",
    category: "Organise PDF",
    description: "Combine multiple PDF documents into a single clean file in your chosen order.",
    supported: true,
    acceptsMultiple: true,
    acceptMime: "application/pdf",
    seoKeyword: "Merge PDF online"
  },
  {
    id: "split-pdf",
    name: "Split PDF",
    category: "Organise PDF",
    description: "Split a PDF by page ranges or extract each page into separate PDF documents.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "Split PDF online"
  },
  {
    id: "extract-pages",
    name: "Extract PDF pages",
    category: "Organise PDF",
    description: "Pick specific page numbers to save into a new standalone PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "delete-pages",
    name: "Delete PDF pages",
    category: "Organise PDF",
    description: "Remove unwanted pages from your PDF document while keeping the rest intact.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "reorder-pages",
    name: "Reorder PDF pages",
    category: "Organise PDF",
    description: "Arrange pages in any custom sequence with visual thumbnails.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "duplicate-pages",
    name: "Duplicate PDF pages",
    category: "Organise PDF",
    description: "Clone selected pages inside your PDF document.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "rotate-pages",
    name: "Rotate PDF pages",
    category: "Organise PDF",
    description: "Fix sideways or upside-down pages by rotating 90, 180, or 270 degrees.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "crop-pages",
    name: "Crop PDF pages",
    category: "Organise PDF",
    description: "Trim excess margins uniformly across selected or all PDF pages.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-page-numbers",
    name: "Add page numbers",
    category: "Organise PDF",
    description: "Stamp crisp, properly aligned page numbers on every page.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-headers-footers",
    name: "Add headers and footers",
    category: "Organise PDF",
    description: "Insert custom document headers, footers, and preparation timestamps.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "reverse-pages",
    name: "Reverse page order",
    category: "Organise PDF",
    description: "Flip the entire document sequence from last page to first.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "remove-blank-pages",
    name: "Remove blank pages",
    category: "Organise PDF",
    description: "Automatically detect and strip empty pages with zero text or graphics.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "extract-selected-pages",
    name: "Extract selected pages",
    category: "Organise PDF",
    description: "Click page thumbnails visually to export only the pages you need.",
    supported: true,
    acceptMime: "application/pdf"
  },
  // B. Convert PDF
  {
    id: "pdf-to-word",
    name: "PDF to Word",
    category: "Convert PDF",
    description: "Convert PDF text and structure into an editable Word (.docx) document.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "PDF to Word converter"
  },
  {
    id: "word-to-pdf",
    name: "Word to PDF",
    category: "Convert PDF",
    description: "Convert Microsoft Word (.docx) documents into clean, portable PDF files.",
    supported: true,
    acceptMime: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    seoKeyword: "Word to PDF converter"
  },
  {
    id: "pdf-to-excel",
    name: "PDF to Excel",
    category: "Convert PDF",
    description: "Extract structured text rows and tables into an Excel (.xlsx) spreadsheet.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "excel-to-pdf",
    name: "Excel to PDF",
    category: "Convert PDF",
    description: "Render Excel (.xlsx/.xls) workbook sheets into clean formatted PDF tables.",
    supported: true,
    acceptMime: ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  },
  {
    id: "pdf-to-powerpoint",
    name: "PDF to PowerPoint",
    category: "Convert PDF",
    description: "Export PDF pages into editable presentation slides (.pptx).",
    supported: false,
    comingSoonReason: "Native editable .pptx slide generation is coming soon. Use PDF to PNG or PDF to Word today.",
    acceptMime: "application/pdf"
  },
  {
    id: "powerpoint-to-pdf",
    name: "PowerPoint to PDF",
    category: "Convert PDF",
    description: "Convert PowerPoint (.pptx) presentations into PDF.",
    supported: false,
    comingSoonReason: "Direct .pptx slide rendering requires LibreOffice server worker and is scheduled for our next release.",
    acceptMime: ".pptx"
  },
  {
    id: "pdf-to-jpg",
    name: "PDF to JPG",
    category: "Convert PDF",
    description: "Render every PDF page as a high-resolution JPG image.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "pdf-to-png",
    name: "PDF to PNG",
    category: "Convert PDF",
    description: "Render lossless PNG images for each page of your PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "jpg-to-pdf",
    name: "JPG to PDF",
    category: "Convert PDF",
    description: "Combine one or more JPG images into a neat multi-page PDF.",
    supported: true,
    acceptsMultiple: true,
    acceptMime: "image/jpeg,image/jpg"
  },
  {
    id: "png-to-pdf",
    name: "PNG to PDF",
    category: "Convert PDF",
    description: "Turn PNG screenshots and scans into a crisp PDF document.",
    supported: true,
    acceptsMultiple: true,
    acceptMime: "image/png"
  },
  {
    id: "html-to-pdf",
    name: "HTML to PDF",
    category: "Convert PDF",
    description: "Convert clean HTML markup or web snippets into a structured PDF.",
    supported: true,
    acceptMime: ".html,.htm,text/html"
  },
  {
    id: "text-to-pdf",
    name: "Text to PDF",
    category: "Convert PDF",
    description: "Convert plain text (.txt) or pasted notes into a formatted PDF.",
    supported: true,
    acceptMime: ".txt,text/plain"
  },
  {
    id: "pdf-to-text",
    name: "PDF to text",
    category: "Convert PDF",
    description: "Extract clean plain text from your PDF with page breaks preserved.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "pdf-to-image",
    name: "PDF to image",
    category: "Convert PDF",
    description: "Export PDF pages as PNG or JPG images bundled in a ZIP archive.",
    supported: true,
    acceptMime: "application/pdf"
  },
  // C. Compress PDF
  {
    id: "compress-pdf",
    name: "Compress PDF",
    category: "Compress PDF",
    description: "Reduce PDF file size while reporting exact original, compressed, and percentage saved.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "Compress PDF"
  },
  {
    id: "compress-low",
    name: "Low compression",
    category: "Compress PDF",
    description: "Preserve maximum visual crispness with gentle file optimisation.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "compress-recommended",
    name: "Recommended compression",
    category: "Compress PDF",
    description: "Balanced size reduction and readability for everyday sharing and email.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "compress-high",
    name: "High compression",
    category: "Compress PDF",
    description: "Maximum size reduction for large scanned documents and uploads.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "compress-custom",
    name: "Custom compression",
    category: "Compress PDF",
    description: "Dial in your exact JPEG quality and DPI scale target.",
    supported: true,
    acceptMime: "application/pdf"
  },
  // D. Edit PDF
  {
    id: "add-text",
    name: "Add text",
    category: "Edit PDF",
    description: "Place custom text labels anywhere on a PDF page with live positioning.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "Edit PDF online"
  },
  {
    id: "edit-text",
    name: "Edit supported text",
    category: "Edit PDF",
    description: "Mask existing line regions and place updated text cleanly on PDF pages.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-images",
    name: "Add images",
    category: "Edit PDF",
    description: "Embed PNG or JPG logos, stamps, or photos onto any PDF page.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-shapes",
    name: "Add shapes",
    category: "Edit PDF",
    description: "Draw rectangles, callout boxes, and divider lines on PDF pages.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "highlight-text",
    name: "Highlight text",
    category: "Edit PDF",
    description: "Add translucent yellow or orchid highlight bands over key lines.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "underline-text",
    name: "Underline text",
    category: "Edit PDF",
    description: "Draw crisp underlines beneath important clauses or figures.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-comments",
    name: "Add comments",
    category: "Edit PDF",
    description: "Attach visible reviewer margin notes onto specific pages.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-annotations",
    name: "Add annotations",
    category: "Edit PDF",
    description: "Combine callouts, highlights, and review notes across your PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-watermarks",
    name: "Add watermarks",
    category: "Edit PDF",
    description: "Apply subtle diagonal text watermarks across all or selected pages.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-digital-signatures",
    name: "Add digital signatures",
    category: "Edit PDF",
    description: "Draw or type your signature and place it securely on the document.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "fill-pdf-forms",
    name: "Fill PDF forms",
    category: "Edit PDF",
    description: "Inspect interactive AcroForm fields in your PDF and fill them directly.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-checkboxes",
    name: "Add checkboxes",
    category: "Edit PDF",
    description: "Insert checked or unchecked form boxes anywhere on a PDF page.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-links",
    name: "Add links",
    category: "Edit PDF",
    description: "Add clickable URI link annotations to designated regions of your PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-drawing-tools",
    name: "Add drawing tools",
    category: "Edit PDF",
    description: "Sketch freehand ink strokes directly onto the PDF canvas.",
    supported: true,
    acceptMime: "application/pdf"
  },
  // E. PDF Security
  {
    id: "protect-pdf",
    name: "Protect PDF with password",
    category: "PDF Security",
    description: "Encrypt a PDF with AES-256 user and owner passwords.",
    supported: false,
    comingSoonReason: "Standard-compliant AES-256 PDF encryption requires native qpdf binaries and is coming soon.",
    acceptMime: "application/pdf"
  },
  {
    id: "remove-password",
    name: "Remove password",
    category: "PDF Security",
    description: "Unlock an authorised password-protected PDF when you know the password.",
    supported: false,
    comingSoonReason: "Encrypted PDF decryption export is coming soon alongside native qpdf support.",
    acceptMime: "application/pdf"
  },
  {
    id: "add-permissions",
    name: "Add permissions",
    category: "PDF Security",
    description: "Restrict printing, copying, or modification permissions.",
    supported: false,
    comingSoonReason: "PDF permission flags require native encryption support and are coming soon.",
    acceptMime: "application/pdf"
  },
  {
    id: "remove-restrictions",
    name: "Remove supported restrictions",
    category: "PDF Security",
    description: "Clear owner copy/edit restrictions when authorised.",
    supported: false,
    comingSoonReason: "Restriction removal for encrypted PDFs is coming soon.",
    acceptMime: "application/pdf"
  },
  {
    id: "redact-pdf",
    name: "Permanently redact selected information",
    category: "PDF Security",
    description: "Permanently destroy underlying text and rasterize redacted areas so data cannot be copied.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "Secure PDF editor"
  },
  {
    id: "flatten-forms",
    name: "Flatten PDF forms",
    category: "PDF Security",
    description: "Lock interactive form fields into permanent non-editable page content.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "remove-metadata",
    name: "Remove metadata",
    category: "PDF Security",
    description: "Strip author, title, software creator, and hidden document metadata.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "inspect-permissions",
    name: "Inspect document permissions",
    category: "PDF Security",
    description: "Inspect encryption state, metadata fields, and embedded form structure.",
    supported: true,
    acceptMime: "application/pdf"
  },
  // F. OCR and Text Extraction
  {
    id: "ocr-scanned-pdf",
    name: "OCR scanned PDF",
    category: "OCR and Text Extraction",
    description: "Recognize text from scanned or image-based PDF pages with uncertainty review.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "OCR PDF online"
  },
  {
    id: "searchable-pdf",
    name: "Convert scanned PDF to searchable PDF",
    category: "OCR and Text Extraction",
    description: "Run OCR and embed a selectable text layer into your scanned PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "extract-text",
    name: "Extract text from PDF",
    category: "OCR and Text Extraction",
    description: "Pull full text content page by page for editing or analysis.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "scanned-pdf-to-word",
    name: "Convert scanned PDF to Word",
    category: "OCR and Text Extraction",
    description: "OCR scanned PDF pages and export the recognized text to Word (.docx).",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "extract-text-images",
    name: "Extract text from images",
    category: "OCR and Text Extraction",
    description: "Transcribe text from PNG or JPG photos and scanned receipts.",
    supported: true,
    acceptMime: "image/png,image/jpeg,image/webp"
  },
  {
    id: "multilingual-ocr",
    name: "Multilingual OCR",
    category: "OCR and Text Extraction",
    description: "Extract text from Latin, Devanagari, Arabic, CJK, and European scripts.",
    supported: true,
    acceptMime: "application/pdf,image/png,image/jpeg"
  },
  {
    id: "review-uncertain-ocr",
    name: "Review uncertain OCR results",
    category: "OCR and Text Extraction",
    description: "Highlight low-confidence OCR words so you can verify and edit before export.",
    supported: true,
    acceptMime: "application/pdf,image/png,image/jpeg"
  },
  // G. PDF Quality and Comparison
  {
    id: "detect-damaged",
    name: "Detect damaged PDFs",
    category: "PDF Quality and Comparison",
    description: "Check cross-reference integrity, unreadable streams, and parsing errors.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "PDF repair online"
  },
  {
    id: "check-missing-fonts",
    name: "Check missing fonts",
    category: "PDF Quality and Comparison",
    description: "List every font resource referenced in the PDF and flag inconsistencies.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "detect-blank-pages",
    name: "Detect blank pages",
    category: "PDF Quality and Comparison",
    description: "Spot pages that have zero extractable text or visual ink.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "detect-duplicate-pages",
    name: "Detect duplicate pages",
    category: "PDF Quality and Comparison",
    description: "Identify repeated pages with matching content signatures.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "detect-orientation",
    name: "Detect incorrect page orientation",
    category: "PDF Quality and Comparison",
    description: "Find pages rotated differently from the rest of the document.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "detect-unusual-dimensions",
    name: "Detect unusual page dimensions",
    category: "PDF Quality and Comparison",
    description: "Flag pages that deviate from the primary page size (e.g. A4 vs Letter mix).",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "check-text-quality",
    name: "Check text extraction quality",
    category: "PDF Quality and Comparison",
    description: "Measure character density and detect scanned image-only pages needing OCR.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "check-image-quality",
    name: "Check image quality",
    category: "PDF Quality and Comparison",
    description: "Inspect embedded image operator counts and page resolution coverage.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "broken-structure",
    name: "Identify broken document structure",
    category: "PDF Quality and Comparison",
    description: "Analyze heading flow, spacing, and structural consistency.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "compare-pdfs",
    name: "Compare two PDF versions",
    category: "PDF Quality and Comparison",
    description: "Compare text and page-by-page visual differences between two PDF files.",
    supported: true,
    acceptsMultiple: true,
    acceptMime: "application/pdf",
    seoKeyword: "PDF comparison tool"
  },
  {
    id: "visual-layout-diff",
    name: "Detect visual layout differences",
    category: "PDF Quality and Comparison",
    description: "Compute pixel-level visual diff overlays between original and revised PDFs.",
    supported: true,
    acceptsMultiple: true,
    acceptMime: "application/pdf"
  },
  {
    id: "quality-report",
    name: "Generate a PDF quality report",
    category: "PDF Quality and Comparison",
    description: "Export a verifiable Document Quality & Integrity PDF report.",
    supported: true,
    acceptMime: "application/pdf",
    seoKeyword: "PDF quality checker"
  },
  // H. Additional PDF Utilities
  {
    id: "metadata-viewer",
    name: "PDF metadata viewer",
    category: "Additional PDF Utilities",
    description: "Inspect title, author, creation date, producer, and keyword fields.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "page-counter",
    name: "PDF page counter",
    category: "Additional PDF Utilities",
    description: "Instantly count pages and inspect page size distribution.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "size-checker",
    name: "PDF size checker",
    category: "Additional PDF Utilities",
    description: "Measure total file size, average KB per page, and compression potential.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "info-viewer",
    name: "PDF information viewer",
    category: "Additional PDF Utilities",
    description: "Complete structural summary of fonts, forms, dimensions, and metadata.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "pdf-to-grayscale",
    name: "PDF to grayscale",
    category: "Additional PDF Utilities",
    description: "Convert colour PDF pages into clean monochrome grayscale for printing.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "add-bookmarks",
    name: "Add PDF bookmarks",
    category: "Additional PDF Utilities",
    description: "Insert a structured clickable Table of Contents bookmark page into your PDF.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "remove-bookmarks",
    name: "Remove supported PDF bookmarks",
    category: "Additional PDF Utilities",
    description: "Strip existing PDF outline/bookmark tree references cleanly.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "extract-images",
    name: "Extract images from PDF",
    category: "Additional PDF Utilities",
    description: "Render high-resolution page snapshots and download them as PNGs.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "extract-tables",
    name: "Extract tables from PDF",
    category: "Additional PDF Utilities",
    description: "Detect tabular rows via coordinate clustering and export to CSV / Excel.",
    supported: true,
    acceptMime: "application/pdf"
  },
  {
    id: "generate-reports",
    name: "Generate PDF reports",
    category: "Additional PDF Utilities",
    description: "Create a clean, branded PDF summary report from structured notes or inspection data.",
    supported: true,
    acceptMime: "application/pdf"
  }
];
var TOOL_CATEGORIES = [
  "Organise PDF",
  "Convert PDF",
  "Compress PDF",
  "Edit PDF",
  "PDF Security",
  "OCR and Text Extraction",
  "PDF Quality and Comparison",
  "Additional PDF Utilities"
];

// src/data/toolAccess.ts
function isAnnualOnlyTool(toolId) {
  return MONTHLY_RESTRICTED_DIAGNOSTICS.includes(toolId) || MONTHLY_RESTRICTED_OCR.includes(toolId);
}

// src/seo/routes.ts
var SITE_NAME = "DociPDF";
var SITE_ORIGIN = "https://docipdf.com";
var SITE_LOGO = `${SITE_ORIGIN}/brand/docipdf-logo-primary-transparent.png`;
var SITE_OG_IMAGE = `${SITE_ORIGIN}/og-image.png`;
var SUPPORT_EMAIL = "support@docipdf.com";
var staticPages = [
  {
    path: "/",
    page: "home",
    title: "DociPDF | Online PDF Tools to Merge, Compress & Convert",
    description: "Merge, compress, edit and convert PDFs online with DociPDF. Start with welcome credits, buy pages as needed, or choose a fixed-term plan.",
    h1: "PDF tools that diagnose, repair and prepare every document",
    intro: "DociPDF brings everyday PDF work \u2014 merging, splitting, compressing, converting, editing and OCR \u2014 together with deeper document intelligence: Document DNA diagnosis, Privacy Radar redaction, PDF Trust Check and Layout Memory. Get started with welcome credits, with pay-as-you-go pages and fixed-term plans available.",
    sections: [
      {
        heading: "A complete PDF toolkit in one place",
        body: "Every tool runs in your browser wherever possible, so the file you are working on never has to leave your device. Conversions that need server-side AI (OCR, document diagnosis, repair planning) are processed on our secure backend and are never used for AI training without explicit consent."
      },
      {
        heading: "Beyond conversion: document quality and privacy",
        bullets: [
          "Document DNA scores formatting integrity, blank pages, font embedding and page dimensions.",
          "Document Rescue rebuilds broken or corrupted PDFs and produces a verified repair result.",
          "Privacy Radar finds emails, phone numbers, IDs and financial details, then permanently removes the text layer.",
          "PDF Trust Check verifies digital signatures and flags post-signing edits and hidden content.",
          "Layout Memory compares a new revision against an approved document layout."
        ]
      },
      {
        heading: "How DociPDF charges for work",
        body: "New accounts get five free processing credits. Pay-as-you-go page packs and monthly or annual plans are one-time manual purchases \u2014 there is no auto-renewal, and unused page balances stay until you use them."
      }
    ],
    faqs: [
      {
        q: "Is DociPDF free to try?",
        a: "Yes. Every new account receives five free processing credits with no card required. You only pay when you need more processing capacity."
      },
      {
        q: "Do my documents get uploaded to a server?",
        a: "Most tools \u2014 merging, splitting, compressing, page organisation, editing, image conversion and PDF to Word/Excel \u2014 run entirely in your browser. Only AI-assisted features such as OCR, Document DNA and repair planning send content to our backend for processing."
      },
      {
        q: "Do I need an account to use the tools?",
        a: "You can try selected tools as a guest. Signing in with Google keeps your credits, history and purchased page balance attached to your account."
      },
      {
        q: "Which file types are supported?",
        a: "PDF is supported across the toolkit. Conversion tools also accept DOCX, XLSX, JPG, PNG, TXT and HTML depending on the tool. Each tool page lists its exact input and output formats."
      }
    ],
    related: ["/tools", "/pricing", "/document-dna", "/privacy-radar"],
    changefreq: "weekly",
    priority: 1,
    schemaType: "WebApplication"
  },
  {
    path: "/tools",
    page: "tools",
    title: "All PDF Tools \u2014 Convert, Compress, Edit & Repair PDFs | DociPDF",
    description: "Browse every DociPDF tool: organise PDF pages, convert PDF to Word, Excel or images, compress PDFs, edit and annotate, run OCR, and diagnose document quality.",
    h1: "All DociPDF PDF tools",
    intro: "Browse the full toolkit by category \u2014 organise, convert, compress, edit, secure, OCR, quality-check and utility tools. Each tool page explains what it does, which formats it accepts and how to run it.",
    sections: [
      {
        heading: "Browse by task",
        bullets: [
          "Organise PDF \u2014 merge, split, extract, delete, reorder, rotate, crop, number and stamp pages.",
          "Convert PDF \u2014 PDF to Word, Word to PDF, PDF to Excel, Excel to PDF, images, text and HTML.",
          "Compress PDF \u2014 balanced and strong compression presets with a custom target.",
          "Edit PDF \u2014 text, images, shapes, highlights, comments, watermarks, links and signatures.",
          "PDF Security \u2014 permanent redaction, flattening forms and metadata removal.",
          "OCR and text extraction \u2014 searchable PDFs, scanned PDF to Word and multilingual OCR.",
          "PDF quality and comparison \u2014 damage detection, font checks, layout diff and quality reports.",
          "Additional utilities \u2014 metadata viewer, page counter, size checker, bookmarks and tables."
        ]
      },
      {
        heading: "What every DociPDF tool has in common",
        body: "Tools run locally in your browser wherever technically possible, show the credit cost before you start, and record every completed job in your dashboard history so you can download results again."
      }
    ],
    faqs: [
      {
        q: "How many PDF tools does DociPDF include?",
        a: "The toolkit currently includes more than eighty individual operations across eight categories. A small number of advanced security tools such as PDF encryption are marked as coming soon until native encryption support ships."
      },
      {
        q: "How do I find the right tool?",
        a: "Use the search box on the tools page or the category filters. Every tool also links to related tools for the same job."
      }
    ],
    related: ["/pricing", "/merge-pdf", "/pdf-to-word", "/compress-pdf"],
    changefreq: "weekly",
    priority: 0.9
  },
  {
    path: "/pricing",
    page: "pricing",
    title: "PDF Tool Pricing | Pay per Page and Plans | DociPDF",
    description: "Compare DociPDF plans, processing credit costs and per-use tools. Calculate your pay-as-you-go page total before checkout. One-time payments in INR.",
    h1: "Simple, one-time pricing for document work",
    intro: "Start with welcome processing credits. Buy pages as needed, or choose a fixed-term plan. See the total before checkout. All purchases are one-time.",
    sections: [
      {
        heading: "What you pay for",
        bullets: [
          "Free Starter gives you welcome credits for selected basic tools.",
          "Pay as you go \u2014 buy pages only when you need them; unused pages stay in your account.",
          "Monthly includes a pool of credits for standard PDF tools.",
          "Annual includes plan credits and access to advanced diagnostics and OCR.",
          "Privacy Radar, Layout Memory, Human Document Review, Trust Checker and Signature Checker are priced per use."
        ]
      },
      {
        heading: "Prices and currencies",
        body: "Checkout charges are in INR. Use the page calculator to preview your purchase total and review the final amount before paying."
      }
    ],
    faqs: [
      {
        q: "Is there an automatic renewal?",
        a: "Every DociPDF purchase is a one-time payment. Renew Monthly or Annual manually when you need more access."
      },
      {
        q: "Do unused pages expire?",
        a: "Pay-as-you-go pages stay in your balance until they are used. Subscription credits follow the validity of the plan that granted them."
      },
      {
        q: "Which currencies are supported?",
        a: "Prices are settled in Indian Rupees. The site displays an approximate amount in USD, EUR, GBP, CAD, AUD, SGD, AED, SAR, JPY, CNY, MYR, IDR, BRL and CHF using live exchange rates."
      }
    ],
    related: ["/tools", "/refunds", "/faq", "/contact"],
    changefreq: "weekly",
    priority: 0.9
  },
  {
    path: "/document-dna",
    page: "document-dna",
    title: "Document DNA \u2014 PDF Integrity Diagnosis & Repair Passport | DociPDF",
    description: "Document DNA inspects a PDF for blank pages, inconsistent page sizes, missing font embeddings and OCR quality, then issues a verifiable Repair Passport.",
    h1: "Document DNA: diagnose a PDF before you send it",
    intro: "Document DNA reads the structure of your PDF \u2014 page geometry, fonts, text density, images and blank pages \u2014 produces an integrity score with a plain-English explanation, and exports a Repair Passport you can attach to the repaired file.",
    sections: [
      {
        heading: "What Document DNA checks",
        bullets: [
          "Page dimensions and orientation consistency across the document.",
          "Blank pages and pages with almost no extractable text.",
          "Duplicate pages and repeated content blocks.",
          "Font names, subsetting and embedding problems that break printing.",
          "Text quality indicators that suggest the document is a flat scan.",
          "Form fields, bookmarks and document metadata."
        ]
      },
      {
        heading: "How to run a diagnosis",
        steps: [
          "Open Document DNA and drop a PDF into the upload area.",
          "Wait for the structural inspection to finish \u2014 this runs locally in your browser.",
          "Review the integrity score, detected issues and the explanation for each finding.",
          "Apply the suggested fixes, then export the Repair Passport as a PDF record."
        ]
      }
    ],
    faqs: [
      {
        q: "Does Document DNA modify my original file?",
        a: "No. Diagnosis is read-only. Fixes are applied to a copy that you download separately, and your original file stays untouched."
      },
      {
        q: "What is a Repair Passport?",
        a: "A Repair Passport is a PDF record listing the issues detected, the fixes applied and the resulting integrity score, so a reviewer can see what changed."
      },
      {
        q: "Is Document DNA free?",
        a: "Diagnosis uses processing credits from your plan or free allowance. A Document DNA passport export can also be purchased as a one-off add-on."
      }
    ],
    related: ["/document-rescue", "/trust-check", "/tools", "/pricing"],
    changefreq: "monthly",
    priority: 0.85
  },
  {
    path: "/document-rescue",
    page: "document-rescue",
    title: "Document Rescue \u2014 Repair Corrupted PDF Files Online | DociPDF",
    description: "Repair damaged or corrupted PDFs online. Document Rescue rebuilds broken structures, recovers readable pages and produces a clean, verified output file.",
    h1: "Document Rescue: rebuild a damaged PDF",
    intro: "When a PDF will not open, prints blank pages or fails validation, Document Rescue attempts a structural rebuild: it re-parses objects, recovers readable pages and produces a clean file you can open, print and archive.",
    sections: [
      {
        heading: "Typical problems Document Rescue handles",
        bullets: [
          "Files that fail to open in a reader with a structure or xref error.",
          "Documents that open but print blank or partially blank pages.",
          "PDFs exported by broken generators with damaged object streams.",
          "Files that were truncated during an interrupted download or copy."
        ]
      },
      {
        heading: "How the repair works",
        steps: [
          "Upload the damaged PDF.",
          "DociPDF inspects the object structure and identifies recoverable pages.",
          "A repair plan is generated so you can see what will be rebuilt.",
          "Run the repair and download the recovered document."
        ]
      }
    ],
    faqs: [
      {
        q: "Can every corrupted PDF be repaired?",
        a: "No. If the file contains no recoverable page objects, the damage is not repairable by software. Document Rescue reports what it could and could not recover instead of producing a silently broken file."
      },
      {
        q: "Will the repaired file keep my original formatting?",
        a: "Recovered pages keep their original content streams. Where a font or resource is missing from the damaged file, the repair report lists it so you know what changed."
      }
    ],
    related: ["/document-dna", "/trust-check", "/tools", "/pricing"],
    changefreq: "monthly",
    priority: 0.85
  },
  {
    path: "/privacy-radar",
    page: "privacy-radar",
    title: "Privacy Radar \u2014 Permanent PDF Redaction That Removes Text | DociPDF",
    description: "Find emails, phone numbers, ID numbers and financial details in a PDF, then permanently redact them so the underlying text cannot be copied or searched.",
    h1: "Privacy Radar: real redaction, not a black box",
    intro: "Drawing a black rectangle over text does not remove it \u2014 the characters stay selectable and copyable underneath. Privacy Radar detects sensitive values, then rebuilds the page so the redacted text is genuinely gone.",
    sections: [
      {
        heading: "What Privacy Radar detects",
        bullets: [
          "Email addresses and phone numbers.",
          "Identification numbers and account references.",
          "Financial details such as card-like and invoice reference patterns.",
          "Names and addresses flagged during the AI review pass."
        ]
      },
      {
        heading: "Why permanent redaction matters",
        body: "A redaction that only covers text can be defeated by selecting the page, copying it, or running a text extraction tool. Privacy Radar applies redaction at the content-stream level, so the removed characters are not present in the exported file."
      },
      {
        heading: "How to redact a document",
        steps: [
          "Upload the PDF and run the detection pass.",
          "Review every finding and uncheck anything that must stay visible.",
          "Apply the redaction to generate a new, cleaned PDF.",
          "Download the redacted file and keep the original separately."
        ]
      }
    ],
    faqs: [
      {
        q: "Is a black rectangle enough to redact a PDF?",
        a: "No. A shape drawn over text leaves the original characters in the file. Anyone can select the text or extract it. Privacy Radar removes the text itself, not just its visibility."
      },
      {
        q: "Can redacted content be recovered?",
        a: "The redacted output is rebuilt without the removed characters, so the redacted values are not recoverable from that file. Always keep the original in a secure location if you need it."
      },
      {
        q: "Does Privacy Radar send my document to an AI model?",
        a: "Pattern-based detection runs locally. When you run the optional AI review pass, page text is sent to our backend for classification and is not used for model training."
      }
    ],
    related: ["/trust-check", "/remove-metadata", "/document-dna", "/pricing"],
    changefreq: "monthly",
    priority: 0.85
  },
  {
    path: "/trust-check",
    page: "trust-check",
    title: "PDF Trust Check \u2014 Verify Signatures and Detect Tampering | DociPDF",
    description: "Check whether a PDF was modified after signing, verify digital signature integrity, and expose hidden text, JavaScript and metadata tricks in the document.",
    h1: "PDF Trust Check: is this document really untouched?",
    intro: "PDF Trust Check examines a signed or sensitive PDF for post-signature edits, incremental updates, hidden layers, embedded JavaScript and metadata inconsistencies, so you can see whether the document is what it claims to be.",
    sections: [
      {
        heading: "What Trust Check inspects",
        bullets: [
          "Digital signature fields and their byte-range coverage.",
          "Incremental updates applied after the signature was created.",
          "Hidden or invisible text layers and white-on-white content.",
          "Embedded JavaScript actions and automatic launch behaviour.",
          "Metadata, producer and modification-date inconsistencies.",
          "Suspicious annotations and form-field changes."
        ]
      },
      {
        heading: "Reading the result",
        body: "Trust Check reports each finding with a severity and a short explanation. A clean result means no post-signing edits were detected in the inspected areas \u2014 it is a technical inspection, not a legal opinion."
      }
    ],
    faqs: [
      {
        q: "Can Trust Check tell me if a signature is legally valid?",
        a: "No. It performs a technical inspection of the file structure and signature coverage. Legal validity depends on the signing certificate, jurisdiction and your agreement terms."
      },
      {
        q: "What does a post-signing edit look like?",
        a: "A PDF can be updated incrementally after signing. Trust Check reports those updates and whether they fall inside or outside the signed byte range."
      }
    ],
    related: ["/document-dna", "/privacy-radar", "/document-rescue", "/pricing"],
    changefreq: "monthly",
    priority: 0.85
  },
  {
    path: "/layout-memory",
    page: "layout-memory",
    title: "Layout Memory \u2014 Compare PDF Revisions for Layout Drift | DociPDF",
    description: "Save an approved document layout, then compare new revisions for changes in margins, fonts, headings and table structure before anything is published.",
    h1: "Layout Memory: catch layout drift between revisions",
    intro: "Layout Memory stores the structural fingerprint of an approved document \u2014 page geometry, fonts, heading hierarchy, margins and tables \u2014 then compares each new revision against it and reports exactly what moved.",
    sections: [
      {
        heading: "What gets compared",
        bullets: [
          "Page size, orientation and margin consistency.",
          "Font families, sizes and heading hierarchy.",
          "Heading text changes between revisions.",
          "Table count and structural hints.",
          "Page count and blank-page differences."
        ]
      },
      {
        heading: "Typical use cases",
        body: "Brand and legal teams use Layout Memory to confirm that a regenerated contract, invoice template or report still matches the approved layout before it is sent to a client."
      }
    ],
    faqs: [
      {
        q: "Does Layout Memory store my documents?",
        a: "It stores a structural profile \u2014 fonts, dimensions, headings and counts \u2014 not the document content itself."
      },
      {
        q: "Can I compare more than two revisions?",
        a: "You can keep multiple saved layout profiles and compare any new file against the profile you select."
      }
    ],
    related: ["/document-dna", "/compare-pdfs", "/trust-check", "/pricing"],
    changefreq: "monthly",
    priority: 0.8
  },
  {
    path: "/how-it-works",
    page: "how-it-works",
    title: "How DociPDF Works \u2014 Processing, Credits and Privacy | DociPDF",
    description: "How DociPDF processes documents: browser-side tools, server-side AI features, credit costs, file size limits and what happens to your files after processing.",
    h1: "How DociPDF works",
    intro: "DociPDF separates work that can run safely in your browser from work that needs server-side AI. This page explains which is which, how credits are charged and what happens to your files.",
    sections: [
      {
        heading: "Step 1 \u2014 choose a tool and upload",
        body: "Open a tool, drop in a file and DociPDF inspects it before processing: page count, page size, text density and detected problems. The credit cost is shown before you run anything."
      },
      {
        heading: "Step 2 \u2014 process",
        bullets: [
          "Browser-side tools (merge, split, organise, compress, edit, convert, redact) run locally using WebAssembly and JavaScript. The file does not leave your device.",
          "Server-side AI tools (OCR, Document DNA analysis, repair planning) send only the pages required for analysis to our backend.",
          "Every completed job is recorded in your dashboard history with its output size and summary."
        ]
      },
      {
        heading: "Step 3 \u2014 download and keep the record",
        body: "Results download directly to your device. Processing history and credit transactions are stored against your account so you can audit what was charged and when."
      },
      {
        heading: "File limits and credits",
        body: "Free accounts can process files up to 50 MB; paid plans raise this to 100 MB. Each tool consumes credits according to its processing level \u2014 basic, standard, advanced or intensive \u2014 and the cost is displayed before you run it."
      }
    ],
    faqs: [
      {
        q: "Are my files stored on DociPDF servers?",
        a: "Browser-side tools never upload your file. For AI-assisted tools, only the pages needed for analysis are transmitted and they are not retained as document storage. Processing history records metadata such as file name, size and summary."
      },
      {
        q: "What happens if processing fails?",
        a: "A failed job does not grant a result and the failure is recorded in your history. If a charge was taken for a job that produced no output, contact support with the job details."
      }
    ],
    related: ["/tools", "/pricing", "/security", "/faq"],
    changefreq: "monthly",
    priority: 0.8
  },
  {
    path: "/reviews",
    page: "reviews",
    title: "Customer Reviews and Feedback | DociPDF",
    description: "Read moderated customer feedback about DociPDF document tools, and submit your own review of a tool you have used.",
    h1: "Customer reviews",
    intro: "Reviews are submitted by signed-in users and published only after moderation. We do not display invented testimonials or purchased ratings.",
    sections: [
      {
        heading: "How reviews work",
        bullets: [
          "Any signed-in user can submit a review with a rating and a written comment.",
          "Reviews appear publicly only after admin approval and with the author\u2019s consent.",
          "Admin responses are shown alongside the review when provided."
        ]
      }
    ],
    faqs: [
      {
        q: "Why is my review not visible yet?",
        a: "Reviews are moderated before publication to remove spam and abusive content. Once approved with public consent, the review appears on this page."
      }
    ],
    related: ["/tools", "/contact", "/about"],
    changefreq: "weekly",
    priority: 0.6
  },
  {
    path: "/contact",
    page: "contact",
    title: "Contact DociPDF \u2014 Support and Custom Document Requests",
    description: "Contact the DociPDF team for support, custom PDF requirements, document repair requests or business enquiries.",
    h1: "Contact DociPDF",
    intro: "Send a support question, a custom document requirement or a business enquiry. Requests are recorded in our system and routed to the team inbox.",
    sections: [
      {
        heading: "What you can send us",
        bullets: [
          "Technical support for a tool or an account.",
          "A custom PDF requirement or batch document job.",
          "A document repair request for a file that will not open.",
          "Payment, refund or invoice questions.",
          "Business and partnership enquiries."
        ]
      },
      {
        heading: "Response times",
        body: "Support requests are reviewed in the order received. Include the tool name, the file type and any error message you saw so we can reproduce the problem quickly."
      }
    ],
    faqs: [
      {
        q: "Can I send a confidential document for review?",
        a: "Only send a document when it is necessary to resolve your issue, and remove anything you are not comfortable sharing. Human Review requests are handled under the terms shown on that page."
      }
    ],
    related: ["/faq", "/human-review", "/security"],
    changefreq: "monthly",
    priority: 0.7,
    schemaType: "ContactPage"
  },
  {
    path: "/human-review",
    page: "human-review",
    title: "Human Document Review Service | DociPDF",
    description: "Request a specialist human review for complex layouts, legal formatting or critical documents that automated tools cannot resolve.",
    h1: "Human document review",
    intro: "Some documents need a person, not a parser. The Human Review service pairs automated diagnosis with a specialist review of layout, formatting and repair decisions.",
    sections: [
      {
        heading: "When human review makes sense",
        bullets: [
          "A critical contract or filing where formatting must be exact.",
          "A damaged document that automated repair could only partially recover.",
          "A scanned archive that needs OCR accuracy checks on key pages.",
          "A layout that must match an approved template precisely."
        ]
      },
      {
        heading: "How the request works",
        steps: [
          "Describe the document and the outcome you need.",
          "Confirm the per-use price shown at checkout.",
          "Our team reviews the file and records findings against your order.",
          "You receive a completion summary and the reviewed output."
        ]
      }
    ],
    faqs: [
      {
        q: "Is human review included in my plan?",
        a: "No. Human Review is a per-use service and is priced separately from plans and page packs."
      }
    ],
    related: ["/contact", "/document-rescue", "/pricing"],
    changefreq: "monthly",
    priority: 0.7
  },
  {
    path: "/about",
    page: "about",
    title: "About DociPDF \u2014 Document Repair and Privacy Tools",
    description: "DociPDF builds document tools that diagnose problems, repair files and protect sensitive information \u2014 with processing that stays on your device wherever possible.",
    h1: "About DociPDF",
    intro: "DociPDF is a document toolkit built around a simple idea: most PDF problems are diagnosable, and most document work should not require uploading a confidential file to a stranger\u2019s server.",
    sections: [
      {
        heading: "What we build",
        bullets: [
          "Practical PDF tools for everyday document work.",
          "Diagnostics that explain why a document is broken, not just that it is.",
          "Privacy tooling that removes data instead of hiding it.",
          "Verification tools that show whether a document changed after signing."
        ]
      },
      {
        heading: "How we work",
        body: "Tools run in the browser by default. Server-side processing is limited to features that genuinely need it, such as AI OCR and document diagnosis. We publish what we collect and what we do not."
      }
    ],
    faqs: [],
    related: ["/how-it-works", "/security", "/contact", "/tools"],
    changefreq: "monthly",
    priority: 0.7,
    schemaType: "AboutPage"
  },
  {
    path: "/faq",
    page: "faq",
    title: "Help Centre and Frequently Asked Questions | DociPDF",
    description: "Answers about DociPDF tools, credits, file limits, redaction, repairs, accounts and payments.",
    h1: "Help centre",
    intro: "Answers to the questions we receive most often about tools, credits, file limits, privacy and payments.",
    sections: [
      {
        heading: "Credits and plans",
        bullets: [
          "New accounts start with five free processing credits.",
          "Pay-as-you-go purchases add pages that stay in your balance until used.",
          "Plans grant a credit pool valid for 30 or 365 days, and never renew automatically."
        ]
      },
      {
        heading: "Files and limits",
        bullets: [
          "Free accounts can process files up to 50 MB; paid plans raise the limit to 100 MB.",
          "Most tools accept PDF; conversion tools also accept DOCX, XLSX, JPG, PNG, TXT and HTML.",
          "Encrypted PDFs cannot be processed until the encryption tools ship."
        ]
      },
      {
        heading: "Accounts and data",
        bullets: [
          "Sign in with Google to keep credits, history and purchases attached to your account.",
          "Processing history stores file names, sizes and summaries \u2014 not the documents themselves.",
          "You can request account and data deletion through the contact page."
        ]
      }
    ],
    faqs: [
      {
        q: "How do I get more credits?",
        a: "Open the pricing page and buy a page pack or a plan. Purchases are one-time manual payments and are credited to your account immediately after confirmation."
      },
      {
        q: "Why did a tool refuse my file?",
        a: "The most common reasons are an unsupported file type, a file above the size limit, or a PDF that is encrypted or badly damaged. The error message names the reason."
      },
      {
        q: "How do I delete my account?",
        a: "Send a deletion request from the contact page using the email address on the account, and the team will process it."
      }
    ],
    related: ["/how-it-works", "/pricing", "/contact", "/security"],
    changefreq: "monthly",
    priority: 0.75
  },
  {
    path: "/security",
    page: "security",
    title: "Security and Data Handling | DociPDF",
    description: "How DociPDF handles documents, accounts and payments: browser-side processing, HTTPS, access control, and what is and is not stored.",
    h1: "Security and data handling",
    intro: "This page describes how DociPDF processes and protects documents, accounts and payment information, and what you should expect when you upload a file.",
    sections: [
      {
        heading: "Transport and access",
        bullets: [
          "All traffic is served over HTTPS with HSTS enabled.",
          "Administrative routes require a verified account with an administrator role.",
          "Database access is enforced by server-side security rules, not only by the interface."
        ]
      },
      {
        heading: "Document handling",
        bullets: [
          "Browser-side tools process files locally; nothing is uploaded.",
          "AI-assisted tools transmit only the pages required for analysis.",
          "Documents are not published, indexed or shared between accounts.",
          "Processing history stores metadata, not document contents."
        ]
      },
      {
        heading: "Payments",
        bullets: [
          "Card and payment credentials are never stored by DociPDF.",
          "Prices are recalculated on the server before any charge is confirmed.",
          "Every payment record carries a server-side verification signature."
        ]
      }
    ],
    faqs: [
      {
        q: "Do you train AI models on my documents?",
        a: "No. Documents are not used for model training without explicit informed consent."
      }
    ],
    related: ["/privacy", "/how-it-works", "/contact"],
    changefreq: "monthly",
    priority: 0.6
  },
  {
    path: "/privacy",
    page: "privacy",
    title: "Privacy Policy | DociPDF",
    description: "What DociPDF collects, how documents and account data are handled, and the choices available to you.",
    h1: "Privacy policy",
    intro: "This policy explains what DociPDF collects when you use the site, why it is collected and how long it is kept.",
    sections: [
      {
        heading: "Information we collect",
        bullets: [
          "Account details from Google sign-in: name, email address and account identifier.",
          "Processing metadata: tool used, file name, file size, page count and result summary.",
          "Purchase records: item purchased, amount, currency and status.",
          "Aggregate analytics about site usage."
        ]
      },
      {
        heading: "Information we do not collect",
        bullets: [
          "Document contents from browser-side tools.",
          "Card numbers or payment credentials.",
          "Passwords \u2014 authentication is handled by Google."
        ]
      },
      {
        heading: "Your choices",
        body: "You can request access to, correction of, or deletion of your account data through the contact page. Analytics cookies can be blocked in your browser without losing access to the tools."
      }
    ],
    faqs: [],
    related: ["/terms", "/security", "/contact"],
    changefreq: "yearly",
    priority: 0.4
  },
  {
    path: "/terms",
    page: "terms",
    title: "Terms and Conditions | DociPDF",
    description: "The terms that govern use of the DociPDF platform and document tools.",
    h1: "Terms and conditions",
    intro: "These terms govern your use of DociPDF, including the tools, plans and services offered on this site.",
    sections: [
      {
        heading: "Using the service",
        bullets: [
          "You must have the right to process any document you upload.",
          "You may not use DociPDF to process unlawful content.",
          "Automated abuse of the API or processing limits may result in suspension."
        ]
      },
      {
        heading: "Credits and payments",
        bullets: [
          "Credits and page balances are non-transferable.",
          "Purchases are one-time and do not renew automatically.",
          "Refunds follow the refund policy."
        ]
      },
      {
        heading: "Availability and liability",
        body: "Tools are provided as-is. Always keep an original copy of any document before processing it. DociPDF is not liable for data loss caused by processing a file without a backup."
      }
    ],
    faqs: [],
    related: ["/privacy", "/refunds", "/contact"],
    changefreq: "yearly",
    priority: 0.4
  },
  {
    path: "/refunds",
    page: "refunds",
    title: "Refund Policy | DociPDF",
    description: "When DociPDF refunds a purchase, how to request one, and how long it takes.",
    h1: "Refund policy",
    intro: "This policy explains when a DociPDF purchase can be refunded and how to request it.",
    sections: [
      {
        heading: "When a refund applies",
        bullets: [
          "A payment was taken but no credits or plan were granted.",
          "A paid processing job failed to produce any output.",
          "A duplicate charge occurred for the same purchase."
        ]
      },
      {
        heading: "When a refund does not apply",
        bullets: [
          "Credits that were already consumed by successful processing.",
          "A purchase where the output was produced but did not match an expectation the tool never claimed."
        ]
      },
      {
        heading: "How to request a refund",
        body: "Send the payment reference and the account email through the contact page. Approved refunds are returned to the original payment method."
      }
    ],
    faqs: [],
    related: ["/pricing", "/terms", "/contact"],
    changefreq: "yearly",
    priority: 0.4
  },
  {
    path: "/blog",
    page: "blog",
    title: "DociPDF Journal \u2014 PDF Guides, Tutorials and Blog",
    description: "Practical guides on PDF repair, redaction, OCR, document quality and privacy from the DociPDF team.",
    h1: "DociPDF Journal",
    intro: "Practical guides on PDF reliability, redaction safety and clean document engineering \u2014 written from the problems our tools are built to solve.",
    sections: [
      {
        heading: "What we publish",
        bullets: [
          "How-to guides for specific document problems.",
          "Explanations of PDF structure, fonts and layout failures.",
          "Privacy and redaction guidance.",
          "OCR accuracy and scanning workflows."
        ]
      }
    ],
    faqs: [],
    related: ["/tools", "/document-dna", "/privacy-radar"],
    changefreq: "daily",
    priority: 0.8
  }
];
var CATEGORY_FORMATS = {
  "Organise PDF": { in: "PDF", out: "PDF" },
  "Convert PDF": { in: "PDF, DOCX, XLSX, JPG, PNG, TXT or HTML (depending on the tool)", out: "PDF, DOCX, XLSX, images or plain text" },
  "Compress PDF": { in: "PDF", out: "PDF" },
  "Edit PDF": { in: "PDF", out: "PDF" },
  "PDF Security": { in: "PDF", out: "PDF" },
  "OCR and Text Extraction": { in: "PDF, JPG or PNG", out: "PDF with a text layer, DOCX or plain text" },
  "PDF Quality and Comparison": { in: "PDF", out: "On-screen report, PDF report or JSON summary" },
  "Additional PDF Utilities": { in: "PDF", out: "PDF, images, text or an on-screen report" }
};
var TOOL_COPY = {
  "merge-pdf": {
    searchDescription: "Combine multiple PDF documents into one file online. Arrange them in order and merge in your browser with DociPDF. See the credit cost before you run it.",
    purpose: "combine several PDF files into one document in the exact order you choose",
    steps: [
      "Drop two or more PDF files into the upload area.",
      "Drag the file cards to set the merge order.",
      "Run Merge PDF \u2014 the files are combined in your browser.",
      "Download the merged document."
    ],
    benefits: [
      "Files are merged locally, so nothing is uploaded.",
      "No page limit beyond the per-file size limit.",
      "Original page quality is preserved \u2014 pages are copied, not re-rendered."
    ],
    faqs: [
      { q: "How many PDFs can I merge at once?", a: "You can merge as many files as your device memory allows, provided each file is within the size limit. Each file counts toward the same processing job." },
      { q: "Does merging reduce quality?", a: "No. Pages are copied from the source documents into the new file, so text and images keep their original quality." },
      { q: "Can I change the page order?", a: "Yes \u2014 reorder the file cards before running the merge. To interleave pages from different files, merge first and then use Reorder PDF pages." }
    ],
    priority: 0.9
  },
  "split-pdf": {
    searchDescription: "Split a PDF by page range or separate it into individual pages. Download the resulting PDFs in a ZIP file with DociPDF.",
    purpose: "split one PDF into several documents by page range or one file per page",
    steps: [
      "Upload the PDF you want to split.",
      "Enter page ranges such as 1-3, 4-8, 9.",
      "Run Split PDF to generate the parts.",
      "Download the ZIP containing every split file."
    ],
    faqs: [
      { q: "What range format is supported?", a: "Comma-separated ranges and single pages, for example 1-3, 5, 8-10. Ranges are validated against the real page count before processing." },
      { q: "Can I extract one page only?", a: "Yes. Enter that single page number, or use Extract PDF pages which gives you a visual page picker." }
    ],
    priority: 0.9
  },
  "compress-pdf": {
    searchDescription: "Reduce PDF file size for email or upload. Try DociPDF compression in your browser and compare the original and output sizes before downloading.",
    purpose: "reduce PDF file size while keeping text sharp and images usable",
    steps: [
      "Upload the PDF.",
      "Choose a compression preset \u2014 balanced, strong or custom.",
      "Run compression and compare the before and after size.",
      "Download the smaller file."
    ],
    benefits: [
      "Compression runs in your browser.",
      "The original file is never modified.",
      "You see the size reduction before downloading."
    ],
    faqs: [
      { q: "How much smaller will my PDF get?", a: "It depends on the content. Image-heavy scans typically shrink the most; text-only PDFs that are already optimised may shrink very little." },
      { q: "Will text become blurry?", a: "No. Text stays as text. Compression targets image data and redundant structure, not character rendering." }
    ],
    priority: 0.9
  },
  "pdf-to-word": {
    searchDescription: "Convert PDF to editable Word (.docx) online. Extract text in your browser with DociPDF. For scanned documents, apply OCR before converting.",
    purpose: "turn a PDF into an editable Word .docx document",
    steps: [
      "Upload the PDF.",
      "Run PDF to Word \u2014 text and structure are extracted in your browser.",
      "Download the generated .docx file.",
      "Open it in Word, Google Docs or LibreOffice and edit."
    ],
    faqs: [
      { q: "Will the Word file look exactly like the PDF?", a: "Text, headings and reading order are preserved. Complex multi-column layouts, floating graphics and exact font placement may need manual adjustment in Word \u2014 no converter can guarantee pixel-identical reflow." },
      { q: "Does this work on scanned PDFs?", a: "A scanned PDF has no text layer to extract. Run OCR on it first (OCR scanned PDF or Searchable PDF), then convert." },
      { q: "Is my document uploaded?", a: "No. Text extraction for PDF to Word happens locally in your browser." }
    ],
    priority: 0.95
  },
  "word-to-pdf": {
    searchDescription: "Convert Word (.docx) to PDF online for sharing or printing. Open the converter with DociPDF and see the credit cost before you process the file.",
    purpose: "convert a Word .docx document into a clean, portable PDF",
    steps: [
      "Upload the .docx file.",
      "Run Word to PDF to render the content.",
      "Download the PDF."
    ],
    faqs: [
      { q: "Which Word formats are supported?", a: "Modern .docx files. Legacy .doc files should be saved as .docx first." },
      { q: "Are images and tables kept?", a: "Paragraph text, headings, lists and embedded images are carried into the PDF. Very complex layouts may need light adjustment." }
    ],
    priority: 0.9
  },
  "pdf-to-excel": {
    searchDescription: "Extract tables from a text-based PDF into Excel (.xlsx). Convert in your browser with DociPDF and check the extracted rows in your spreadsheet.",
    purpose: "extract tabular data from a PDF into an .xlsx spreadsheet",
    steps: [
      "Upload the PDF containing tables.",
      "Run PDF to Excel.",
      "Download the .xlsx workbook and check the extracted rows."
    ],
    faqs: [
      { q: "How accurate is table extraction?", a: "Extraction works best on PDFs with ruled tables and a real text layer. Scanned tables need OCR first, and merged cells may need cleanup in Excel." }
    ],
    priority: 0.85
  },
  "excel-to-pdf": {
    purpose: "convert an .xlsx workbook into a PDF document",
    steps: ["Upload the .xlsx file.", "Run Excel to PDF.", "Download the PDF."],
    priority: 0.8
  },
  "pdf-to-jpg": {
    searchDescription: "Convert PDF pages into JPG images online and download them together in a ZIP file. DociPDF processes the conversion in your browser.",
    purpose: "render PDF pages as high-quality JPG images",
    steps: [
      "Upload the PDF.",
      "Run PDF to JPG.",
      "Download the ZIP containing one image per page."
    ],
    faqs: [
      { q: "What resolution are the images?", a: "Pages are rendered at a scale suitable for screen use and light printing. Increase the render scale if you need larger images." }
    ],
    priority: 0.85
  },
  "jpg-to-pdf": {
    searchDescription: "Turn one or more JPG images into a PDF. Arrange them in order, then download a combined document with DociPDF.",
    purpose: "combine JPG images into a single PDF",
    steps: [
      "Upload one or more JPG files.",
      "Reorder the images if needed.",
      "Run JPG to PDF and download the result."
    ],
    faqs: [
      { q: "Does image quality drop?", a: "Images are embedded at their original resolution; only the container changes to PDF." }
    ],
    priority: 0.85
  },
  "add-text": {
    purpose: "add text to a PDF at a chosen position, size and colour",
    steps: [
      "Upload the PDF.",
      "Pick the page and position, then type the text.",
      "Run the edit and download the updated PDF."
    ],
    priority: 0.85
  },
  "redact-pdf": {
    purpose: "permanently remove sensitive text from a PDF instead of covering it",
    steps: [
      "Upload the PDF.",
      "Run detection, or select the values to remove.",
      "Apply redaction to rebuild the page without that text.",
      "Download the redacted file."
    ],
    faqs: [
      { q: "Is this different from drawing a black box?", a: "Yes. A black box leaves the text in the file and it can still be copied. Redaction here removes the characters from the exported document." }
    ],
    priority: 0.85
  },
  "ocr-scanned-pdf": {
    purpose: "add a real text layer to a scanned PDF so it becomes searchable and copyable",
    steps: [
      "Upload the scanned PDF.",
      "Choose the document language (or auto-detect).",
      "Run OCR \u2014 pages are recognised by our AI OCR service.",
      "Download the searchable PDF and review uncertain segments."
    ],
    benefits: [
      "Uncertain segments are reported instead of silently guessed.",
      "The original page image is preserved under the new text layer."
    ],
    faqs: [
      { q: "Which languages are supported?", a: "Auto-detect plus English, Spanish, French, German, Hindi/Devanagari, Arabic, Japanese and Chinese are available in the language selector." },
      { q: "Is OCR processed on a server?", a: "Yes. OCR is an AI-assisted feature, so the pages being recognised are sent to our backend for processing. They are not used for model training." }
    ],
    priority: 0.9
  },
  "searchable-pdf": {
    purpose: "create a searchable copy of a scanned PDF with a verified text layer",
    priority: 0.85
  },
  "compare-pdfs": {
    purpose: "compare two PDF revisions and list what changed page by page",
    steps: [
      "Upload the original PDF and the revised PDF.",
      "Run the comparison.",
      "Review the per-page difference report and the overall visual difference percentage."
    ],
    faqs: [
      { q: "What does the difference percentage mean?", a: "It is the measured visual difference between matching pages. It helps you prioritise which pages need a human look." }
    ],
    priority: 0.8
  },
  "remove-metadata": {
    purpose: "strip author, producer, creation and modification metadata from a PDF before sharing it",
    steps: ["Upload the PDF.", "Run Remove metadata.", "Download the cleaned file."],
    faqs: [
      { q: "What exactly is removed?", a: "Document information dictionary entries such as author, title, subject, keywords, creator, producer and the XMP metadata stream. Page content is untouched." }
    ],
    priority: 0.8
  },
  "page-counter": {
    purpose: "count pages instantly and see the page size and orientation breakdown",
    priority: 0.7
  },
  "remove-blank-pages": {
    purpose: "detect and delete empty pages that waste paper and confuse readers",
    priority: 0.75
  },
  "rotate-pages": {
    purpose: "fix sideways or upside-down pages with a 90, 180 or 270 degree rotation",
    priority: 0.75
  },
  "protect-pdf": {}
};
var TOOL_SLUG_OVERRIDES = {
  "add-text": "edit-pdf",
  "rotate-pages": "rotate-pdf",
  "ocr-scanned-pdf": "ocr-pdf",
  "add-watermarks": "watermark-pdf",
  "add-digital-signatures": "sign-pdf",
  "text-to-pdf": "text-to-pdf"
};
function slugForTool(toolId) {
  return TOOL_SLUG_OVERRIDES[toolId] || toolId;
}
function titleCaseToolName(tool) {
  return tool.name;
}
function buildToolPage(tool) {
  if (!tool.supported) return null;
  const copy = TOOL_COPY[tool.id] || {};
  const formats = CATEGORY_FORMATS[tool.category];
  const purpose = copy.purpose || tool.description.replace(/\.$/, "").toLowerCase();
  const path3 = `/${slugForTool(tool.id)}`;
  const advancedAccess = isAnnualOnlyTool(tool.id);
  const steps = copy.steps || [
    `Open ${tool.name} and upload your file.`,
    "Review the detected file details and the credit cost shown before processing.",
    `Run ${tool.name} and wait for the result panel.`,
    "Download the output file. Your original file is never modified."
  ];
  const faqs = [
    ...copy.faqs || [],
    {
      q: `How much does ${tool.name} cost?`,
      a: advancedAccess ? "This tool is part of an advanced tool group. Check Pricing for plan access and see the processing credit cost before starting." : "The tool shows its processing cost before you start. Use an eligible credit balance or available purchased pages, depending on your access."
    },
    {
      q: `What file size does ${tool.name} accept?`,
      a: "The upload area shows the file-size limit for your plan. Split or compress larger files first."
    }
  ];
  const sections = [
    {
      heading: `What ${tool.name} does`,
      body: `${titleCaseToolName(tool)} lets you ${purpose}. ${tool.description}`
    },
    {
      heading: `How to ${tool.name.toLowerCase()} online`,
      steps
    },
    {
      heading: "Supported formats and limits",
      bullets: [
        `Input: ${copy.formatsIn || formats.in}.`,
        `Output: ${copy.formatsOut || formats.out}.`,
        "The upload area displays your file-size limit.",
        "Encrypted PDFs must be decrypted before processing."
      ]
    },
    {
      heading: "Privacy and security",
      body: tool.category === "OCR and Text Extraction" ? "OCR is an AI-assisted feature, so the pages being recognised are sent to our backend over HTTPS for processing. Documents are not used for model training and are not published or shared between accounts." : "This tool runs locally in your browser using WebAssembly and JavaScript. Your file is not uploaded to a server, so the document stays on your device. Keep a copy of the original before processing."
    }
  ];
  if (copy.benefits?.length) {
    sections.push({ heading: `Why use DociPDF for ${tool.name.toLowerCase()}`, bullets: copy.benefits });
  }
  if (copy.extra) sections.push(copy.extra);
  const sameCategory = TOOLS_CATALOG.filter(
    (t) => t.supported && t.category === tool.category && t.id !== tool.id
  ).slice(0, 4).map((t) => `/${slugForTool(t.id)}`);
  return {
    path: path3,
    page: "tool-workspace",
    toolId: tool.id,
    title: `${tool.name} Online | ${SITE_NAME}`,
    description: copy.searchDescription ?? truncate(
      `${capitalise(purpose)} with DociPDF. ${tool.description} No installation required, and processing runs ${tool.category === "OCR and Text Extraction" ? "on our secure OCR service" : "in your browser"}.`,
      158
    ),
    h1: `${tool.name} online`,
    intro: `${capitalise(purpose)}. ${tool.description}`,
    sections,
    faqs,
    related: [...sameCategory, "/pricing"],
    breadcrumb: [
      { name: "Home", path: "/" },
      { name: "All PDF tools", path: "/tools" },
      { name: tool.name, path: path3 }
    ],
    changefreq: "monthly",
    priority: copy.priority ?? 0.7,
    indexable: true,
    schemaType: "WebApplication"
  };
}
function capitalise(value) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function truncate(value, max) {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, "")}\u2026`;
}
var normalisePath = (path3) => {
  if (!path3 || path3 === "/") return "/";
  const trimmed = path3.split("?")[0].split("#")[0].replace(/\/+$/, "");
  return trimmed.startsWith("/") ? trimmed || "/" : `/${trimmed}`;
};
var STATIC_SEO_PAGES = staticPages.map((seed) => ({
  ...seed,
  breadcrumb: seed.path === "/" ? [{ name: "Home", path: "/" }] : [
    { name: "Home", path: "/" },
    { name: seed.breadcrumbLabel || seed.h1.replace(/\s*[:—-].*$/, ""), path: seed.path }
  ],
  indexable: true,
  schemaType: seed.schemaType || "WebPage"
}));
var TOOL_SEO_PAGES = TOOLS_CATALOG.map(buildToolPage).filter(
  (p) => Boolean(p)
);
var SEO_PAGES = [...STATIC_SEO_PAGES, ...TOOL_SEO_PAGES];
var SEO_BY_PATH = /* @__PURE__ */ new Map();
for (const page of SEO_PAGES) {
  SEO_BY_PATH.set(normalisePath(page.path), page);
}
var SEO_BY_TOOL_ID = /* @__PURE__ */ new Map();
for (const page of TOOL_SEO_PAGES) {
  if (page.toolId) SEO_BY_TOOL_ID.set(page.toolId, page);
}
var SEO_BY_ROUTE = /* @__PURE__ */ new Map();
for (const page of STATIC_SEO_PAGES) {
  SEO_BY_ROUTE.set(page.page, page);
}
function getSeoPage(path3) {
  return SEO_BY_PATH.get(normalisePath(path3)) || null;
}
function canonicalUrl(path3) {
  const clean = normalisePath(path3);
  return clean === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${clean}`;
}
var LEGACY_TOOL_SLUGS = {
  "rotate-pages": "rotate-pdf",
  "ocr-scanned-pdf": "ocr-pdf",
  "add-watermarks": "watermark-pdf",
  "add-digital-signatures": "sign-pdf"
};
for (const [legacySlug, canonicalSlug] of Object.entries(LEGACY_TOOL_SLUGS)) {
  const owner = TOOLS_CATALOG.find((t) => t.supported && slugForTool(t.id) === legacySlug);
  if (owner) {
    throw new Error(
      `SEO route conflict: tool "${owner.id}" is published at /${legacySlug} but /${legacySlug} is also a legacy redirect to /${canonicalSlug}.`
    );
  }
}
var TOOL_ID_BY_SLUG = /* @__PURE__ */ new Map();
for (const tool of TOOLS_CATALOG) {
  if (tool.supported) TOOL_ID_BY_SLUG.set(slugForTool(tool.id), tool.id);
  else TOOL_ID_BY_SLUG.set(tool.id, tool.id);
}
function legacyPathRedirect(pathname, search) {
  const fromQuery = legacyRedirect(search);
  if (fromQuery) return fromQuery;
  const clean = normalisePath(pathname);
  if (pathname.length > 1 && pathname.endsWith("/")) {
    const stripped = pathname.replace(/\/+$/, "");
    if (stripped && SEO_BY_PATH.has(stripped)) return stripped;
    const legacy2 = LEGACY_TOOL_SLUGS[stripped.replace(/^\//, "")];
    if (legacy2) return `/${legacy2}`;
    return stripped || "/";
  }
  const legacy = LEGACY_TOOL_SLUGS[clean.replace(/^\//, "")];
  if (legacy) return `/${legacy}`;
  return null;
}
function hasOnlyTrackingParams(search) {
  if (!search || search === "?") return false;
  const params = new URLSearchParams(search);
  const keys = Array.from(params.keys());
  if (!keys.length) return false;
  return keys.every((k) => /^(utm_[a-z]+|fbclid|gclid|ref|source)$/i.test(k));
}
function legacyRedirect(search) {
  const params = new URLSearchParams(search);
  const page = params.get("page");
  const tool = params.get("tool");
  if (!page && !tool) return null;
  if (page === "tool-workspace" || !page && tool) {
    const toolDef = tool ? TOOLS_CATALOG.find((t) => t.id === tool) : null;
    if (toolDef && toolDef.supported) return `/${slugForTool(toolDef.id)}`;
    return "/tools";
  }
  if (!page) return null;
  if (page === "home") return "/";
  if (page === "admin" || page === "admin-requests") return "/admin";
  if (page === "history") return "/dashboard";
  if (page === "tool-workspace") return "/tools";
  const found = SEO_BY_ROUTE.get(page);
  return found ? found.path : null;
}
function staticSitemapEntries() {
  return SEO_PAGES.filter((p) => p.indexable);
}

// src/seo/render.ts
var escapeHtml = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
function organisationSchema() {
  return {
    "@type": "Organization",
    "@id": `${SITE_ORIGIN}/#organization`,
    name: SITE_NAME,
    alternateName: ["Doci PDF", "DociPDF"],
    url: `${SITE_ORIGIN}/`,
    logo: {
      "@type": "ImageObject",
      url: SITE_LOGO
    },
    email: SUPPORT_EMAIL
  };
}
function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": `${SITE_ORIGIN}/#website`,
    url: `${SITE_ORIGIN}/`,
    name: SITE_NAME,
    alternateName: "Doci PDF",
    description: "Online PDF tools, document repair, redaction and verification.",
    publisher: { "@id": `${SITE_ORIGIN}/#organization` },
    inLanguage: "en"
  };
}
function breadcrumbSchema(page) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${canonicalUrl(page.path)}#breadcrumb`,
    itemListElement: page.breadcrumb.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(crumb.path)
    }))
  };
}
function faqSchema(page) {
  if (!page.faqs.length) return null;
  return {
    "@type": "FAQPage",
    "@id": `${canonicalUrl(page.path)}#faq`,
    mainEntity: page.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a }
    }))
  };
}
function webPageSchema(page, canonical) {
  const type = page.schemaType === "FAQPage" ? "WebPage" : page.schemaType === "AboutPage" ? "AboutPage" : page.schemaType === "ContactPage" ? "ContactPage" : "WebPage";
  const node = {
    "@type": type,
    "@id": `${canonical}#webpage`,
    url: canonical,
    name: page.title,
    description: page.description,
    isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
    about: { "@id": `${SITE_ORIGIN}/#organization` },
    inLanguage: "en",
    primaryImageOfPage: { "@type": "ImageObject", url: SITE_OG_IMAGE }
  };
  if (page.schemaType === "WebApplication") {
    node.mainEntity = {
      "@type": "WebApplication",
      name: page.toolId ? `${page.h1}` : SITE_NAME,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (browser based)",
      url: canonical,
      browserRequirements: "Requires JavaScript. Works in current Chrome, Edge, Firefox and Safari."
    };
  }
  return node;
}
function buildJsonLd(options) {
  const { seo, blogPost, canonical } = options;
  const graph = [organisationSchema(), websiteSchema()];
  if (seo) {
    graph.push(webPageSchema(seo, canonical));
    graph.push(breadcrumbSchema(seo));
    const faq = faqSchema(seo);
    if (faq) graph.push(faq);
  }
  if (blogPost) {
    graph.push({
      "@type": "BlogPosting",
      "@id": `${canonical}#article`,
      headline: blogPost.title.slice(0, 110),
      description: blogPost.metaDescription || blogPost.excerpt,
      url: canonical,
      mainEntityOfPage: { "@id": `${canonical}#webpage` },
      image: [blogPost.ogImageUrl || blogPost.coverImageUrl || SITE_OG_IMAGE],
      datePublished: toIsoDate(blogPost.publishedAt) || void 0,
      dateModified: toIsoDate(blogPost.updatedAt) || toIsoDate(blogPost.publishedAt) || void 0,
      author: {
        "@type": "Person",
        name: blogPost.authorName || SITE_NAME
      },
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      inLanguage: "en",
      articleSection: blogPost.category || void 0,
      keywords: blogPost.tags?.length ? blogPost.tags.join(", ") : void 0,
      wordCount: blogPost.contentText ? blogPost.contentText.split(/\s+/).filter(Boolean).length : void 0
    });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}
function toIsoDate(value) {
  if (!value) return null;
  try {
    if (typeof value === "object" && value !== null && "seconds" in value) {
      const seconds = Number(value.seconds);
      if (Number.isFinite(seconds)) return new Date(seconds * 1e3).toISOString();
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString();
  } catch {
    return null;
  }
}
function renderHeadTags(options) {
  const { seo, blogPost, canonical, noindex } = options;
  const title = options.title || (blogPost ? `${blogPost.seoTitle || blogPost.title} | ${SITE_NAME}` : seo?.title || `${SITE_NAME} \u2014 Every Document. Perfectly Prepared.`);
  const description = options.description || (blogPost ? blogPost.metaDescription || blogPost.excerpt : seo?.description || "Online PDF tools for editing, converting, compressing, repairing and verifying documents.");
  const image = blogPost?.ogImageUrl || blogPost?.coverImageUrl || SITE_OG_IMAGE;
  const type = blogPost ? "article" : "website";
  const lines = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    noindex ? '<meta name="robots" content="noindex, nofollow" />' : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    '<meta property="og:locale" content="en_IN" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`
  ];
  if (blogPost) {
    const published = toIsoDate(blogPost.publishedAt);
    const modified = toIsoDate(blogPost.updatedAt) || published;
    if (published) {
      lines.push(`<meta property="article:published_time" content="${published}" />`);
      lines.push(`<meta property="article:modified_time" content="${modified}" />`);
    }
    if (blogPost.authorName) {
      lines.push(`<meta property="article:author" content="${escapeHtml(blogPost.authorName)}" />`);
    }
    if (blogPost.category) {
      lines.push(`<meta property="article:section" content="${escapeHtml(blogPost.category)}" />`);
    }
  }
  lines.push(`<script type="application/ld+json">${buildJsonLd(options)}</script>`);
  return lines.join("\n    ");
}
function renderPrerenderBody(seo, blogPost) {
  if (blogPost) {
    return [
      '<div id="docipdf-prerender">',
      "<main>",
      `<p><a href="/">${SITE_NAME}</a> / <a href="/blog">Journal</a></p>`,
      `<h1>${escapeHtml(blogPost.title)}</h1>`,
      `<p>${escapeHtml(blogPost.excerpt)}</p>`,
      `<p>By ${escapeHtml(blogPost.authorName || SITE_NAME)} &middot; ${escapeHtml(
        blogPost.category || "Document Guide"
      )} &middot; ${Number(blogPost.readingMinutes) || 1} min read</p>`,
      `<article>${escapeHtml(blogPost.contentText || blogPost.excerpt).replace(/\n{2,}/g, "</p><p>")}</article>`,
      '<p><a href="/tools">Browse all PDF tools</a> &middot; <a href="/blog">More guides</a></p>',
      "</main>",
      "</div>"
    ].join("");
  }
  if (!seo) return "";
  const parts = ['<div id="docipdf-prerender">', "<main>"];
  parts.push(
    `<nav aria-label="Breadcrumb"><ol>${seo.breadcrumb.map(
      (crumb) => crumb.path === seo.path ? `<li>${escapeHtml(crumb.name)}</li>` : `<li><a href="${escapeHtml(crumb.path)}">${escapeHtml(crumb.name)}</a></li>`
    ).join("")}</ol></nav>`
  );
  parts.push(`<h1>${escapeHtml(seo.h1)}</h1>`);
  parts.push(`<p>${escapeHtml(seo.intro)}</p>`);
  for (const section of seo.sections) {
    parts.push(`<section><h2>${escapeHtml(section.heading)}</h2>`);
    if (section.body) parts.push(`<p>${escapeHtml(section.body)}</p>`);
    if (section.bullets?.length) {
      parts.push(`<ul>${section.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`);
    }
    if (section.steps?.length) {
      parts.push(`<ol>${section.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`);
    }
    parts.push("</section>");
  }
  if (seo.faqs.length) {
    parts.push("<section><h2>Frequently asked questions</h2>");
    for (const faq of seo.faqs) {
      parts.push(`<h3>${escapeHtml(faq.q)}</h3><p>${escapeHtml(faq.a)}</p>`);
    }
    parts.push("</section>");
  }
  if (seo.page === "tools") {
    const supported = TOOLS_CATALOG.filter((tool) => tool.supported);
    parts.push("<section><h2>Browse every PDF tool</h2>");
    for (const category of TOOL_CATEGORIES) {
      const tools = supported.filter((tool) => tool.category === category);
      if (!tools.length) continue;
      parts.push(`<h3>${escapeHtml(category)}</h3><ul>${tools.map(
        (tool) => `<li><a href="/${escapeHtml(slugForTool(tool.id))}">${escapeHtml(tool.name)}</a></li>`
      ).join("")}</ul>`);
    }
    parts.push("</section>");
  }
  if (seo.related.length) {
    parts.push(
      `<nav aria-label="Related pages"><h2>Related</h2><ul>${seo.related.map((path3) => {
        const related = getSeoPage(path3);
        const label = related?.breadcrumb.at(-1)?.name ?? path3;
        return `<li><a href="${escapeHtml(path3)}">${escapeHtml(label)}</a></li>`;
      }).join("")}</ul></nav>`
    );
  }
  parts.push("</main></div>");
  return parts.join("");
}

// src/seo/blogFeed.ts
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
function readFirebaseConfig() {
  const candidates = [
    path.join(__dirname, "firebase-applet-config.json"),
    path.join(process.cwd(), "firebase-applet-config.json"),
    path.join(__dirname, "..", "firebase-applet-config.json")
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, "utf-8"));
      }
    } catch {
    }
  }
  return {};
}
var config = readFirebaseConfig();
var PROJECT_ID = process.env.FIREBASE_PROJECT_ID || config.projectId || "";
var API_KEY = process.env.FIREBASE_WEB_API_KEY || config.apiKey || "";
var COLLECTION = "blog_posts";
var CACHE_TTL_MS = 6e4;
var listCache = null;
var inflight = null;
var feedAvailable = true;
function decodeValue(value) {
  if (!value || typeof value !== "object") return null;
  if (value.stringValue !== void 0) return value.stringValue;
  if (value.integerValue !== void 0) return Number(value.integerValue);
  if (value.doubleValue !== void 0) return value.doubleValue;
  if (value.booleanValue !== void 0) return value.booleanValue;
  if (value.timestampValue !== void 0) return value.timestampValue;
  if (value.arrayValue) return (value.arrayValue.values || []).map(decodeValue);
  if (value.mapValue) {
    const out = {};
    for (const [key, val] of Object.entries(value.mapValue.fields || {})) {
      out[key] = decodeValue(val);
    }
    return out;
  }
  return null;
}
function decodeDocument(fields, fallbackId) {
  const data = {};
  for (const [key, value] of Object.entries(fields || {})) {
    data[key] = decodeValue(value);
  }
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
  return {
    id: String(data.id || fallbackId),
    slug: String(data.slug || fallbackId),
    title: String(data.title || "Untitled"),
    excerpt: String(data.excerpt || ""),
    contentHtml: String(data.contentHtml || ""),
    contentText: String(data.contentText || ""),
    coverImageUrl: String(data.coverImageUrl || ""),
    coverImageAlt: String(data.coverImageAlt || ""),
    category: String(data.category || "Document Guide"),
    tags,
    authorName: String(data.authorName || "DociPDF"),
    authorRole: String(data.authorRole || ""),
    status: data.status === "published" ? "published" : "draft",
    seoTitle: String(data.seoTitle || ""),
    metaDescription: String(data.metaDescription || ""),
    canonicalUrl: String(data.canonicalUrl || ""),
    ogImageUrl: String(data.ogImageUrl || ""),
    readingMinutes: Number(data.readingMinutes) || 1,
    publishedAt: data.publishedAt ?? null,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null
  };
}
var PUBLISHED_QUERY = {
  structuredQuery: {
    from: [{ collectionId: COLLECTION }],
    where: {
      fieldFilter: {
        field: { fieldPath: "status" },
        op: "EQUAL",
        value: { stringValue: "published" }
      }
    },
    limit: 200
  }
};
async function fetchPublishedPosts() {
  if (!PROJECT_ID || !API_KEY) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    PROJECT_ID
  )}/databases/(default)/documents:runQuery?key=${encodeURIComponent(API_KEY)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8e3);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(PUBLISHED_QUERY),
      signal: controller.signal
    });
    if (!response.ok) return [];
    const rows = await response.json();
    const posts = [];
    for (const row of rows) {
      if (!row.document) continue;
      const id = String(row.document.name || "").split("/").pop() || "";
      posts.push(decodeDocument(row.document.fields, id));
    }
    return posts.filter((p) => p.status === "published" && Boolean(p.slug));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
async function getPublishedPosts(force = false) {
  const now = Date.now();
  if (!force && listCache && now - listCache.loadedAt < CACHE_TTL_MS) {
    return listCache.value;
  }
  if (inflight) return inflight;
  inflight = fetchPublishedPosts().then((posts) => {
    feedAvailable = true;
    listCache = { value: posts, loadedAt: Date.now() };
    return posts;
  }).catch(() => {
    feedAvailable = false;
    return listCache?.value || [];
  }).finally(() => {
    inflight = null;
  });
  return inflight;
}
async function getPublishedPostBySlug(slug) {
  const clean = String(slug || "").trim().toLowerCase();
  if (!clean) return null;
  const posts = await getPublishedPosts();
  const found = posts.find((p) => p.slug.toLowerCase() === clean);
  if (found) return found;
  const fresh = await getPublishedPosts(true);
  return fresh.find((p) => p.slug.toLowerCase() === clean) || null;
}
function blogCanonical(slug) {
  return `https://docipdf.com/blog/${encodeURIComponent(slug)}`;
}

// server.ts
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = path2.dirname(__filename2);
var PRICING_OVERRIDES_FILE = path2.join(__dirname2, "pricing.overrides.json");
var pricingOverridesCache = null;
var PRICING_OVERRIDE_TTL_MS = 15e3;
function loadPricingOverrides() {
  try {
    const now = Date.now();
    if (pricingOverridesCache && now - pricingOverridesCache.loadedAtMs < PRICING_OVERRIDE_TTL_MS) {
      return pricingOverridesCache.overrides;
    }
    let overrides;
    if (fs2.existsSync(PRICING_OVERRIDES_FILE)) {
      overrides = normalizePricingOverrides(
        JSON.parse(fs2.readFileSync(PRICING_OVERRIDES_FILE, "utf-8"))
      );
    } else {
      overrides = normalizePricingOverrides(void 0);
    }
    pricingOverridesCache = { overrides, loadedAtMs: now };
    return overrides;
  } catch {
    return normalizePricingOverrides(void 0);
  }
}
var PORT = Number(process.env.PORT) || 3e3;
var SUPPORTED_CURRENCIES = [
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "AED",
  "SAR",
  "JPY",
  "CNY",
  "MYR",
  "IDR",
  "BRL",
  "CHF"
];
var rateBuckets = /* @__PURE__ */ new Map();
function checkRateLimit(ip, maxRequests, windowMs) {
  const now = Date.now();
  const existing = rateBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var exchangeRateCache = null;
async function fetchLiveExchangeRates() {
  const now = Date.now();
  if (exchangeRateCache && now - exchangeRateCache.fetchedAt < 36e5) {
    return {
      available: true,
      base: exchangeRateCache.base,
      rates: exchangeRateCache.rates,
      source: exchangeRateCache.source,
      updatedAt: new Date(exchangeRateCache.fetchedAt).toISOString()
    };
  }
  const filterRates = (rawRates) => {
    const out = { USD: 1 };
    for (const code of SUPPORTED_CURRENCIES) {
      const val = rawRates[code] ?? rawRates[code.toLowerCase()];
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        out[code] = val;
      }
    }
    return out;
  };
  try {
    const resp = await fetch("https://open.er-api.com/v6/latest/USD", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4500)
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data.result === "success" && data.rates) {
        const rates = filterRates(data.rates);
        if (rates.INR) {
          exchangeRateCache = { fetchedAt: now, base: "USD", rates, source: "open.er-api.com" };
          return {
            available: true,
            base: "USD",
            rates,
            source: "open.er-api.com",
            updatedAt: new Date(now).toISOString()
          };
        }
      }
    }
  } catch {
  }
  try {
    const resp = await fetch("https://api.frankfurter.dev/v1/latest?base=USD", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4500)
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data.rates) {
        const rates = filterRates(data.rates);
        if (rates.INR) {
          exchangeRateCache = { fetchedAt: now, base: "USD", rates, source: "frankfurter.dev" };
          return {
            available: true,
            base: "USD",
            rates,
            source: "frankfurter.dev",
            updatedAt: new Date(now).toISOString()
          };
        }
      }
    }
  } catch {
  }
  const referenceRates = {
    USD: 1,
    INR: 84.5,
    EUR: 0.92,
    GBP: 0.79,
    CAD: 1.39,
    AUD: 1.53,
    SGD: 1.34,
    AED: 3.67,
    SAR: 3.75,
    JPY: 153.2,
    CNY: 7.24,
    MYR: 4.44,
    IDR: 15850,
    BRL: 5.78,
    CHF: 0.88
  };
  exchangeRateCache = {
    fetchedAt: now,
    base: "USD",
    rates: referenceRates,
    source: "reference-fallback"
  };
  return {
    available: true,
    base: "USD",
    rates: referenceRates,
    source: "reference-fallback",
    updatedAt: new Date(now).toISOString()
  };
}
var firebaseConfigPath = path2.resolve(__dirname2, "firebase-applet-config.json");
var FIREBASE_WEB_API_KEY = "";
var FIREBASE_PROJECT_ID = "";
try {
  if (fs2.existsSync(firebaseConfigPath)) {
    const parsedCfg = JSON.parse(fs2.readFileSync(firebaseConfigPath, "utf-8"));
    FIREBASE_WEB_API_KEY = parsedCfg.apiKey || "";
    FIREBASE_PROJECT_ID = parsedCfg.projectId || "";
  }
} catch {
  FIREBASE_WEB_API_KEY = "";
  FIREBASE_PROJECT_ID = "";
}
var stagingProjectId = (process.env.FIREBASE_PROJECT_ID || "").trim();
var stagingApiKey = (process.env.FIREBASE_WEB_API_KEY || "").trim();
if (stagingProjectId || stagingApiKey) {
  if (!stagingProjectId || !stagingApiKey) {
    console.error(
      "FIREBASE_PROJECT_ID and FIREBASE_WEB_API_KEY must both be set to switch Firebase projects."
    );
    FIREBASE_PROJECT_ID = "";
    FIREBASE_WEB_API_KEY = "";
  } else {
    FIREBASE_PROJECT_ID = stagingProjectId;
    FIREBASE_WEB_API_KEY = stagingApiKey;
    console.log(`Firebase project override active: ${stagingProjectId}`);
  }
}
var PAYMENT_SIGNING_SECRET = process.env.PAYMENT_SIGNING_SECRET && process.env.PAYMENT_SIGNING_SECRET.length >= 16 ? process.env.PAYMENT_SIGNING_SECRET : crypto.randomBytes(32).toString("hex");
var PAYMENT_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16 ? process.env.PAYMENT_WEBHOOK_SECRET : PAYMENT_SIGNING_SECRET;
function stripeIsLiveMode() {
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || "");
}
function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY || "";
  return /^(sk|rk)_(test|live)_/.test(key) ? new Stripe(key, { timeout: 1e4 }) : null;
}
function resolveServiceAccountJson() {
  const inline = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim();
  if (inline) return inline;
  const file = (process.env.GOOGLE_SERVICE_ACCOUNT_FILE || "").trim();
  if (!file) return "";
  try {
    return fs2.readFileSync(file, "utf8").trim();
  } catch {
    console.error("GOOGLE_SERVICE_ACCOUNT_FILE could not be read.");
    return "";
  }
}
var trustedDb;
var trustedAuth;
try {
  const serviceAccountJson = resolveServiceAccountJson();
  if (serviceAccountJson && FIREBASE_PROJECT_ID) {
    const account = JSON.parse(serviceAccountJson);
    if (account.project_id !== FIREBASE_PROJECT_ID) throw new Error("Firebase project mismatch");
    const adminApp = initializeApp({ credential: cert(account), projectId: FIREBASE_PROJECT_ID });
    trustedAuth = getAuth(adminApp);
    trustedDb = getFirestore(adminApp);
    console.log(`Firebase Admin connected to project ${FIREBASE_PROJECT_ID}.`);
  }
} catch {
  console.error("Firebase Admin credentials are invalid or belong to another project.");
}
var paymentOrigin = new URL(
  process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? process.env.APP_URL : SITE_ORIGIN
).origin;
function stripeReady() {
  return Boolean(trustedDb && trustedAuth && stripeClient() && process.env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") && (stripeIsLiveMode() ? process.env.STRIPE_ALLOW_LIVE === "true" && paymentOrigin.startsWith("https://") : process.env.NODE_ENV !== "production" || process.env.STRIPE_ALLOW_TEST === "true"));
}
function buildPaymentReceipt(checkoutId, quote, status) {
  const confirmed = status === "Confirmed";
  return {
    id: checkoutId,
    checkoutId,
    userId: quote.userId,
    itemType: quote.itemType,
    itemName: quote.itemName,
    amountInr: quote.amountInr,
    amountUsd: quote.amountUsd,
    currency: "INR",
    displayAmount: formatInrNumber(quote.amountInr),
    status,
    creditsGranted: confirmed ? quote.creditsGranted : 0,
    pagesGranted: confirmed ? quote.pagesGranted ?? 0 : 0,
    exclusiveUsesGranted: confirmed ? quote.exclusiveUsesGranted ?? 0 : 0,
    validityLabel: quote.validityLabel,
    createdAt: FieldValue.serverTimestamp()
  };
}
async function applyConfirmedEntitlement(db, transaction, quote, checkoutId) {
  const userRef = db.collection("users").doc(quote.userId);
  const profile = (await transaction.get(userRef)).data();
  if (!profile) throw new Error("Payment account has no profile");
  const update = {
    latestPaymentId: checkoutId,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (quote.itemType === "pay_as_you_go") {
    update.pageAllowance = Number(profile.pageAllowance ?? profile.paidCreditsBalance ?? 0) + (quote.pagesGranted ?? 0);
    update.paidCreditsBalance = update.pageAllowance;
  } else if (quote.exclusiveUsesGranted) {
    const key = quote.itemType === "human_review" ? "human_document_review" : quote.itemType;
    update[`exclusiveUses.${key}`] = FieldValue.increment(quote.exclusiveUsesGranted);
  } else if (quote.itemType === "business_monthly" || quote.itemType === "business_yearly") {
    const previousExpiry = profile.subscriptionExpiresAt;
    const active = typeof previousExpiry === "string" && Date.parse(previousExpiry) > Date.now();
    const window = computeSubscriptionWindow(quote.itemType, active ? previousExpiry : null, /* @__PURE__ */ new Date(), quote.validityDays);
    Object.assign(update, {
      plan: quote.itemType,
      subscriptionStatus: "active",
      subscriptionAutoRenew: false,
      subscriptionActivatedAt: window.activatedAt,
      subscriptionExpiresAt: window.expiresAt,
      subscriptionCredits: (active ? Number(profile.subscriptionCredits ?? 0) : 0) + quote.creditsGranted,
      subscriptionCreditsTotal: (active ? Number(profile.subscriptionCreditsTotal ?? 0) : 0) + quote.creditsGranted
    });
  }
  transaction.update(userRef, update);
  const grant = buildPaymentReceipt(checkoutId, quote, "Confirmed");
  transaction.set(db.collection("credit_grants").doc(checkoutId), {
    userId: quote.userId,
    itemType: quote.itemType,
    paymentId: checkoutId,
    credits: grant.creditsGranted,
    pages: grant.pagesGranted,
    exclusiveUses: grant.exclusiveUsesGranted,
    createdAt: FieldValue.serverTimestamp()
  });
}
async function fulfillStripeSession(session, buyerUid, failed = false) {
  if (!trustedDb) throw new Error("Payment storage unavailable");
  const checkoutId = session.metadata?.checkoutId;
  if (session.metadata?.app !== "docipdf" || !checkoutId || !/^chk_[a-f0-9]{32}$/.test(checkoutId)) {
    return null;
  }
  const db = trustedDb;
  const quoteRef = db.collection("stripe_checkouts").doc(checkoutId);
  const paymentRef = db.collection("payments").doc(checkoutId);
  return db.runTransaction(async (transaction) => {
    const storedQuote = await transaction.get(quoteRef);
    if (!storedQuote.exists) return null;
    const quote = storedQuote.data();
    if (buyerUid && buyerUid !== quote.userId || session.client_reference_id !== checkoutId || session.metadata?.userId !== quote.userId || session.metadata?.itemType !== quote.itemType || session.mode !== "payment" || session.livemode !== quote.liveMode || session.currency !== "inr" || session.amount_total !== Math.round(quote.amountInr * 100)) {
      return null;
    }
    const confirmed = session.payment_status === "paid";
    const payment = await transaction.get(paymentRef);
    if (payment.data()?.status === "Confirmed" || payment.data()?.status === "Refunded") {
      return { itemType: quote.itemType, itemName: quote.itemName, status: payment.data().status };
    }
    if (!confirmed && payment.exists && payment.data()?.status !== "Pending") {
      return { itemType: quote.itemType, itemName: quote.itemName, status: payment.data().status };
    }
    if (!confirmed && session.status !== "expired" && !failed) {
      return { itemType: quote.itemType, itemName: quote.itemName, status: "Pending" };
    }
    const status = confirmed ? "Confirmed" : failed ? "Failed" : "Cancelled";
    const receipt = buildPaymentReceipt(checkoutId, quote, status);
    if (confirmed) await applyConfirmedEntitlement(db, transaction, quote, checkoutId);
    transaction.set(paymentRef, receipt);
    return { itemType: quote.itemType, itemName: quote.itemName, status };
  });
}
function signHmac(payload, secret = PAYMENT_SIGNING_SECRET) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}
function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) {
    return false;
  }
  const input = Buffer.from(a, "utf-8");
  const expected = Buffer.from(b, "utf-8");
  return input.length === expected.length && crypto.timingSafeEqual(input, expected);
}
var RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
function razorpayIsLiveMode() {
  return /^rzp_live_/.test(process.env.RAZORPAY_KEY_ID || "");
}
function razorpayReady() {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!trustedDb) return false;
  if (!/^rzp_(test|live)_/.test(keyId) || keySecret.length < 16) return false;
  if (razorpayIsLiveMode()) {
    return process.env.RAZORPAY_ALLOW_LIVE === "true" && paymentOrigin.startsWith("https://");
  }
  return process.env.NODE_ENV !== "production" || process.env.RAZORPAY_ALLOW_TEST === "true";
}
function razorpayAuthHeader() {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, "utf-8").toString("base64")}`;
}
async function razorpayApi(path3, init) {
  try {
    const resp = await fetch(`${RAZORPAY_API_BASE}${path3}`, {
      method: init?.method || "GET",
      headers: { Authorization: razorpayAuthHeader(), "Content-Type": "application/json" },
      body: init?.body === void 0 ? void 0 : JSON.stringify(init.body),
      signal: AbortSignal.timeout(1e4)
    });
    if (!resp.ok) return { ok: false, status: resp.status };
    return { ok: true, data: await resp.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}
function verifyRazorpayCheckoutSignature(orderId, paymentId, signature) {
  const secret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!secret || !orderId || !paymentId || !signature || signature.length !== 64) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  return timingSafeHexEqual(signature, expected);
}
function razorpayWebhookSecret() {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
  return secret.length >= 16 ? secret : null;
}
function verifyRazorpayWebhookSignature(rawBody, signature) {
  const secret = razorpayWebhookSecret();
  if (!secret || !Buffer.isBuffer(rawBody) || rawBody.length === 0 || !signature || signature.length !== 64) {
    return false;
  }
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeHexEqual(signature, expected);
}
async function fulfillRazorpayOrder(razorpayOrderId, razorpayPaymentId, outcome) {
  if (!trustedDb) throw new Error("Payment storage unavailable");
  if (!/^order_[A-Za-z0-9]{1,64}$/.test(razorpayOrderId)) return null;
  const db = trustedDb;
  const quoteRef = db.collection("razorpay_orders").doc(razorpayOrderId);
  return db.runTransaction(async (transaction) => {
    const stored = await transaction.get(quoteRef);
    if (!stored.exists) return null;
    const quote = stored.data();
    if (quote.razorpayOrderId !== razorpayOrderId) return null;
    const checkoutId = quote.checkoutId;
    const paymentRef = db.collection("payments").doc(checkoutId);
    const existing = (await transaction.get(paymentRef)).data();
    if (existing?.status === "Confirmed" || existing?.status === "Refunded") {
      return { itemType: quote.itemType, itemName: quote.itemName, status: existing.status };
    }
    if (outcome !== "paid" && existing && existing.status !== "Pending") {
      return { itemType: quote.itemType, itemName: quote.itemName, status: existing.status };
    }
    const status = outcome === "paid" ? "Confirmed" : outcome === "failed" ? "Failed" : "Cancelled";
    const receipt = buildPaymentReceipt(checkoutId, quote, status);
    if (outcome === "paid") await applyConfirmedEntitlement(db, transaction, quote, checkoutId);
    transaction.set(paymentRef, receipt);
    transaction.set(
      quoteRef,
      {
        orderState: outcome === "paid" ? "paid" : "failed",
        razorpayPaymentId: razorpayPaymentId || "",
        fulfilledAtMs: Date.now()
      },
      { merge: true }
    );
    return { itemType: quote.itemType, itemName: quote.itemName, status };
  });
}
async function verifyFirebaseBearerToken(req) {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40) return null;
  try {
    if (trustedAuth) {
      const decoded = await trustedAuth.verifyIdToken(idToken, true);
      return { uid: decoded.uid, email: decoded.email || "", emailVerified: decoded.email_verified === true };
    }
    if (!FIREBASE_WEB_API_KEY) return null;
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: u.email || "",
      emailVerified: Boolean(u.emailVerified)
    };
  } catch {
    return null;
  }
}
async function isAdminDocument(uid, idToken) {
  if (!FIREBASE_PROJECT_ID) return false;
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/(default)/documents/admins/${encodeURIComponent(uid)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (resp.status !== 200) return false;
    return true;
  } catch {
    return false;
  }
}
async function requireAdminAuth(req) {
  const user = await verifyFirebaseBearerToken(req);
  if (!user || !user.emailVerified) return null;
  const idToken = String(req.headers.authorization || "").slice(7).trim();
  if (idToken && await isAdminDocument(user.uid, idToken)) {
    return { uid: user.uid, email: user.email };
  }
  return null;
}
async function requireUserAuth(req) {
  const user = await verifyFirebaseBearerToken(req);
  if (!user || !user.emailVerified) return null;
  return { uid: user.uid, email: user.email };
}
async function resolveCheckoutQuote(itemType, requestedCurrency, pageQuantity) {
  const cur = SUPPORTED_CURRENCIES.includes(requestedCurrency) ? requestedCurrency : "INR";
  let rates = exchangeRateCache?.rates || null;
  if (!rates) {
    const fx = await fetchLiveExchangeRates();
    rates = fx.rates;
  }
  const overrides = loadPricingOverrides();
  const toDisplay = (inr) => {
    let displayAmount = formatInrNumber(inr);
    let finalCurrency = "INR";
    if (cur !== "INR" && rates?.INR && rates[cur]) {
      const converted = inr * (rates[cur] / rates.INR);
      const zeroDec = cur === "JPY" || cur === "IDR";
      displayAmount = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: cur,
        minimumFractionDigits: zeroDec ? 0 : 2,
        maximumFractionDigits: zeroDec ? 0 : 2
      }).format(converted);
      finalCurrency = cur;
    }
    return { displayAmount, finalCurrency };
  };
  if (itemType === "pay_as_you_go") {
    const winMin = Math.max(1, Math.floor(overrides.paygMinPages || PAYG_MIN_PAGES));
    const winMax = Math.max(winMin, Math.floor(overrides.paygMaxPages || PAYG_MAX_PAGES));
    const pages = clampPageQuantity(
      Number.isFinite(pageQuantity) ? Math.floor(Number(pageQuantity)) : PAYG_REFERENCE_PAGES,
      winMin,
      winMax
    );
    const inr = computePageTotal(pages, overrides.paygPagePrice);
    const usdEquivalent = rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType: "pay_as_you_go",
      itemName: `Pay as You Go \xB7 ${pages} page${pages === 1 ? "" : "s"}`,
      pricingBase: "INR",
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      pagesGranted: pages,
      validityLabel: `${pages} page allowance \xB7 pages remain until used`,
      currency: finalCurrency,
      displayAmount
    };
  }
  if (itemType === "business_monthly" || itemType === "business_yearly") {
    const plan = PLAN_MAP[itemType];
    const platform = trustedDb ? (await trustedDb.collection("settings").doc("platform").get()).data() : void 0;
    const monthly = itemType === "business_monthly";
    const configuredDays = Number(monthly ? platform?.monthlyValidityDays : platform?.yearlyValidityDays);
    const validityDays = Number.isInteger(configuredDays) && configuredDays >= 1 && configuredDays <= (monthly ? 365 : 1095) ? configuredDays : plan.validityDays;
    const inr = itemType === "business_monthly" ? overrides.businessMonthlyPrice : overrides.businessYearlyPrice;
    const usdEquivalent = rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType,
      itemName: plan.name,
      pricingBase: "INR",
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: monthly ? overrides.monthlyCredits : overrides.annualCredits,
      validityDays,
      validityLabel: `${validityDays} days from activation \xB7 manual renewal`,
      currency: finalCurrency,
      displayAmount
    };
  }
  const exclusive = EXCLUSIVE_TOOLS.find((e) => e.id === itemType || e.id === "human_document_review" && itemType === "human_review");
  if (exclusive) {
    const inr = overrides.exclusivePrices[exclusive.id] ?? exclusive.priceInr;
    const usdEquivalent = rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType,
      itemName: exclusive.itemName,
      pricingBase: "INR",
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      exclusiveUsesGranted: 1,
      validityLabel: `${exclusive.unitLabel} \xB7 single-use purchase`,
      currency: finalCurrency,
      displayAmount
    };
  }
  const addon = ADDON_SERVICES.find((a) => a.itemType === itemType && a.itemType === "document_rescue");
  if (addon) {
    const inr = overrides.addonPrices[addon.itemType] ?? addon.priceInr;
    const usdEquivalent = rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType: addon.itemType,
      itemName: addon.itemName,
      pricingBase: "INR",
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      validityLabel: "One-time INR payment",
      currency: finalCurrency,
      displayAmount
    };
  }
  return null;
}
function inferSuggestedCurrency(req) {
  const countryHeader = (req.headers["cf-ipcountry"] || req.headers["x-appengine-country"] || "").toUpperCase();
  const countryToCurrency = {
    US: "USD",
    IN: "INR",
    GB: "GBP",
    UK: "GBP",
    CA: "CAD",
    AU: "AUD",
    SG: "SGD",
    AE: "AED",
    SA: "SAR",
    JP: "JPY",
    CN: "CNY",
    MY: "MYR",
    ID: "IDR",
    BR: "BRL",
    CH: "CHF",
    DE: "EUR",
    FR: "EUR",
    ES: "EUR",
    IT: "EUR",
    NL: "EUR",
    IE: "EUR",
    BE: "EUR",
    AT: "EUR",
    PT: "EUR"
  };
  if (countryHeader && countryToCurrency[countryHeader]) {
    return countryToCurrency[countryHeader];
  }
  const acceptLang = (req.headers["accept-language"] || "").toLowerCase();
  if (acceptLang.includes("en-in") || acceptLang.includes("hi-in")) return "INR";
  if (acceptLang.includes("en-gb")) return "GBP";
  if (acceptLang.includes("en-ca") || acceptLang.includes("fr-ca")) return "CAD";
  if (acceptLang.includes("en-au")) return "AUD";
  if (acceptLang.includes("en-sg")) return "SGD";
  if (acceptLang.includes("ar-ae")) return "AED";
  if (acceptLang.includes("ar-sa")) return "SAR";
  if (acceptLang.includes("ja")) return "JPY";
  if (acceptLang.includes("zh-cn")) return "CNY";
  if (acceptLang.includes("ms-my")) return "MYR";
  if (acceptLang.includes("id-id")) return "IDR";
  if (acceptLang.includes("pt-br")) return "BRL";
  if (acceptLang.includes("de-ch") || acceptLang.includes("fr-ch")) return "CHF";
  if (acceptLang.includes("de-") || acceptLang.includes("fr-") || acceptLang.includes("es-") || acceptLang.includes("it-")) return "EUR";
  return "USD";
}
function isMicrosoftGraphConfigured() {
  return Boolean(
    process.env.MS_TENANT_ID && process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET && (process.env.MS_DRIVE_ID || process.env.MS_USER_ID)
  );
}
function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
}
async function getMicrosoftGraphToken() {
  const tenantId = process.env.MS_TENANT_ID;
  const clientId = process.env.MS_CLIENT_ID;
  const clientSecret = process.env.MS_CLIENT_SECRET;
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials"
  });
  const resp = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString()
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Microsoft OAuth token error (${resp.status}): ${text}`);
  }
  const data = await resp.json();
  return data.access_token;
}
var EXCEL_HEADERS = [
  "Request ID",
  "Submission Date",
  "Customer Name",
  "Customer Email",
  "Country",
  "Request Category",
  "Subject",
  "Customer Requirement",
  "Related PDF Tool",
  "Priority",
  "Attachment Reference",
  "Status",
  "Admin Notes",
  "Last Updated"
];
async function syncRequestToMicrosoftExcel(rowValues) {
  if (!isMicrosoftGraphConfigured()) {
    return {
      synced: false,
      detail: "Live Excel synchronisation is not configured. Configure MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, and MS_USER_ID or MS_DRIVE_ID."
    };
  }
  const maxAttempts = 3;
  let lastError = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const token = await getMicrosoftGraphToken();
      const driveBase = process.env.MS_DRIVE_ID ? `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(process.env.MS_DRIVE_ID)}` : `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(process.env.MS_USER_ID)}/drive`;
      const workbookPath = process.env.MS_EXCEL_WORKBOOK_PATH || "/DociPDF_Customer_Requirements.xlsx";
      let itemId = process.env.MS_EXCEL_FILE_ID || "";
      if (!itemId) {
        const cleanPath = workbookPath.startsWith("/") ? workbookPath : `/${workbookPath}`;
        const itemResp = await fetch(`${driveBase}/root:${encodeURI(cleanPath)}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (itemResp.ok) {
          const itemData = await itemResp.json();
          itemId = itemData.id;
        } else if (itemResp.status === 404) {
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS]);
          XLSX.utils.book_append_sheet(wb, ws, "Customer Requests");
          const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
          const uploadResp = await fetch(`${driveBase}/root:${encodeURI(cleanPath)}:/content`, {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            },
            body: new Uint8Array(buf)
          });
          if (!uploadResp.ok) {
            throw new Error(`Failed creating Excel workbook (${uploadResp.status})`);
          }
          const created = await uploadResp.json();
          itemId = created.id;
        } else {
          throw new Error(`Failed locating Excel workbook (${itemResp.status})`);
        }
      }
      const sheetName = encodeURIComponent("Customer Requests");
      const usedRangeResp = await fetch(
        `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/usedRange?valuesOnly=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (usedRangeResp.ok) {
        const usedRange = await usedRangeResp.json();
        const existingIds = new Set((usedRange.values || []).map((r) => String(r[0] || "")));
        if (existingIds.has(rowValues[0])) {
          return { synced: true, detail: `Request ${rowValues[0]} already present in DociPDF_Customer_Requirements.xlsx.` };
        }
      }
      const addRowResp = await fetch(
        `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/tables/Table1/rows/add`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ values: [rowValues] })
        }
      );
      if (!addRowResp.ok) {
        const rangeResp = await fetch(
          `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/usedRange`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const rangeData = rangeResp.ok ? await rangeResp.json() : { rowCount: 1 };
        const nextRow = (rangeData.rowCount || 1) + 1;
        const patchResp = await fetch(
          `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/range(address='A${nextRow}:N${nextRow}')`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ values: [rowValues] })
          }
        );
        if (!patchResp.ok) {
          throw new Error(`Graph range update failed (${patchResp.status})`);
        }
      }
      return {
        synced: true,
        detail: "Synchronised to DociPDF_Customer_Requirements.xlsx (Customer Requests)."
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  return {
    synced: false,
    detail: `Excel sync deferred after retries: ${lastError}`
  };
}
async function sendRequirementEmails(params) {
  if (!isSmtpConfigured()) {
    return {
      emailSent: false,
      detail: "Transactional SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured on the server."
    };
  }
  const ownerRecipient = (params.ownerEmail || process.env.ADMIN_NOTIFICATION_EMAIL || "").trim();
  if (!ownerRecipient) {
    return {
      emailSent: false,
      detail: "Business owner notification email is not configured in Admin Settings or ADMIN_NOTIFICATION_EMAIL."
    };
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;
  const baseUrl = process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? process.env.APP_URL : "https://docipdf.com";
  const adminLink = `${baseUrl}/admin?requestId=${encodeURIComponent(params.requestId)}`;
  try {
    await transporter.sendMail({
      from: fromAddress,
      to: ownerRecipient,
      replyTo: params.customerEmail,
      subject: `New Customer Requirement \u2013 DociPDF \u2013 ${params.requestId}`,
      text: [
        `New Customer Requirement \u2013 DociPDF`,
        `Request ID: ${params.requestId}`,
        `Submission Date: ${params.submittedAt}`,
        `Customer Name: ${params.customerName}`,
        `Customer Email: ${params.customerEmail}`,
        `Country: ${params.country}`,
        `Category: ${params.category}`,
        `Priority: ${params.priority}`,
        `Related PDF Tool: ${params.relatedTool || "General"}`,
        `Subject: ${params.subject}`,
        ``,
        `Requirement:`,
        params.requirement,
        ``,
        `View in Admin Dashboard: ${adminLink}`
      ].join("\n")
    });
    await transporter.sendMail({
      from: fromAddress,
      to: params.customerEmail,
      subject: `We received your request \u2013 DociPDF (${params.requestId})`,
      text: [
        `Hello ${params.customerName},`,
        ``,
        `Thank you for contacting DociPDF. Your request has been logged and assigned Reference ID: ${params.requestId}.`,
        ``,
        `Category: ${params.category}`,
        `Subject: ${params.subject}`,
        `Submitted: ${params.submittedAt}`,
        ``,
        `Our team will review your requirement and respond to this email address.`,
        ``,
        `DociPDF \u2014 Every Document. Perfectly Prepared.`
      ].join("\n")
    });
    return { emailSent: true, detail: `Owner notification sent to ${ownerRecipient} and confirmation sent to ${params.customerEmail}.` };
  } catch (err) {
    return {
      emailSent: false,
      detail: `Email delivery failed: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    if (req.secure || forwardedProto === "https" || /^https:/i.test(String(process.env.APP_URL || "")) || process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (process.env.NODE_ENV === "production") {
      res.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.googletagmanager.com https://*.googletagmanager.com https://checkout.razorpay.com",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "connect-src 'self' https: wss: https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://api.razorpay.com",
          "frame-src https://*.firebaseapp.com https://accounts.google.com https://docs.google.com https://drive.google.com https://content.googleapis.com https://api.razorpay.com https://checkout.razorpay.com",
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'"
        ].join("; ")
      );
    }
    next();
  });
  app.post(
    "/api/payments/stripe/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    async (req, res) => {
      const stripe = stripeClient();
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      const signature = req.get("stripe-signature");
      if (!stripe || !secret || !signature || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: "Missing Stripe webhook signature or configuration." });
      }
      let event;
      try {
        event = stripe.webhooks.constructEvent(req.body, signature, secret);
      } catch {
        return res.status(400).json({ error: "Invalid Stripe webhook." });
      }
      if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded" || event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
        try {
          const session = event.data.object;
          if (session.metadata?.app === "docipdf") await fulfillStripeSession(session, void 0, event.type === "checkout.session.async_payment_failed");
        } catch {
          return res.status(503).json({ error: "Payment fulfillment temporarily unavailable." });
        }
      }
      return res.json({ received: true });
    }
  );
  app.post(
    "/api/payments/razorpay/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    async (req, res) => {
      const signature = String(req.headers["x-razorpay-signature"] || "");
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!razorpayWebhookSecret()) {
        return res.status(503).json({ error: "Razorpay webhook is not configured." });
      }
      if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
        return res.status(401).json({ received: false, verified: false, error: "Invalid webhook signature." });
      }
      let event;
      try {
        event = JSON.parse(rawBody.toString("utf-8"));
      } catch {
        return res.status(400).json({ error: "Malformed webhook payload." });
      }
      const type = String(event.event || "");
      const entity = event.payload?.payment?.entity;
      const orderId = String(entity?.order_id || "");
      const paymentId = String(entity?.id || "");
      try {
        if (type === "order.paid") {
          if (!orderId) return res.status(400).json({ error: "Webhook carried no order id." });
          const result = await fulfillRazorpayOrder(orderId, paymentId, "paid");
          if (!result) return res.status(404).json({ error: "Order is not known to this application." });
          return res.json({ received: true, verified: true, event: type, status: result.status });
        }
        if (type === "payment.failed") {
          if (!orderId) return res.status(400).json({ error: "Webhook carried no order id." });
          const result = await fulfillRazorpayOrder(orderId, paymentId, "failed");
          if (!result) return res.status(404).json({ error: "Order is not known to this application." });
          return res.json({ received: true, verified: true, event: type, status: result.status });
        }
        return res.json({ received: true, verified: true, event: type, ignored: true });
      } catch {
        return res.status(503).json({ error: "Payment fulfillment temporarily unavailable." });
      }
    }
  );
  app.use(express.json({ limit: "15mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "docipdf-server", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  });
  app.get("/api/exchange-rates", async (req, res) => {
    const suggestedCurrency = inferSuggestedCurrency(req);
    const fx = await fetchLiveExchangeRates();
    if (fx.available && fx.rates) {
      return res.json({
        available: true,
        base: fx.base,
        rates: fx.rates,
        suggestedCurrency,
        supportedCurrencies: SUPPORTED_CURRENCIES,
        source: fx.source,
        updatedAt: fx.updatedAt
      });
    }
    return res.json({
      available: false,
      base: "USD",
      rates: null,
      suggestedCurrency: "INR",
      supportedCurrencies: SUPPORTED_CURRENCIES,
      error: fx.error || "Unable to fetch live exchange rates"
    });
  });
  let ga4TokenCache = null;
  const getGa4AccessToken = async () => {
    if (process.env.GA4_ACCESS_TOKEN) return { token: process.env.GA4_ACCESS_TOKEN };
    if (ga4TokenCache && ga4TokenCache.expiresAt > Date.now() + 6e4) {
      return { token: ga4TokenCache.token };
    }
    const raw = resolveServiceAccountJson();
    if (!raw) return { error: "GA4 service account is not configured." };
    try {
      const sa = JSON.parse(raw);
      if (!sa.client_email || !sa.private_key) return { error: "Service account JSON is incomplete." };
      const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
      const now = Math.floor(Date.now() / 1e3);
      const b64url = (value) => Buffer.from(value).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
      const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
      const claim = b64url(
        JSON.stringify({
          iss: sa.client_email,
          scope: "https://www.googleapis.com/auth/analytics.readonly",
          aud: tokenUri,
          iat: now,
          exp: now + 3600
        })
      );
      const signer = crypto.createSign("RSA-SHA256");
      signer.update(`${header}.${claim}`);
      const signature = b64url(signer.sign(sa.private_key.replace(/\\n/g, "\n")));
      const assertion = `${header}.${claim}.${signature}`;
      const resp = await fetch(tokenUri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion
        }).toString()
      });
      const data = await resp.json();
      if (!resp.ok || !data.access_token) {
        return { error: data.error_description || "Google rejected the service account credentials." };
      }
      ga4TokenCache = {
        token: data.access_token,
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1e3
      };
      return { token: data.access_token };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Could not build the GA4 access token." };
    }
  };
  app.get("/api/admin/ga4/report", async (req, res) => {
    const admin = await requireAdminAuth(req);
    if (!admin) return res.status(403).json({ error: "Administrator access required." });
    const propertyId = (process.env.GA4_PROPERTY_ID || "").replace(/^properties\//, "").trim();
    if (!propertyId) {
      return res.json({
        configured: false,
        reason: "GA4_PROPERTY_ID is not set on the server.",
        measurementId: process.env.GA4_MEASUREMENT_ID || "G-GQX9V9CEH4"
      });
    }
    const tokenResult = await getGa4AccessToken();
    if (!tokenResult.token) {
      return res.json({
        configured: false,
        reason: tokenResult.error || "GA4 Data API credentials are not configured.",
        measurementId: process.env.GA4_MEASUREMENT_ID || "G-GQX9V9CEH4"
      });
    }
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 28));
    try {
      const resp = await fetch(
        `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenResult.token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            dateRanges: [{ startDate: `${days}daysAgo`, endDate: "today" }],
            dimensions: [{ name: "date" }],
            metrics: [
              { name: "activeUsers" },
              { name: "sessions" },
              { name: "screenPageViews" },
              { name: "averageSessionDuration" },
              { name: "bounceRate" }
            ]
          })
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        return res.status(502).json({ configured: true, error: data.error?.message || "GA4 Data API request failed." });
      }
      const totals = data.totals?.[0]?.metricValues?.map((m) => Number(m.value || 0)) || [0, 0, 0, 0, 0];
      const rows = (data.rows || []).map((row) => {
        const raw = row.dimensionValues?.[0]?.value || "";
        const iso = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw;
        const m = row.metricValues?.map((v) => Number(v.value || 0)) || [];
        return { date: iso, activeUsers: m[0] || 0, sessions: m[1] || 0, pageViews: m[2] || 0 };
      });
      return res.json({
        configured: true,
        source: "GA4 Data API (live)",
        propertyId,
        days,
        totals: {
          activeUsers: totals[0] || 0,
          sessions: totals[1] || 0,
          pageViews: totals[2] || 0,
          avgSessionDurationSeconds: totals[3] || 0,
          bounceRate: totals[4] || 0
        },
        rows,
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (err) {
      return res.status(502).json({
        configured: true,
        error: err instanceof Error ? err.message : "Could not reach the GA4 Data API."
      });
    }
  });
  app.get("/api/integrations/status", (_req, res) => {
    res.json({
      excelConfigured: isMicrosoftGraphConfigured(),
      emailConfigured: isSmtpConfigured(),
      envOwnerEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"),
      razorpayConfigured: razorpayReady(),
      razorpayTestMode: razorpayReady() && !razorpayIsLiveMode(),
      razorpayWebhookConfigured: Boolean(razorpayWebhookSecret()),
      stripeConfigured: stripeReady(),
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
      manualPaymentsOnly: true,
      settlementCurrency: "INR",
      ga4MeasurementId: process.env.GA4_MEASUREMENT_ID || "G-GQX9V9CEH4",
      ga4DataApiConfigured: Boolean(
        process.env.GA4_PROPERTY_ID && (resolveServiceAccountJson() || process.env.GA4_ACCESS_TOKEN)
      ),
      stripeTestMode: stripeReady() && !stripeIsLiveMode(),
      firebaseAdminConfigured: Boolean(trustedDb && trustedAuth),
      // Public project id only (never credentials) — lets a deployment prove
      // the browser bundle and the Admin SDK are pointed at the same project.
      firebaseProjectId: FIREBASE_PROJECT_ID || null
    });
  });
  app.get("/api/pricing", (_req, res) => {
    const overrides = loadPricingOverrides();
    const yearlyOffer = getYearlyPromotionalOffer();
    res.json({
      currencyBase: "INR",
      manualPaymentsOnly: true,
      autoRenewSupported: false,
      plans: CORE_PLANS,
      addons: ADDON_SERVICES,
      pricing: overrides,
      yearlyOffer: {
        ...yearlyOffer,
        monthlyPriceInr: overrides.businessMonthlyPrice,
        yearlyPriceInr: overrides.businessYearlyPrice,
        annualAtMonthlyRateInr: overrides.businessMonthlyPrice * 12,
        savingsInr: overrides.businessMonthlyPrice * 12 - overrides.businessYearlyPrice,
        approxMonthlyInr: Number((overrides.businessYearlyPrice / 12).toFixed(2))
      }
    });
  });
  app.post("/api/admin/pricing", async (req, res) => {
    const admin = await requireAdminAuth(req);
    if (!admin) {
      return res.status(403).json({ error: "Administrator access required." });
    }
    try {
      if (!req.body?.pricing || typeof req.body.pricing !== "object" || Array.isArray(req.body.pricing)) {
        return res.status(400).json({ error: "Provide valid pricing settings." });
      }
      const overrides = normalizePricingOverrides(req.body.pricing);
      const temporary = `${PRICING_OVERRIDES_FILE}.tmp`;
      fs2.writeFileSync(temporary, JSON.stringify(overrides, null, 2), "utf-8");
      fs2.renameSync(temporary, PRICING_OVERRIDES_FILE);
      pricingOverridesCache = null;
      return res.json({ ok: true, pricing: overrides });
    } catch {
      return res.status(503).json({ error: "Unable to save pricing. Please try again." });
    }
  });
  app.post("/api/payments/create-checkout", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkRateLimit(req.ip || "unknown", 30, 6e4)) {
      return res.status(429).json({ error: "Too many checkout attempts. Try again shortly." });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in with a verified account to continue." });
    if (!stripeReady() || !trustedDb) return res.status(503).json({ error: "Card checkout is currently unavailable." });
    try {
      const { itemType, expectedAmountInr, pageQuantity, expectedCredits, expectedDays } = req.body || {};
      const quote = await resolveCheckoutQuote(String(itemType || ""), "INR", pageQuantity);
      if (!quote || quote.amountInr <= 0 || quote.amountInr !== expectedAmountInr || itemType === "pay_as_you_go" && quote.pagesGranted !== pageQuantity || expectedCredits !== void 0 && quote.creditsGranted !== expectedCredits || expectedDays !== void 0 && quote.validityDays !== expectedDays) {
        return res.status(409).json({ error: "The price or quantity changed. Refresh pricing and try again." });
      }
      const profile = await trustedDb.collection("users").doc(buyer.uid).get();
      if (!profile.exists) return res.status(409).json({ error: "Your account is still being set up. Try again shortly." });
      const checkoutId = `chk_${crypto.randomUUID().replaceAll("-", "")}`;
      const session = {
        ...quote,
        checkoutId,
        userId: buyer.uid,
        customerEmail: buyer.email,
        liveMode: stripeIsLiveMode(),
        expiresAtMs: Date.now() + 15 * 6e4
      };
      await trustedDb.collection("stripe_checkouts").doc(checkoutId).create(session);
      return res.json({ ...quote, checkoutId });
    } catch {
      return res.status(503).json({ error: "Unable to prepare checkout. Try again shortly." });
    }
  });
  app.post("/api/payments/stripe/create-session", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkRateLimit(req.ip || "unknown", 30, 6e4)) {
      return res.status(429).json({ error: "Too many checkout attempts. Try again shortly." });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in with a verified account to continue." });
    const stripe = stripeClient();
    if (!stripeReady() || !trustedDb || !stripe) return res.status(503).json({ error: "Card checkout is currently unavailable." });
    const checkoutId = String(req.body?.checkoutId || "");
    if (!/^chk_[a-f0-9]{32}$/.test(checkoutId)) return res.status(400).json({ error: "Invalid checkout." });
    try {
      const stored = await trustedDb.collection("stripe_checkouts").doc(checkoutId).get();
      const quote = stored.data();
      if (!quote || quote.userId !== buyer.uid || quote.liveMode !== stripeIsLiveMode() || quote.expiresAtMs < Date.now()) {
        return res.status(409).json({ error: "This quote is unavailable. Reopen checkout for a new quote." });
      }
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        success_url: `${paymentOrigin}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${paymentOrigin}/pricing?checkout=cancelled`,
        customer_email: quote.customerEmail,
        client_reference_id: checkoutId,
        line_items: [{
          price_data: {
            currency: "inr",
            unit_amount: Math.round(quote.amountInr * 100),
            product_data: { name: quote.itemName, description: quote.validityLabel }
          },
          quantity: 1
        }],
        metadata: { app: "docipdf", checkoutId, userId: quote.userId, itemType: quote.itemType }
      }, { idempotencyKey: checkoutId });
      if (!session.url) return res.status(409).json({ error: "This Stripe session is no longer open." });
      return res.json({ url: session.url });
    } catch {
      return res.status(502).json({ error: "Unable to open Stripe Checkout. Try again shortly." });
    }
  });
  app.post(["/api/payments/stripe/resume", "/api/payments/stripe/confirm"], async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkRateLimit(req.ip || "unknown", 30, 6e4)) {
      return res.status(429).json({ error: "Too many payment checks. Try again shortly." });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in to the account used for this purchase." });
    const stripe = stripeClient();
    if (!stripe || !trustedDb) return res.status(503).json({ error: "Payment verification is currently unavailable." });
    const sessionId = String(req.body?.sessionId || "");
    if (!/^cs_(test|live)_[a-zA-Z0-9]{10,200}$/.test(sessionId)) {
      return res.status(400).json({ error: "Invalid Stripe session." });
    }
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const result = await fulfillStripeSession(session, buyer.uid);
      if (!result) return res.status(404).json({ error: "Payment was not found for this account." });
      if (result.status === "Pending") return res.status(402).json({ error: "Stripe is still processing this payment. Check again shortly." });
      return res.json(result);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError) {
        return res.status(404).json({ error: "Payment was not found for this account." });
      }
      return res.status(503).json({ error: "Could not check the payment. Retry confirmation without paying again." });
    }
  });
  app.post("/api/payments/razorpay/order", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkRateLimit(req.ip || "unknown", 30, 6e4)) {
      return res.status(429).json({ error: "Too many checkout attempts. Try again shortly." });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in with a verified account to continue." });
    if (!razorpayReady() || !trustedDb) return res.status(503).json({ error: "Card checkout is currently unavailable." });
    try {
      const { itemType, expectedAmountInr, pageQuantity, expectedCredits, expectedDays } = req.body || {};
      const quote = await resolveCheckoutQuote(String(itemType || ""), "INR", pageQuantity);
      if (!quote || quote.amountInr <= 0 || quote.amountInr !== expectedAmountInr || itemType === "pay_as_you_go" && quote.pagesGranted !== pageQuantity || expectedCredits !== void 0 && quote.creditsGranted !== expectedCredits || expectedDays !== void 0 && quote.validityDays !== expectedDays) {
        return res.status(409).json({ error: "The price or quantity changed. Refresh pricing and try again." });
      }
      const profile = await trustedDb.collection("users").doc(buyer.uid).get();
      if (!profile.exists) return res.status(409).json({ error: "Your account is still being set up. Try again shortly." });
      const checkoutId = `chk_${crypto.randomUUID().replaceAll("-", "")}`;
      const amountPaise = Math.round(quote.amountInr * 100);
      const created = await razorpayApi("/orders", {
        method: "POST",
        body: {
          amount: amountPaise,
          currency: "INR",
          receipt: checkoutId,
          notes: { app: "docipdf", checkoutId, userId: buyer.uid, itemType: quote.itemType }
        }
      });
      if (!created.ok || !created.data.id) {
        return res.status(502).json({ error: "Unable to open Razorpay Checkout. Try again shortly." });
      }
      const record = {
        ...quote,
        checkoutId,
        userId: buyer.uid,
        customerEmail: buyer.email,
        liveMode: razorpayIsLiveMode(),
        expiresAtMs: Date.now() + 15 * 6e4,
        razorpayOrderId: created.data.id,
        orderState: "created",
        createdAtMs: Date.now()
      };
      await trustedDb.collection("razorpay_orders").doc(created.data.id).set(record);
      return res.json({
        checkoutId,
        razorpayOrderId: created.data.id,
        // The key id is publishable by design; the key secret never leaves the server.
        keyId: process.env.RAZORPAY_KEY_ID,
        amountPaise,
        currency: "INR",
        amountInr: quote.amountInr,
        itemName: quote.itemName,
        validityLabel: quote.validityLabel
      });
    } catch {
      return res.status(503).json({ error: "Unable to prepare checkout. Try again shortly." });
    }
  });
  app.post("/api/payments/razorpay/verify", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!checkRateLimit(req.ip || "unknown", 30, 6e4)) {
      return res.status(429).json({ error: "Too many payment checks. Try again shortly." });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in to the account used for this purchase." });
    if (!razorpayReady() || !trustedDb) return res.status(503).json({ error: "Payment verification is currently unavailable." });
    const orderId = String(req.body?.razorpay_order_id || "");
    const paymentId = String(req.body?.razorpay_payment_id || "");
    const signature = String(req.body?.razorpay_signature || "");
    if (!/^order_[A-Za-z0-9]{1,64}$/.test(orderId) || !/^pay_[A-Za-z0-9]{1,64}$/.test(paymentId)) {
      return res.status(400).json({ error: "Invalid payment response." });
    }
    if (!verifyRazorpayCheckoutSignature(orderId, paymentId, signature)) {
      return res.status(400).json({ error: "Payment signature could not be verified." });
    }
    try {
      let payment = await razorpayApi(`/payments/${paymentId}`);
      if (!payment.ok || payment.data.id !== paymentId || payment.data.order_id !== orderId) {
        return res.status(404).json({ error: "Payment was not found for this account." });
      }
      if (payment.data.status === "authorized") {
        const captured = await razorpayApi(`/payments/${paymentId}/capture`, {
          method: "POST",
          body: { amount: payment.data.amount, currency: payment.data.currency }
        });
        if (captured.ok) payment = { ok: true, data: captured.data };
      }
      if (payment.data.status !== "captured") {
        return res.status(402).json({ error: "Razorpay is still processing this payment. Check again shortly." });
      }
      const stored = await trustedDb.collection("razorpay_orders").doc(orderId).get();
      const quote = stored.data();
      if (!quote || quote.userId !== buyer.uid) {
        return res.status(404).json({ error: "Payment was not found for this account." });
      }
      if (payment.data.currency.toUpperCase() !== "INR" || payment.data.amount !== Math.round(quote.amountInr * 100)) {
        return res.status(409).json({ error: "Payment amount did not match this order." });
      }
      const result = await fulfillRazorpayOrder(orderId, paymentId, "paid");
      if (!result) return res.status(404).json({ error: "Payment was not found for this account." });
      return res.json(result);
    } catch {
      return res.status(503).json({ error: "Could not check the payment. Retry confirmation without paying again." });
    }
  });
  app.post("/api/human-review/orders", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in to submit a review order." });
    if (!trustedDb) return res.status(503).json({ error: "Order submission is temporarily unavailable." });
    const db = trustedDb;
    const { orderId, fileName, instructions } = req.body || {};
    if (typeof orderId !== "string" || !/^HRV-[0-9A-F]{32}$/.test(orderId) || typeof fileName !== "string" || !fileName.trim() || fileName.length > 255 || typeof instructions !== "string" || !instructions.trim() || instructions.length > 3e3) {
      return res.status(400).json({ error: "Select a PDF and enter your review instructions." });
    }
    const userRef = db.collection("users").doc(buyer.uid);
    const orderRef = db.collection("human_review_orders").doc(orderId);
    try {
      const grants = await db.collection("credit_grants").where("userId", "==", buyer.uid).get();
      const eligible = grants.docs.filter((grant) => grant.data().itemType === "human_review" && !grant.data().orderId);
      const submitted = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(orderRef);
        if (existing.exists) return existing.data()?.userId === buyer.uid;
        const profile = (await transaction.get(userRef)).data();
        if (!profile || Number(profile.exclusiveUses?.human_document_review ?? 0) < 1) return false;
        for (const grant of eligible) {
          const record = (await transaction.get(grant.ref)).data();
          if (!record || record.orderId) continue;
          const payment = (await transaction.get(db.collection("payments").doc(grant.id))).data();
          if (payment?.status !== "Confirmed") continue;
          transaction.update(grant.ref, { orderId });
          transaction.update(userRef, {
            "exclusiveUses.human_document_review": FieldValue.increment(-1),
            updatedAt: FieldValue.serverTimestamp()
          });
          transaction.create(orderRef, {
            orderId,
            userId: buyer.uid,
            customerName: String(profile.displayName || "DociPDF Customer").slice(0, 120),
            customerEmail: buyer.email,
            fileName,
            instructions,
            priceInr: payment.amountInr,
            priceUsd: payment.amountUsd,
            currency: "INR",
            displayAmount: payment.displayAmount,
            paymentStatus: "Confirmed",
            reviewStatus: "Submitted",
            adminNotes: "",
            completedSummary: "",
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
          });
          return true;
        }
        return false;
      });
      if (!submitted) return res.status(402).json({ error: "Purchase a Human Document Review before submitting an order." });
      return res.json({ orderId });
    } catch {
      return res.status(503).json({ error: "Unable to submit your review request. Try again shortly." });
    }
  });
  app.post("/api/payments/verify", async (req, res) => {
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: "Sign in with a verified account to continue." });
    return res.status(402).json({ error: "Use Stripe Checkout to complete your payment." });
  });
  app.post("/api/payments/webhook", (req, res) => {
    const signatureHeader = String(
      req.headers["x-razorpay-signature"] || req.headers["x-docipdf-signature"] || ""
    );
    const rawPayload = JSON.stringify(req.body || {});
    const expectedSig = signHmac(rawPayload, PAYMENT_WEBHOOK_SECRET);
    if (!timingSafeHexEqual(signatureHeader, expectedSig)) {
      return res.status(401).json({ received: false, verified: false, error: "Invalid webhook HMAC signature." });
    }
    const eventType = String(req.body?.event || "payment.status");
    const checkoutId = String(req.body?.checkoutId || "");
    return res.json({
      received: true,
      verified: true,
      event: eventType,
      checkoutId,
      processedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.post("/api/subscriptions/cancel", async (req, res) => {
    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser || !authUser.emailVerified) {
      return res.status(401).json({ error: "Authenticated verified Google account required." });
    }
    return res.json({
      cancelled: true,
      userId: authUser.uid,
      subscriptionStatus: "cancelled",
      subscriptionAutoRenew: false,
      cancelledAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.post("/api/ai/document-dna", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 30, 6e4)) {
      return res.status(429).json({ error: "Rate limit exceeded. Please wait a moment before analysing another document." });
    }
    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: "Sign in with a verified account to use AI-powered analysis." });
    }
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini AI service is not configured on this server. Check GEMINI_API_KEY in Settings > Secrets."
      });
    }
    const { fileName, pageCount, dimensionsSummary, fonts, blankPages, duplicatePages, imageCount, sampleText, structuralIssues } = req.body || {};
    if (!fileName || typeof pageCount !== "number") {
      return res.status(400).json({ error: "Invalid document structure payload." });
    }
    try {
      const prompt = `You are a PDF Document Structure & Quality Analyst for DociPDF.
Analyze the following REAL extracted PDF structural inspection data and text sample.
Be strictly factual: never invent issues not supported by the data, and never claim 100% perfection.

File Name: ${String(fileName).slice(0, 200)}
Page Count: ${pageCount}
Page Dimensions Summary: ${String(dimensionsSummary || "").slice(0, 500)}
Detected Fonts: ${JSON.stringify((fonts || []).slice(0, 30))}
Blank Page Numbers: ${JSON.stringify(blankPages || [])}
Potential Duplicate Page Numbers: ${JSON.stringify(duplicatePages || [])}
Embedded Image Operators Count: ${Number(imageCount || 0)}
Deterministic Structural Findings: ${JSON.stringify(structuralIssues || [])}

Extracted Text Sample (first pages):
${String(sampleText || "").slice(0, 1e4)}

Provide:
1. detectedProblems: concise list of genuine formatting, spacing, font, table, OCR, or layout issues observable in the telemetry or text sample.
2. recommendedRepairs: concrete repair actions DociPDF can perform and verify (e.g., Normalize page dimensions, Remove blank pages, Remove duplicate pages, Rebuild PDF cross-reference structure, Run OCR on text-sparse pages, Clean spacing & headings).
3. integrityExplanation: clear 2-3 sentence explanation of the document's structural health and limitations (never promise 100% formatting preservation).`;
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedProblems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    description: { type: Type.STRING },
                    pageHint: { type: Type.STRING }
                  }
                }
              },
              recommendedRepairs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionId: { type: Type.STRING },
                    title: { type: Type.STRING },
                    reason: { type: Type.STRING }
                  }
                }
              },
              integrityExplanation: { type: Type.STRING },
              headingsDetected: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              tableHints: { type: Type.STRING }
            }
          }
        }
      });
      const parsed = JSON.parse((response.text || "{}").trim());
      return res.json(parsed);
    } catch (err) {
      return res.status(502).json({
        error: `Document DNA AI analysis failed: ${err instanceof Error ? err.message : String(err)}`
      });
    }
  });
  app.post("/api/ai/ocr", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 20, 6e4)) {
      return res.status(429).json({ error: "OCR rate limit reached. Please wait a minute." });
    }
    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: "Sign in with a verified account to use AI OCR." });
    }
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini AI OCR service is not configured. Check GEMINI_API_KEY in Settings > Secrets."
      });
    }
    const { pages, language } = req.body || {};
    if (!Array.isArray(pages) || pages.length === 0 || pages.length > 5) {
      return res.status(400).json({ error: "Provide 1 to 5 rendered page images for OCR." });
    }
    try {
      const parts = [];
      for (const p of pages) {
        const raw = String(p.imageBase64 || "");
        const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
        const mimeType = match ? match[1] : "image/png";
        const data = match ? match[2] : raw;
        if (data.length > 6e6) {
          return res.status(413).json({ error: "Rendered page image exceeds size limit." });
        }
        parts.push({ inlineData: { mimeType, data } });
      }
      parts.push({
        text: `Perform accurate OCR transcription on these ${pages.length} document page image(s). Target language hint: ${String(language || "Auto-detect")}.
Return JSON with:
- pages: array of { pageNumber, extractedText, confidenceSummary, uncertainSegments (list of strings where handwriting, blur, or low contrast made recognition uncertain) }.`
      });
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pageNumber: { type: Type.INTEGER },
                    extractedText: { type: Type.STRING },
                    confidenceSummary: { type: Type.STRING },
                    uncertainSegments: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING }
                    }
                  }
                }
              }
            }
          }
        }
      });
      return res.json(JSON.parse((response.text || "{}").trim()));
    } catch (err) {
      return res.status(502).json({
        error: `OCR processing failed: ${err instanceof Error ? err.message : String(err)}`
      });
    }
  });
  app.post("/api/ai/privacy-radar", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 30, 6e4)) {
      return res.status(429).json({ error: "Rate limit exceeded." });
    }
    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: "Sign in with a verified account to run Privacy Radar." });
    }
    try {
      if (!trustedDb) return res.status(503).json({ error: "Could not verify Privacy Radar access." });
      const [membership, profile] = await trustedDb.getAll(
        trustedDb.collection("admins").doc(account.uid),
        trustedDb.collection("users").doc(account.uid)
      );
      if (!membership.exists && Number(profile.data()?.exclusiveUses?.privacy_radar ?? 0) < 1) {
        return res.status(402).json({ error: "A Privacy Radar purchase is required." });
      }
    } catch {
      return res.status(503).json({ error: "Could not verify Privacy Radar access." });
    }
    const { pagesText } = req.body || {};
    if (!Array.isArray(pagesText) || pagesText.length === 0) {
      return res.status(400).json({ error: "No page text provided for Privacy Radar inspection." });
    }
    const findings = [];
    const seen = /* @__PURE__ */ new Set();
    const addFinding = (category, value, pageNumber, source) => {
      const trimmed = value.trim();
      if (!trimmed || trimmed.length < 3) return;
      const key = `${pageNumber}:${category}:${trimmed.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push({
        id: `pr_${findings.length + 1}_${pageNumber}`,
        category,
        value: trimmed,
        pageNumber,
        source
      });
    };
    const emailRx = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const phoneRx = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g;
    const ssnOrIdRx = /\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{1,2}\d{6,9}\b/g;
    const cardOrIbanRx = /\b(?:\d[ -]*?){13,19}\b|\b[A-Z]{2}\d{2}[A-Z0-9]{11,26}\b/g;
    for (const p of pagesText.slice(0, 30)) {
      const pageNum = Number(p.pageNumber || 1);
      const txt = String(p.text || "");
      for (const m of txt.match(emailRx) || []) addFinding("Email", m, pageNum, "pattern");
      for (const m of txt.match(phoneRx) || []) addFinding("Phone", m, pageNum, "pattern");
      for (const m of txt.match(ssnOrIdRx) || []) addFinding("Identification", m, pageNum, "pattern");
      for (const m of txt.match(cardOrIbanRx) || []) addFinding("Financial", m, pageNum, "pattern");
    }
    const ai = getGeminiClient();
    if (ai) {
      try {
        const snippet = pagesText.slice(0, 12).map((p) => `[Page ${p.pageNumber}]
${String(p.text || "").slice(0, 1800)}`).join("\n\n");
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `Identify sensitive personal names, street addresses, identification numbers, and financial details in these document pages. Only return exact substrings that appear verbatim in the text.

${snippet}`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                entities: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: { type: Type.STRING },
                      value: { type: Type.STRING },
                      pageNumber: { type: Type.INTEGER }
                    }
                  }
                }
              }
            }
          }
        });
        const parsed = JSON.parse((response.text || "{}").trim());
        for (const ent of parsed.entities || []) {
          const cat = ent.category?.toLowerCase() || "";
          let mapped = "Name";
          if (cat.includes("address")) mapped = "Address";
          else if (cat.includes("finan") || cat.includes("bank") || cat.includes("card")) mapped = "Financial";
          else if (cat.includes("id") || cat.includes("ssn") || cat.includes("passport")) mapped = "Identification";
          else if (cat.includes("email")) mapped = "Email";
          else if (cat.includes("phone")) mapped = "Phone";
          addFinding(mapped, ent.value, Number(ent.pageNumber || 1), "ai");
        }
      } catch {
      }
    }
    return res.json({ findings, aiEnhanced: Boolean(ai) });
  });
  app.post("/api/ai/document-rescue", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 20, 6e4)) {
      return res.status(429).json({ error: "Rate limit exceeded." });
    }
    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: "Sign in with a verified account to use Document Rescue AI." });
    }
    try {
      if (!trustedDb) return res.status(503).json({ error: "Could not verify Document Rescue access." });
      const grantStore = trustedDb.collection("credit_grants");
      const [membership, grants] = await Promise.all([
        trustedDb.collection("admins").doc(account.uid).get(),
        grantStore.where("userId", "==", account.uid).get()
      ]);
      const rescuePayments = grants.docs.filter((grant) => grant.data().itemType === "document_rescue");
      if (!membership.exists) {
        const receipts = rescuePayments.length ? await trustedDb.getAll(...rescuePayments.map((grant) => trustedDb.collection("payments").doc(grant.id))) : [];
        if (!receipts.some((receipt) => receipt.data()?.status === "Confirmed")) {
          return res.status(402).json({ error: "A verified Document Rescue purchase is required." });
        }
      }
    } catch {
      return res.status(503).json({ error: "Could not verify Document Rescue access." });
    }
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: "Gemini AI Rescue service requires GEMINI_API_KEY in Settings > Secrets."
      });
    }
    const { text, goal } = req.body || {};
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "Document text is required for rescue." });
    }
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Clean, repair broken line-wraps, reconstruct headings/tables, and preserve every factual detail from the following extracted PDF text without inventing content.
Goal: ${String(goal || "Clean structural formatting repair")}

Text:
${text.slice(0, 14e3)}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reconstructedTitle: { type: Type.STRING },
              cleanedSections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    body: { type: Type.STRING }
                  }
                }
              },
              unresolvedNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            }
          }
        }
      });
      return res.json(JSON.parse((response.text || "{}").trim()));
    } catch (err) {
      return res.status(502).json({
        error: `Document rescue AI failed: ${err instanceof Error ? err.message : String(err)}`
      });
    }
  });
  app.post("/api/customer-requests/submit", async (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 15, 6e4)) {
      return res.status(429).json({ error: "Too many requests submitted. Please wait a minute." });
    }
    const body = req.body || {};
    const requestId = String(body.requestId || "").trim();
    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").trim();
    const country = String(body.country || "").trim();
    const category = String(body.category || "").trim();
    const subject = String(body.subject || "").trim();
    const requirement = String(body.requirement || "").trim();
    const relatedTool = String(body.relatedTool || "General").trim();
    const priority = String(body.priority || "Normal").trim();
    const attachmentName = String(body.attachmentName || "None").trim();
    const submittedAt = String(body.submittedAt || (/* @__PURE__ */ new Date()).toISOString());
    const ownerEmail = String(body.ownerNotificationEmail || "").trim();
    if (!requestId || !customerName || !customerEmail || !subject || !requirement) {
      return res.status(400).json({ error: "Missing required customer requirement fields." });
    }
    const rowValues = [
      requestId,
      submittedAt,
      customerName,
      customerEmail,
      country,
      category,
      subject,
      requirement,
      relatedTool,
      priority,
      attachmentName,
      "New",
      "",
      submittedAt
    ];
    const [excelResult, emailResult] = await Promise.all([
      syncRequestToMicrosoftExcel(rowValues),
      sendRequirementEmails({
        requestId,
        customerName,
        customerEmail,
        country,
        category,
        subject,
        requirement,
        relatedTool,
        priority,
        submittedAt,
        ownerEmail
      })
    ]);
    return res.json({
      requestId,
      excelSynced: excelResult.synced,
      excelDetail: excelResult.detail,
      emailSent: emailResult.emailSent,
      emailDetail: emailResult.detail
    });
  });
  app.post("/api/customer-requests/export-xlsx", async (req, res) => {
    const adminUser = await requireAdminAuth(req);
    if (!adminUser) {
      return res.status(403).json({ error: "Administrator privileges required." });
    }
    const requests = Array.isArray(req.body?.requests) ? req.body.requests : [];
    const rows = requests.map((r) => [
      String(r.requestId || ""),
      String(r.createdAtFormatted || r.createdAt || ""),
      String(r.customerName || ""),
      String(r.customerEmail || ""),
      String(r.country || ""),
      String(r.category || ""),
      String(r.subject || ""),
      String(r.requirement || ""),
      String(r.relatedTool || ""),
      String(r.priority || ""),
      String(r.attachmentName || "None"),
      String(r.status || "New"),
      String(r.adminNotes || ""),
      String(r.updatedAtFormatted || r.updatedAt || "")
    ]);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS, ...rows]);
    ws["!cols"] = [
      { wch: 20 },
      { wch: 22 },
      { wch: 20 },
      { wch: 26 },
      { wch: 16 },
      { wch: 22 },
      { wch: 28 },
      { wch: 45 },
      { wch: 20 },
      { wch: 12 },
      { wch: 22 },
      { wch: 18 },
      { wch: 28 },
      { wch: 22 }
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Customer Requests");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="DociPDF_Customer_Requirements.xlsx"');
    return res.send(buffer);
  });
  app.post("/api/human-review/notify", async (req, res) => {
    const adminUser = await requireAdminAuth(req);
    if (!adminUser) {
      return res.status(403).json({ error: "Administrator privileges required." });
    }
    const { customerEmail, customerName, orderId, fileName, completedSummary } = req.body || {};
    if (!isSmtpConfigured()) {
      return res.json({
        sent: false,
        detail: "SMTP credentials not configured on server; status updated in dashboard."
      });
    }
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE === "true" || port === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: String(customerEmail),
        subject: `Human Document Review Completed \u2013 DociPDF (${orderId})`,
        text: `Hello ${customerName},

Your Human Document Review order (${orderId}) for "${fileName}" is now completed.

Reviewer Summary:
${completedSummary}

You can view the full update in your DociPDF dashboard.
`
      });
      return res.json({ sent: true, detail: `Completion email sent to ${customerEmail}` });
    } catch (err) {
      return res.json({ sent: false, detail: err instanceof Error ? err.message : String(err) });
    }
  });
  const cloudOAuthStates = /* @__PURE__ */ new Map();
  const cloudSessions = /* @__PURE__ */ new Map();
  function getAppOrigin(req) {
    const envUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
    if (envUrl && envUrl !== "MY_APP_URL" && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  function getDropboxCreds() {
    const clientId = (process.env.DROPBOX_CLIENT_ID || "").trim();
    const clientSecret = (process.env.DROPBOX_CLIENT_SECRET || "").trim();
    return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
  }
  function getOneDriveCreds() {
    const clientId = (process.env.ONEDRIVE_CLIENT_ID || "").trim();
    const clientSecret = (process.env.ONEDRIVE_CLIENT_SECRET || "").trim();
    const tenant = (process.env.ONEDRIVE_TENANT || "common").trim() || "common";
    return { clientId, clientSecret, tenant, configured: Boolean(clientId && clientSecret) };
  }
  function cleanupExpiredCloudMemory() {
    const now = Date.now();
    for (const [k, v] of cloudOAuthStates.entries()) {
      if (v.expiresAtMs < now) cloudOAuthStates.delete(k);
    }
    for (const [k, v] of cloudSessions.entries()) {
      if (v.expiresAtMs < now) cloudSessions.delete(k);
    }
  }
  function readCloudSession(req, expectedProvider) {
    cleanupExpiredCloudMemory();
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return null;
    const handle = authHeader.slice(7).trim();
    if (!handle || handle.length < 32) return null;
    const session = cloudSessions.get(handle);
    if (!session || session.provider !== expectedProvider || session.expiresAtMs < Date.now()) {
      return null;
    }
    return session;
  }
  function renderOAuthPopupResultHtml(payload) {
    const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
    const isOk = Boolean(payload.ok);
    const statusText = isOk ? "Account connected. Returning to DociPDF..." : "Unable to complete connection. You may close this window.";
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>DociPDF Cloud Connection</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #FAF8FB; color: #400847; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 420px; background: #fff; border: 1px solid rgba(64,8,71,0.15); border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 10px 30px rgba(64,8,71,0.08); }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #5D4B61; margin: 0; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>DociPDF</h1>
      <p id="status">${statusText}</p>
    </div>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, 250);
        } else {
          document.getElementById('status').textContent = payload.ok
            ? 'Connected. Please return to the DociPDF tab.'
            : (payload.error || 'Connection cancelled.');
        }
      })();
    </script>
  </body>
</html>`;
  }
  app.get("/api/cloud/status", (req, res) => {
    const origin = getAppOrigin(req);
    const dropbox = getDropboxCreds();
    const onedrive = getOneDriveCreds();
    return res.json({
      googleDrive: {
        configured: true,
        method: "Google Workspace OAuth + Google Picker API"
      },
      dropbox: {
        configured: dropbox.configured,
        callbackUrl: `${origin}/auth/dropbox/callback`,
        requiredEnvVars: ["DROPBOX_CLIENT_ID", "DROPBOX_CLIENT_SECRET"]
      },
      onedrive: {
        configured: onedrive.configured,
        callbackUrl: `${origin}/auth/onedrive/callback`,
        requiredEnvVars: ["ONEDRIVE_CLIENT_ID", "ONEDRIVE_CLIENT_SECRET"]
      }
    });
  });
  app.get("/api/cloud/:provider/auth-url", (req, res) => {
    const ip = req.ip || "unknown";
    if (!checkRateLimit(ip, 30, 6e4)) {
      return res.status(429).json({ error: "Too many authentication attempts. Please wait a moment." });
    }
    const provider = req.params.provider;
    if (provider !== "dropbox" && provider !== "onedrive") {
      return res.status(400).json({ error: "Unsupported cloud provider." });
    }
    cleanupExpiredCloudMemory();
    const origin = getAppOrigin(req);
    const redirectUri = `${origin}/auth/${provider}/callback`;
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
    const state = crypto.randomBytes(24).toString("hex");
    if (provider === "dropbox") {
      const creds2 = getDropboxCreds();
      if (!creds2.configured) {
        return res.status(412).json({
          configured: false,
          provider: "dropbox",
          callbackUrl: redirectUri,
          requiredEnvVars: ["DROPBOX_CLIENT_ID", "DROPBOX_CLIENT_SECRET"],
          error: "Dropbox OAuth credentials (DROPBOX_CLIENT_ID and DROPBOX_CLIENT_SECRET) are not configured on the server yet."
        });
      }
      cloudOAuthStates.set(state, {
        provider: "dropbox",
        codeVerifier,
        redirectUri,
        expiresAtMs: Date.now() + 10 * 6e4
      });
      const params2 = new URLSearchParams({
        client_id: creds2.clientId,
        response_type: "code",
        redirect_uri: redirectUri,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
        token_access_type: "online",
        scope: "files.metadata.read files.content.read account_info.read"
      });
      return res.json({
        configured: true,
        provider: "dropbox",
        url: `https://www.dropbox.com/oauth2/authorize?${params2.toString()}`,
        redirectUri
      });
    }
    const creds = getOneDriveCreds();
    if (!creds.configured) {
      return res.status(412).json({
        configured: false,
        provider: "onedrive",
        callbackUrl: redirectUri,
        requiredEnvVars: ["ONEDRIVE_CLIENT_ID", "ONEDRIVE_CLIENT_SECRET"],
        error: "Microsoft OneDrive OAuth credentials (ONEDRIVE_CLIENT_ID and ONEDRIVE_CLIENT_SECRET) are not configured on the server yet."
      });
    }
    cloudOAuthStates.set(state, {
      provider: "onedrive",
      codeVerifier,
      redirectUri,
      expiresAtMs: Date.now() + 10 * 6e4
    });
    const params = new URLSearchParams({
      client_id: creds.clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      response_mode: "query",
      scope: "Files.Read User.Read",
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account"
    });
    return res.json({
      configured: true,
      provider: "onedrive",
      url: `https://login.microsoftonline.com/${encodeURIComponent(creds.tenant)}/oauth2/v2.0/authorize?${params.toString()}`,
      redirectUri
    });
  });
  app.get(["/auth/dropbox/callback", "/auth/dropbox/callback/"], async (req, res) => {
    const code = String(req.query.code || "");
    const state = String(req.query.state || "");
    const oauthErr = String(req.query.error_description || req.query.error || "");
    if (oauthErr) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "dropbox",
        error: oauthErr.slice(0, 240)
      }));
    }
    const stateEntry = cloudOAuthStates.get(state);
    cloudOAuthStates.delete(state);
    if (!code || !stateEntry || stateEntry.provider !== "dropbox" || stateEntry.expiresAtMs < Date.now()) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "dropbox",
        error: "Dropbox sign-in session expired or invalid. Please try connecting again."
      }));
    }
    const creds = getDropboxCreds();
    if (!creds.configured) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "dropbox",
        error: "Dropbox server credentials are not configured."
      }));
    }
    try {
      const tokenBody = new URLSearchParams({
        code,
        grant_type: "authorization_code",
        redirect_uri: stateEntry.redirectUri,
        code_verifier: stateEntry.codeVerifier,
        client_id: creds.clientId,
        client_secret: creds.clientSecret
      });
      const tokenResp = await fetch("https://api.dropboxapi.com/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenBody.toString()
      });
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || "Unable to verify Dropbox authorization code.");
      }
      let accountName = "Dropbox Account";
      let accountEmail = "";
      try {
        const acctResp = await fetch("https://api.dropboxapi.com/2/users/get_current_account", {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenData.access_token}` }
        });
        if (acctResp.ok) {
          const acct = await acctResp.json();
          accountName = acct.name?.display_name || accountName;
          accountEmail = acct.email || "";
        }
      } catch {
      }
      const sessionHandle = crypto.randomBytes(32).toString("hex");
      cloudSessions.set(sessionHandle, {
        provider: "dropbox",
        accessToken: tokenData.access_token,
        accountName,
        accountEmail,
        expiresAtMs: Date.now() + 30 * 6e4
      });
      return res.send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: true,
        provider: "dropbox",
        sessionHandle,
        accountName,
        accountEmail
      }));
    } catch (err) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "dropbox",
        error: err instanceof Error ? err.message : "Dropbox authentication failed."
      }));
    }
  });
  app.get(["/auth/onedrive/callback", "/auth/onedrive/callback/"], async (req, res) => {
    const code = String(req.query.code || "");
    const state = String(req.query.state || "");
    const oauthErr = String(req.query.error_description || req.query.error || "");
    if (oauthErr) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "onedrive",
        error: oauthErr.slice(0, 240)
      }));
    }
    const stateEntry = cloudOAuthStates.get(state);
    cloudOAuthStates.delete(state);
    if (!code || !stateEntry || stateEntry.provider !== "onedrive" || stateEntry.expiresAtMs < Date.now()) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "onedrive",
        error: "Microsoft OneDrive sign-in session expired or invalid. Please try connecting again."
      }));
    }
    const creds = getOneDriveCreds();
    if (!creds.configured) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "onedrive",
        error: "Microsoft OneDrive server credentials are not configured."
      }));
    }
    try {
      const tokenBody = new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: stateEntry.redirectUri,
        grant_type: "authorization_code",
        code_verifier: stateEntry.codeVerifier
      });
      const tokenResp = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(creds.tenant)}/oauth2/v2.0/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: tokenBody.toString()
        }
      );
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || "Unable to verify Microsoft OneDrive authorization code.");
      }
      let accountName = "OneDrive Account";
      let accountEmail = "";
      try {
        const meResp = await fetch("https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` }
        });
        if (meResp.ok) {
          const me = await meResp.json();
          accountName = me.displayName || accountName;
          accountEmail = me.mail || me.userPrincipalName || "";
        }
      } catch {
      }
      const sessionHandle = crypto.randomBytes(32).toString("hex");
      cloudSessions.set(sessionHandle, {
        provider: "onedrive",
        accessToken: tokenData.access_token,
        accountName,
        accountEmail,
        expiresAtMs: Date.now() + 30 * 6e4
      });
      return res.send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: true,
        provider: "onedrive",
        sessionHandle,
        accountName,
        accountEmail
      }));
    } catch (err) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: "DOCIPDF_CLOUD_AUTH",
        ok: false,
        provider: "onedrive",
        error: err instanceof Error ? err.message : "OneDrive authentication failed."
      }));
    }
  });
  app.post("/api/cloud/disconnect", (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    if (authHeader.startsWith("Bearer ")) {
      cloudSessions.delete(authHeader.slice(7).trim());
    }
    return res.json({ disconnected: true });
  });
  app.get("/api/cloud/dropbox/files", async (req, res) => {
    const session = readCloudSession(req, "dropbox");
    if (!session) {
      return res.status(401).json({ error: "Dropbox session expired or not connected. Please reconnect." });
    }
    const folderPath = String(req.query.path || "");
    const searchQuery = String(req.query.q || "").trim();
    try {
      if (searchQuery) {
        const searchResp = await fetch("https://api.dropboxapi.com/2/files/search_v2", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            query: searchQuery,
            options: { max_results: 60 }
          })
        });
        if (searchResp.status === 401) {
          return res.status(401).json({ error: "Dropbox session expired. Please sign in again." });
        }
        const searchData = await searchResp.json();
        if (!searchResp.ok) {
          throw new Error(searchData.error_summary || "Dropbox search failed.");
        }
        const items2 = (searchData.matches || []).map((m) => m.metadata?.metadata).filter((meta) => Boolean(meta)).map((meta) => ({
          id: String(meta.id || meta.path_lower || meta.name || ""),
          name: String(meta.name || ""),
          pathOrId: String(meta.path_lower || meta.id || ""),
          isFolder: meta[".tag"] === "folder",
          size: typeof meta.size === "number" ? meta.size : 0,
          modifiedAt: typeof meta.server_modified === "string" ? meta.server_modified : ""
        }));
        return res.json({ items: items2 });
      }
      const listResp = await fetch("https://api.dropboxapi.com/2/files/list_folder", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          path: folderPath === "/" ? "" : folderPath,
          limit: 100
        })
      });
      if (listResp.status === 401) {
        return res.status(401).json({ error: "Dropbox session expired. Please sign in again." });
      }
      const listData = await listResp.json();
      if (!listResp.ok) {
        throw new Error(listData.error_summary || "Unable to list Dropbox folder.");
      }
      const items = (listData.entries || []).map((meta) => ({
        id: String(meta.id || meta.path_lower || meta.name || ""),
        name: String(meta.name || ""),
        pathOrId: String(meta.path_lower || meta.id || ""),
        isFolder: meta[".tag"] === "folder",
        size: typeof meta.size === "number" ? meta.size : 0,
        modifiedAt: typeof meta.server_modified === "string" ? meta.server_modified : ""
      })).sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name));
      return res.json({ items });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : "Unable to browse Dropbox files."
      });
    }
  });
  app.post("/api/cloud/dropbox/download", async (req, res) => {
    const session = readCloudSession(req, "dropbox");
    if (!session) {
      return res.status(401).json({ error: "Dropbox session expired or not connected." });
    }
    const filePath = String(req.body?.pathOrId || "").trim();
    if (!filePath || !filePath.startsWith("/") && !filePath.startsWith("id:")) {
      return res.status(400).json({ error: "Invalid Dropbox file reference." });
    }
    try {
      const metaResp = await fetch("https://api.dropboxapi.com/2/files/get_metadata", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ path: filePath })
      });
      if (metaResp.status === 401) {
        return res.status(401).json({ error: "Dropbox session expired. Please reconnect." });
      }
      const meta = await metaResp.json();
      if (!metaResp.ok || meta[".tag"] !== "file") {
        throw new Error(meta.error_summary || "Selected Dropbox item is not a downloadable file.");
      }
      if (typeof meta.size === "number" && meta.size > 200 * 1024 * 1024) {
        return res.status(413).json({ error: "Selected file exceeds maximum server transfer limit (200 MB)." });
      }
      const dlResp = await fetch("https://content.dropboxapi.com/2/files/download", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          "Dropbox-API-Arg": JSON.stringify({ path: filePath })
        }
      });
      if (!dlResp.ok) {
        throw new Error("Dropbox file download failed.");
      }
      const bytes = Buffer.from(await dlResp.arrayBuffer());
      const safeName = path2.basename(meta.name || "document.pdf").replace(/[^\w.\- ()]/g, "_");
      res.setHeader("Content-Type", safeName.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
      res.setHeader("X-Cloud-File-Name", encodeURIComponent(safeName));
      return res.send(bytes);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : "Unable to download selected Dropbox file."
      });
    }
  });
  app.get("/api/cloud/onedrive/files", async (req, res) => {
    const session = readCloudSession(req, "onedrive");
    if (!session) {
      return res.status(401).json({ error: "OneDrive session expired or not connected. Please reconnect." });
    }
    const folderId = String(req.query.folderId || "").trim();
    const searchQuery = String(req.query.q || "").trim();
    if (folderId && !/^[a-zA-Z0-9_!.-]{2,160}$/.test(folderId)) {
      return res.status(400).json({ error: "Invalid OneDrive folder ID." });
    }
    try {
      const endpoint = searchQuery ? `https://graph.microsoft.com/v1.0/me/drive/root/search(q='${encodeURIComponent(searchQuery.replace(/'/g, ""))}')?$top=60&$select=id,name,size,file,folder,lastModifiedDateTime` : folderId ? `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(folderId)}/children?$top=100&$select=id,name,size,file,folder,lastModifiedDateTime` : "https://graph.microsoft.com/v1.0/me/drive/root/children?$top=100&$select=id,name,size,file,folder,lastModifiedDateTime";
      const graphResp = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${session.accessToken}` }
      });
      if (graphResp.status === 401) {
        return res.status(401).json({ error: "OneDrive session expired. Please sign in again." });
      }
      const data = await graphResp.json();
      if (!graphResp.ok) {
        throw new Error(data.error?.message || "Unable to list OneDrive files.");
      }
      const items = (data.value || []).map((entry) => ({
        id: entry.id,
        name: entry.name,
        pathOrId: entry.id,
        isFolder: Boolean(entry.folder),
        size: typeof entry.size === "number" ? entry.size : 0,
        mimeType: entry.file?.mimeType || "",
        modifiedAt: entry.lastModifiedDateTime || ""
      })).sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name));
      return res.json({ items });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : "Unable to browse OneDrive files."
      });
    }
  });
  app.post("/api/cloud/onedrive/download", async (req, res) => {
    const session = readCloudSession(req, "onedrive");
    if (!session) {
      return res.status(401).json({ error: "OneDrive session expired or not connected." });
    }
    const itemId = String(req.body?.pathOrId || "").trim();
    if (!/^[a-zA-Z0-9_!.-]{2,160}$/.test(itemId)) {
      return res.status(400).json({ error: "Invalid OneDrive file ID." });
    }
    try {
      const metaResp = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(itemId)}?$select=id,name,size,file,folder`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } }
      );
      if (metaResp.status === 401) {
        return res.status(401).json({ error: "OneDrive session expired. Please reconnect." });
      }
      const meta = await metaResp.json();
      if (!metaResp.ok || meta.folder) {
        throw new Error(meta.error?.message || "Selected OneDrive item is not a downloadable file.");
      }
      if (typeof meta.size === "number" && meta.size > 200 * 1024 * 1024) {
        return res.status(413).json({ error: "Selected file exceeds maximum server transfer limit (200 MB)." });
      }
      const dlResp = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(itemId)}/content`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } }
      );
      if (!dlResp.ok) {
        throw new Error("OneDrive file download failed.");
      }
      const bytes = Buffer.from(await dlResp.arrayBuffer());
      const safeName = path2.basename(meta.name || "document.pdf").replace(/[^\w.\- ()]/g, "_");
      res.setHeader("Content-Type", meta.file?.mimeType || "application/pdf");
      res.setHeader("X-Cloud-File-Name", encodeURIComponent(safeName));
      return res.send(bytes);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : "Unable to download selected OneDrive file."
      });
    }
  });
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").setHeader("Cache-Control", "public, max-age=3600").send(
      [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/",
        "Disallow: /auth/",
        "Disallow: /admin",
        "Disallow: /dashboard",
        "Disallow: /login",
        "Disallow: /register",
        "",
        `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
        ""
      ].join("\n")
    );
  });
  app.get("/sitemap.xml", async (_req, res) => {
    const escapeXml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const toIsoDate2 = (value) => {
      if (!value) return null;
      try {
        if (typeof value === "object" && value !== null && "seconds" in value) {
          const seconds = Number(value.seconds);
          return Number.isFinite(seconds) ? new Date(seconds * 1e3).toISOString() : null;
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date.toISOString();
      } catch {
        return null;
      }
    };
    const entries = staticSitemapEntries().map((page) => {
      const loc = canonicalUrl(page.path);
      return [
        "<url>",
        `<loc>${escapeXml(loc)}</loc>`,
        `<changefreq>${page.changefreq}</changefreq>`,
        `<priority>${page.priority.toFixed(1)}</priority>`,
        "</url>"
      ].join("");
    });
    try {
      const posts = await getPublishedPosts();
      for (const post of posts) {
        const loc = blogCanonical(post.slug);
        const lastmod = toIsoDate2(post.updatedAt) || toIsoDate2(post.publishedAt);
        entries.push(
          [
            "<url>",
            `<loc>${escapeXml(loc)}</loc>`,
            lastmod ? `<lastmod>${lastmod}</lastmod>` : "",
            "<changefreq>monthly</changefreq>",
            "<priority>0.6</priority>",
            "</url>"
          ].join("")
        );
      }
    } catch {
    }
    res.type("application/xml").setHeader("Cache-Control", "public, max-age=900").send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join("")}</urlset>`
    );
  });
  const CANONICAL_HOST = (() => {
    const raw = process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL" ? process.env.APP_URL : SITE_ORIGIN;
    try {
      return new URL(raw).host;
    } catch {
      return "docipdf.com";
    }
  })();
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const host = String(req.headers.host || "").toLowerCase();
    if (host.startsWith("www.")) {
      return res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
    }
    return next();
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api/") || req.path.startsWith("/auth/") || req.path === "/api") return next();
    if (hasOnlyTrackingParams(req.originalUrl.split("?")[1] ? `?${req.originalUrl.split("?")[1]}` : "")) {
      return res.redirect(301, req.path);
    }
    const search = req.url.includes("?") ? `?${req.url.split("?")[1]}` : "";
    const destination = legacyPathRedirect(req.path, search);
    if (destination && (destination !== req.path || search)) {
      const highlight = new URLSearchParams(search).get("highlight");
      const target = highlight === "business" ? `${destination}?highlight=business` : destination;
      return res.redirect(301, target);
    }
    return next();
  });
  const serveAppShell = async (req, res, statusCode) => {
    const distIndex = path2.resolve(__dirname2, "dist", "index.html");
    let template = "";
    try {
      template = fs2.readFileSync(distIndex, "utf-8");
    } catch {
      return res.status(500).type("text/plain").send("Application shell unavailable.");
    }
    const pathname = req.path;
    const seo = getSeoPage(pathname);
    const isBlogArticle = pathname.startsWith("/blog/");
    const blogSlug = isBlogArticle ? decodeURIComponent(pathname.slice("/blog/".length)).replace(/\/+$/, "") : "";
    let blogPost = null;
    if (isBlogArticle && blogSlug) {
      blogPost = await getPublishedPostBySlug(blogSlug);
    }
    const knownPrivate = ["/admin", "/dashboard", "/login", "/register"].includes(pathname);
    const notFound = statusCode === 404 || !seo && !isBlogArticle && !knownPrivate || isBlogArticle && !blogPost;
    const canonical = blogPost ? blogCanonical(blogPost.slug) : seo ? canonicalUrl(seo.path) : `${SITE_ORIGIN}${pathname}`;
    const headTags = renderHeadTags({
      seo,
      blogPost,
      canonical,
      noindex: notFound || knownPrivate
    });
    const bodyContent = blogPost ? renderPrerenderBody(null, blogPost) : renderPrerenderBody(seo);
    const html = template.replace(
      /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
      `<!-- SEO_HEAD_START -->
    ${headTags}
    <!-- SEO_HEAD_END -->`
    ).replace(/<!-- SEO_BODY_START -->[\s\S]*?<!-- SEO_BODY_END -->/, bodyContent);
    res.status(notFound ? 404 : 200);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, must-revalidate");
    res.setHeader("X-Robots-Tag", notFound || knownPrivate ? "noindex, nofollow" : "index, follow");
    const acceptsBr = String(req.headers["accept-encoding"] || "").includes("br");
    const acceptsGzip = String(req.headers["accept-encoding"] || "").includes("gzip");
    if (html.length >= 1024 && (acceptsBr || acceptsGzip)) {
      const encoded = acceptsBr ? zlib.brotliCompressSync(Buffer.from(html, "utf-8")) : zlib.gzipSync(Buffer.from(html, "utf-8"));
      res.setHeader("Content-Encoding", acceptsBr ? "br" : "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Content-Length", String(encoded.length));
      return res.end(encoded);
    }
    return res.send(html);
  };
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path2.resolve(__dirname2, "dist");
    const compressedAssets = /* @__PURE__ */ new Map();
    const COMPRESSIBLE = /\.(js|mjs|css|html|json|svg|txt|xml|map)$/i;
    const COMPRESS_MIN_BYTES = 1024;
    const compressiblePath = (filePath) => {
      const resolved = path2.resolve(filePath);
      if (!resolved.startsWith(distPath + path2.sep)) return null;
      if (!COMPRESSIBLE.test(resolved)) return null;
      return resolved;
    };
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      let decoded;
      try {
        decoded = decodeURIComponent(req.path);
      } catch {
        return next();
      }
      const target = compressiblePath(path2.join(distPath, decoded));
      if (!target) return next();
      const accept = String(req.headers["accept-encoding"] || "");
      if (!/gzip|br/.test(accept)) return next();
      let stat;
      try {
        stat = fs2.statSync(target);
      } catch {
        return next();
      }
      if (!stat.isFile() || stat.size < COMPRESS_MIN_BYTES) return next();
      let entry = compressedAssets.get(target);
      if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
        entry = { mtimeMs: stat.mtimeMs, size: stat.size };
        compressedAssets.set(target, entry);
      }
      let body;
      let encoding = "";
      if (accept.includes("br")) {
        body = entry.br ?? (entry.br = zlib.brotliCompressSync(fs2.readFileSync(target), {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
        }));
        encoding = "br";
      } else if (accept.includes("gzip")) {
        body = entry.gzip ?? (entry.gzip = zlib.gzipSync(fs2.readFileSync(target)));
        encoding = "gzip";
      }
      if (!body) return next();
      const ext = path2.extname(target).toLowerCase();
      const type = ext === ".js" || ext === ".mjs" ? "text/javascript; charset=utf-8" : ext === ".css" ? "text/css; charset=utf-8" : ext === ".html" ? "text/html; charset=utf-8" : ext === ".json" || ext === ".map" ? "application/json; charset=utf-8" : ext === ".svg" ? "image/svg+xml" : ext === ".xml" ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8";
      res.setHeader("Content-Type", type);
      if (/[\\/]assets[\\/]/.test(target)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else {
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      }
      res.setHeader("Content-Encoding", encoding);
      res.setHeader("Vary", "Accept-Encoding");
      const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${encoding}"`;
      res.setHeader("ETag", etag);
      if (req.headers["if-none-match"] === etag) {
        res.statusCode = 304;
        return res.end();
      }
      res.setHeader("Content-Length", String(body.length));
      if (req.method === "HEAD") return res.end();
      return res.end(body);
    });
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/[\\/]assets[\\/]/.test(filePath)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (/\.(png|jpe?g|svg|webp|ico|woff2?)$/i.test(filePath)) {
            res.setHeader("Cache-Control", "public, max-age=604800");
          }
        }
      })
    );
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/auth/")) return next();
      void serveAppShell(req, res, 200);
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DociPDF server running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start DociPDF server:", err);
  process.exit(1);
});
