const COMPANY = "Your Company";
const DESK = "Visitor Management Desk";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatDisplayName(value) {
  return String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatVisitDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function formatEntryCode(code) {
  return String(code || "")
    .replace(/\s+/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function letter({ heading, greeting, paragraphs, rows }) {
  const text = [
    greeting,
    "",
    ...paragraphs,
    "",
    ...(rows || []).map(([label, value]) => `${label}: ${value}`),
    rows?.length ? "" : null,
    "Regards,",
    DESK,
    COMPANY,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const rowHtml = (rows || [])
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e6edf4;color:#5c6b7a;width:148px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:10px 14px;border-bottom:1px solid #e6edf4;color:#1c2833;font-weight:600;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#1c2833;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #d5dee8;">
          <tr>
            <td style="background:#1f4e79;padding:18px 24px;color:#ffffff;">
              <div style="font-size:12px;">${escapeHtml(COMPANY)}</div>
              <div style="font-size:20px;font-weight:700;margin-top:4px;">${escapeHtml(heading)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:15px;line-height:1.55;">
              <p style="margin:0 0 14px;">${escapeHtml(greeting)}</p>
              ${paragraphs.map((paragraph) => `<p style="margin:0 0 14px;">${escapeHtml(paragraph)}</p>`).join("")}
              ${
                rowHtml
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6edf4;border-bottom:0;margin:4px 0 18px;">${rowHtml}</table>`
                  : ""
              }
              <p style="margin:0;">Regards,<br>${escapeHtml(DESK)}<br>${escapeHtml(COMPANY)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { text, html };
}

export function hostVisitRequest({ hostName, visitorName, date, time, organization, purpose }) {
  const body = letter({
    heading: "Visitor request for your approval",
    greeting: `Dear ${formatDisplayName(hostName)},`,
    paragraphs: [
      `${formatDisplayName(visitorName)} has registered at reception and named you as the host.`,
      "Please sign in to the visitor desk and accept or decline this request. A gate pass is issued only after you accept.",
    ],
    rows: [
      ["Visitor", formatDisplayName(visitorName)],
      ["Organisation", organization || "Not provided"],
      ["Date", date],
      ["Time", time],
      ["Purpose", purpose],
    ],
  });
  return {
    subject: `Visitor request for approval — ${formatDisplayName(visitorName)}`,
    ...body,
  };
}

export function visitorRequestReceived({ visitorName, date, time, purpose }) {
  const body = letter({
    heading: "Your visit request has been received",
    greeting: `Dear ${formatDisplayName(visitorName)},`,
    paragraphs: [
      "Thank you for registering at reception. Your request has been sent to your host.",
      "Please retain this email. If your host accepts the visit, an administrator will issue a gate pass and send it to this address. Kindly do not proceed to the gate until you receive that pass.",
    ],
    rows: [
      ["Date", date],
      ["Time", time],
      ["Purpose", purpose],
    ],
  });
  return {
    subject: `Visit request received — ${date}`,
    ...body,
  };
}

export function hostDecision({ visitorName, ticketNo, accepted, hostName, date, time }) {
  const host = formatDisplayName(hostName) || "Your host";
  const body = letter({
    heading: accepted ? "Your visit has been accepted" : "Your visit request was not accepted",
    greeting: `Dear ${formatDisplayName(visitorName)},`,
    paragraphs: accepted
      ? [
          `${host} has accepted your visit request, ticket ${ticketNo}.`,
          "An administrator will now issue your gate pass. You will receive it by email, as a PDF, before you are permitted to enter.",
        ]
      : [
          `${host} is unable to accept your visit request, ticket ${ticketNo}.`,
          "A gate pass will not be issued. Please contact your host directly if you need to arrange another time.",
        ],
    rows: [
      ["Ticket", String(ticketNo)],
      ["Date", date],
      ["Time", time],
    ],
  });
  return {
    subject: accepted
      ? `Visit accepted — ticket ${ticketNo}`
      : `Visit not accepted — ticket ${ticketNo}`,
    ...body,
  };
}

export function adminRejection({ visitorName, ticketNo }) {
  const body = letter({
    heading: "Your visit was not approved",
    greeting: `Dear ${formatDisplayName(visitorName)},`,
    paragraphs: [
      `An administrator has not approved visit ticket ${ticketNo}.`,
      "A gate pass will not be issued for this request. Please contact your host if you wish to submit a new visit.",
    ],
    rows: [["Ticket", String(ticketNo)]],
  });
  return {
    subject: `Visit not approved — ticket ${ticketNo}`,
    ...body,
  };
}

export function gatePassReady({
  visitorName,
  passNumber,
  entryCode,
  hostName,
  visitWhen,
  validUntil,
}) {
  const body = letter({
    heading: "Your gate pass is ready",
    greeting: `Dear ${formatDisplayName(visitorName)},`,
    paragraphs: [
      "Your gate pass is attached to this email as a PDF. Please download it and carry it with you, either printed or on your phone.",
      "At the gate, security will scan the QR code. If the code cannot be scanned, they will enter the entry code printed below and on the pass. Please arrive only within the validity period.",
    ],
    rows: [
      ["Pass number", String(passNumber)],
      ["Entry code", entryCode],
      ["Host", formatDisplayName(hostName)],
      ["Visit", visitWhen],
      ["Valid until", validUntil],
    ],
  });
  return {
    subject: `Gate pass ${passNumber} — ${formatDisplayName(visitorName)}`,
    ...body,
  };
}
