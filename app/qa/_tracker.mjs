import { createRequire } from "module";
const require = createRequire("file:///D:/QA/hay-pdf (3)/package.json");
const XLSX = require("xlsx");
const wb = XLSX.readFile("HAY-PDF_QA_Defect_Tracker.xlsx");
for (const name of wb.SheetNames) {
  console.log("=== SHEET: " + name + " ===");
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "" });
  rows.forEach((r, i) => console.log(i + " | " + Object.entries(r).map(([k, v]) => k + ": " + String(v).replace(/\s+/g, " ")).join(" || ")));
}
