import puppeteer from "puppeteer";
import QRCode from "qrcode";
import { formatDisplayName, formatEntryCode } from "./notices.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function imageDataUrl(url) {
  if (!url) return "";
  if (String(url).startsWith("data:")) return url;
  try {
    const response = await fetch(url);
    if (!response.ok) return "";
    const type = response.headers.get("content-type") || "image/jpeg";
    const buffer = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${buffer.toString("base64")}`;
  } catch {
    return "";
  }
}

function renderPassHtml({
  photo,
  name,
  organization,
  host,
  visitWhen,
  validUntil,
  passNumber,
  entryCode,
  qrDataUrl,
}) {
  const photoBlock = photo
    ? `<img src="${photo}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:6px;border:1px solid #d5dee8;" />`
    : `<div style="width:92px;height:92px;border:1px solid #d5dee8;background:#e6edf4;"></div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      color: #1c2833;
      background: #ffffff;
    }
    .sheet { padding: 8px 4px; }
    .banner {
      background: #1f4e79;
      color: #ffffff;
      padding: 18px 22px;
    }
    .company { font-size: 12px; letter-spacing: 0.04em; }
    .title { margin-top: 4px; font-size: 26px; font-weight: 700; }
    .card { border: 1px solid #d5dee8; border-top: 0; padding: 22px; }
    .who { display: flex; gap: 18px; align-items: center; }
    .name { margin: 0; font-size: 28px; line-height: 1.15; }
    .org { margin: 6px 0 0; color: #3d4c5c; font-size: 15px; }
    table.details { width: 100%; border-collapse: collapse; margin-top: 18px; }
    table.details td { padding: 8px 0; border-bottom: 1px solid #e6edf4; font-size: 15px; }
    table.details td:first-child { width: 140px; color: #5c6b7a; }
    .pass-label { margin: 22px 0 4px; font-size: 12px; color: #5c6b7a; }
    .pass-number { margin: 0; font-size: 36px; letter-spacing: 0.04em; font-weight: 700; }
    .qr-wrap { margin-top: 18px; text-align: center; }
    .qr-wrap img { width: 240px; height: 240px; }
    .code-label { margin: 8px 0 4px; font-size: 12px; color: #5c6b7a; }
    .code {
      margin: 0;
      font-family: "Courier New", Courier, monospace;
      font-size: 20px;
      letter-spacing: 0.08em;
      font-weight: 700;
    }
    .note {
      margin-top: 22px;
      padding-top: 14px;
      border-top: 1px solid #e6edf4;
      font-size: 13px;
      line-height: 1.45;
      color: #3d4c5c;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="banner">
      <div class="company">Your Company</div>
      <div class="title">Visitor gate pass</div>
    </div>
    <div class="card">
      <div class="who">
        ${photoBlock}
        <div>
          <p class="name">${escapeHtml(name)}</p>
          <p class="org">${escapeHtml(organization || "Visitor")}</p>
        </div>
      </div>
      <table class="details">
        <tr><td>Host</td><td>${escapeHtml(host)}</td></tr>
        <tr><td>Visit</td><td>${escapeHtml(visitWhen)}</td></tr>
        <tr><td>Valid until</td><td>${escapeHtml(validUntil)}</td></tr>
      </table>
      <p class="pass-label">PASS NUMBER</p>
      <p class="pass-number">${escapeHtml(passNumber)}</p>
      <div class="qr-wrap">
        <img src="${qrDataUrl}" alt="QR code" />
        <p class="code-label">ENTRY CODE</p>
        <p class="code">${escapeHtml(entryCode)}</p>
      </div>
      <p class="note">
        Present this pass at the gate. Security will scan the QR code.
        If the code cannot be scanned, give them the entry code printed above.
        This pass is valid only until the date shown.
      </p>
    </div>
  </div>
</body>
</html>`;
}

export async function buildGatePassPdf(details) {
  const entryCode = formatEntryCode(details.qrCode);
  const qrDataUrl = await QRCode.toDataURL(details.qrCode, {
    width: 640,
    margin: 1,
    errorCorrectionLevel: "H",
  });
  const photo = await imageDataUrl(details.photoUrl);
  const html = renderPassHtml({
    photo,
    name: formatDisplayName(details.name),
    organization: details.organization || "",
    host: formatDisplayName(details.host),
    visitWhen: details.visitWhen,
    validUntil: details.validUntil,
    passNumber: String(details.passNumber),
    entryCode,
    qrDataUrl,
  });

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "14mm", right: "14mm", bottom: "14mm", left: "14mm" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
