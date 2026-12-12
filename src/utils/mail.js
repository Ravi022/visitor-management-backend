import "dotenv/config";
import nodemailer from "nodemailer";

const PROVIDERS = {
  outlook: {
    host: "smtp.office365.com",
    port: 587,
    secure: false,
    user: process.env.OUTLOOK_USER,
    pass: process.env.OUTLOOK_PASSWORD,
    tls: { ciphers: "SSLv3" },
  },
  gmail: {
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
};

export function activeMailConfig() {
  const name = String(process.env.MAIL_PROVIDER || "outlook")
    .trim()
    .toLowerCase();
  const config = PROVIDERS[name];
  if (!config) {
    throw new Error("MAIL_PROVIDER must be gmail or outlook");
  }
  if (!config.user || !config.pass) {
    throw new Error(`Set the ${name} mailbox and password before sending mail`);
  }
  return { name, ...config };
}

let cached;

function getTransporter() {
  const config = activeMailConfig();
  const key = `${config.name}:${config.user}`;
  if (cached?.key === key) return cached;

  cached = {
    key,
    from: config.user,
    transporter: nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      tls: config.tls,
    }),
  };
  return cached;
}

export const transporter = {
  sendMail(options) {
    return getTransporter().transporter.sendMail(options);
  },
  verify() {
    return getTransporter().transporter.verify();
  },
};

export async function sendNotice({ to, subject, text, html, attachments }) {
  const { from } = getTransporter();
  return transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
    attachments,
  });
}
