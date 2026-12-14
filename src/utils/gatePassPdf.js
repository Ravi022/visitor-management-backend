import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { formatDisplayName, formatEntryCode } from "./notices.js";

const A4 = [595.28, 841.89];
const MARGIN = 40;

const NAVY = rgb(31 / 255, 78 / 255, 121 / 255);
const INK = rgb(28 / 255, 40 / 255, 51 / 255);
const MUTED = rgb(92 / 255, 107 / 255, 122 / 255);
const BODY = rgb(61 / 255, 76 / 255, 92 / 255);
const HAIRLINE = rgb(230 / 255, 237 / 255, 244 / 255);
const BORDER = rgb(213 / 255, 222 / 255, 232 / 255);
const PHOTO_BG = rgb(230 / 255, 237 / 255, 244 / 255);
const WHITE = rgb(1, 1, 1);

const NOTE =
  "Present this pass at the gate. Security will scan the QR code. If the code cannot be scanned, give them the entry code printed above. This pass is valid only until the date shown.";

function winAnsi(font, value) {
  const input = String(value ?? "");
  let out = "";
  for (const char of input) {
    if (char === "\n" || char === "\r" || char === "\t") {
      out += " ";
      continue;
    }
    try {
      font.encodeText(char);
      out += char;
    } catch {
      out += char === "\u2014" || char === "\u2013" ? "-" : "?";
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

function wrapText(font, value, size, maxWidth) {
  const words = winAnsi(font, value).split(" ").filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  return lines;
}

function drawCentered(page, text, { y, size, font, color, pageWidth }) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, {
    x: (pageWidth - width) / 2,
    y,
    size,
    font,
    color,
  });
}

async function loadPhoto(url) {
  if (!url) return null;
  try {
    if (String(url).startsWith("data:")) {
      const match = String(url).match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
      if (!match) return null;
      const type = match[1] || "";
      const bytes = match[2]
        ? Buffer.from(match[3], "base64")
        : Buffer.from(decodeURIComponent(match[3]));
      return { bytes: new Uint8Array(bytes), type };
    }
    const response = await fetch(url);
    if (!response.ok) return null;
    const type = response.headers.get("content-type") || "";
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { bytes, type };
  } catch {
    return null;
  }
}

async function embedPhoto(doc, photo) {
  if (!photo?.bytes?.length) return null;
  const type = photo.type.toLowerCase();
  const isPng = type.includes("png") || photo.bytes[0] === 0x89;
  const isJpeg =
    type.includes("jpeg") || type.includes("jpg") || photo.bytes[0] === 0xff;
  try {
    if (isPng) return await doc.embedPng(photo.bytes);
    if (isJpeg) return await doc.embedJpg(photo.bytes);
    return null;
  } catch {
    return null;
  }
}

function drawPhoto(page, image, x, y, size) {
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color: PHOTO_BG,
    borderColor: BORDER,
    borderWidth: 1,
  });
  if (!image) return;
  const scale = Math.min(size / image.width, size / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: x + (size - width) / 2,
    y: y + (size - height) / 2,
    width,
    height,
  });
}

export async function buildGatePassPdf(details) {
  const doc = await PDFDocument.create();
  const page = doc.addPage(A4);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const courier = await doc.embedFont(StandardFonts.CourierBold);

  const pageWidth = A4[0];
  const left = MARGIN;
  const contentWidth = pageWidth - MARGIN * 2;
  const pad = 18;
  const innerLeft = left + pad;
  const innerWidth = contentWidth - pad * 2;

  const name = formatDisplayName(details.name);
  const organization = details.organization || "";
  const host = formatDisplayName(details.host);
  const entryCode = formatEntryCode(details.qrCode);
  const qrPng = await QRCode.toBuffer(String(details.qrCode ?? ""), {
    type: "png",
    width: 640,
    margin: 1,
    errorCorrectionLevel: "H",
  });
  const qrImage = await doc.embedPng(qrPng);
  const photoImage = await embedPhoto(doc, await loadPhoto(details.photoUrl));

  let top = A4[1] - MARGIN;
  const bannerHeight = 68;
  page.drawRectangle({
    x: left,
    y: top - bannerHeight,
    width: contentWidth,
    height: bannerHeight,
    color: NAVY,
  });
  page.drawText("Your Company", {
    x: innerLeft,
    y: top - 26,
    size: 10,
    font,
    color: WHITE,
  });
  page.drawText("Visitor gate pass", {
    x: innerLeft,
    y: top - 50,
    size: 22,
    font: bold,
    color: WHITE,
  });

  const cardTop = top - bannerHeight;
  let cursor = cardTop - pad;
  const photoSize = 72;
  drawPhoto(page, photoImage, innerLeft, cursor - photoSize, photoSize);

  const textX = innerLeft + photoSize + 14;
  const textWidth = left + contentWidth - pad - textX;
  const nameLines = wrapText(bold, name, 20, textWidth).slice(0, 2);
  let nameY = cursor - 22;
  for (const line of nameLines) {
    page.drawText(line, { x: textX, y: nameY, size: 20, font: bold, color: INK });
    nameY -= 24;
  }
  const orgLine = wrapText(font, organization || "Visitor", 11, textWidth)[0];
  page.drawText(orgLine, {
    x: textX,
    y: cursor - photoSize + 8,
    size: 11,
    font,
    color: BODY,
  });

  cursor = cursor - photoSize - 16;
  const rows = [
    ["Host", host],
    ["Visit", details.visitWhen],
    ["Valid until", details.validUntil],
  ];
  for (const [label, value] of rows) {
    const valueLines = wrapText(font, value, 11, innerWidth - 120);
    const baseline = cursor - 16;
    page.drawText(label, {
      x: innerLeft,
      y: baseline,
      size: 11,
      font,
      color: MUTED,
    });
    let valueY = baseline;
    for (const line of valueLines) {
      page.drawText(line, {
        x: innerLeft + 120,
        y: valueY,
        size: 11,
        font,
        color: INK,
      });
      valueY -= 14;
    }
    const used = Math.max(24, 10 + valueLines.length * 14);
    cursor -= used;
    page.drawLine({
      start: { x: innerLeft, y: cursor },
      end: { x: innerLeft + innerWidth, y: cursor },
      thickness: 0.6,
      color: HAIRLINE,
    });
  }

  cursor -= 18;
  page.drawText("PASS NUMBER", {
    x: innerLeft,
    y: cursor - 10,
    size: 9,
    font,
    color: MUTED,
  });
  cursor -= 32;
  const passNumber = winAnsi(bold, details.passNumber);
  page.drawText(passNumber, {
    x: innerLeft,
    y: cursor - 20,
    size: 26,
    font: bold,
    color: INK,
  });
  cursor -= 34;

  const qrSize = 180;
  cursor -= qrSize;
  page.drawImage(qrImage, {
    x: left + (contentWidth - qrSize) / 2,
    y: cursor,
    width: qrSize,
    height: qrSize,
  });

  cursor -= 18;
  drawCentered(page, "ENTRY CODE", {
    y: cursor - 10,
    size: 9,
    font,
    color: MUTED,
    pageWidth,
  });
  cursor -= 26;
  drawCentered(page, winAnsi(courier, entryCode), {
    y: cursor - 12,
    size: 14,
    font: courier,
    color: INK,
    pageWidth,
  });
  cursor -= 28;

  page.drawLine({
    start: { x: innerLeft, y: cursor },
    end: { x: innerLeft + innerWidth, y: cursor },
    thickness: 0.6,
    color: HAIRLINE,
  });
  cursor -= 14;
  const noteLines = wrapText(font, NOTE, 10, innerWidth);
  for (const line of noteLines) {
    page.drawText(line, {
      x: innerLeft,
      y: cursor - 12,
      size: 10,
      font,
      color: BODY,
    });
    cursor -= 14;
  }

  const cardBottom = cursor - pad;
  page.drawRectangle({
    x: left,
    y: cardBottom,
    width: contentWidth,
    height: cardTop - cardBottom,
    borderColor: BORDER,
    borderWidth: 1,
  });

  return Buffer.from(await doc.save());
}
