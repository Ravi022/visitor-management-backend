// controllers/visitorController.js
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { Visitor, Counter } from "../models/visitors.js";
import { asynchandler } from "../utils/asynchandler.js";
import { sendNotice } from "../utils/mail.js";
import {
  formatVisitDate,
  hostVisitRequest,
  visitorRequestReceived,
} from "../utils/notices.js";
import mongoose from "mongoose";
import { User } from "../models/user.js";

const PHOTO_DIR = path.resolve("public/visitor-photos");

function photoExtension(mimeType) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  return "jpg";
}

async function saveVisitorPhoto(dataUrl) {
  const match = String(dataUrl).match(/^data:(.+);base64,(.+)$/);
  const mimeType = match ? match[1] : "image/jpeg";
  const b64 = match ? match[2] : dataUrl;
  const buffer = Buffer.from(b64, "base64");
  if (!buffer.length) {
    throw new Error("The photograph could not be read");
  }

  await fs.mkdir(PHOTO_DIR, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${photoExtension(mimeType)}`;
  const photoPath = path.join(PHOTO_DIR, filename);
  await fs.writeFile(photoPath, buffer);
  return { photoPath, filename };
}

const registerVisitor = async (req, res) => {
  const {
    name,
    mobileNumber,
    whatsappNumber,
    email,
    whomeToMeet,
    visitingDate,
    visitingTiming,
    fromDate,
    toDate,
    organization,
    purposeOfMeeting,
    photoOfVisitor, // <-- base64 data URL or raw base64
  } = req.body;

  // 1) Validate presence
  if (
    ![
      name,
      mobileNumber,
      email,
      whomeToMeet,
      visitingDate,
      visitingTiming,
      fromDate,
      toDate,
      purposeOfMeeting,
    ].every((f) => f != null && String(f).trim() !== "")
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide all required fields",
    });
  }

  if (!/^\S+@\S+\.\S+$/.test(String(email).trim())) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address",
    });
  }

  const whatsapp = String(whatsappNumber || "").trim();
  if (whatsapp && !/^[0-9]{10}$/.test(whatsapp)) {
    return res.status(400).json({
      success: false,
      message: "WhatsApp number must be exactly 10 digits",
    });
  }

  let photoUrl = null;
  let photoPath = null;
  const session = await mongoose.startSession();
  let started = false;
  let committed = false;

  try {
    if (photoOfVisitor) {
      const saved = await saveVisitorPhoto(photoOfVisitor);
      photoPath = saved.photoPath;
      photoUrl = `${req.protocol}://${req.get("host")}/visitor-photos/${saved.filename}`;
    }

    session.startTransaction();
    started = true;

    // 3a) Increment counter
    const counter = await Counter.findOneAndUpdate(
      { id: "visitorTicket" },
      { $inc: { seq: 1 } },
      { new: true, upsert: true, session }
    );

    // 3b) Create visitor
    const [visitor] = await Visitor.create(
      [
        {
          ticketNo: counter.seq,
          name: name.trim(),
          mobileNumber: mobileNumber.trim(),
          whatsappNumber: whatsapp || undefined,
          email: email.trim().toLowerCase(),
          whomeToMeet: whomeToMeet.trim(),
          visitingDate: new Date(visitingDate),
          visitingTiming: visitingTiming.trim(),
          photoOfVisitor: photoUrl,
          fromDate: new Date(fromDate),
          toDate: new Date(toDate),
          organization: organization?.trim(),
          purposeOfMeeting: purposeOfMeeting.trim(),
        },
      ],
      { session }
    );

    if (!visitor || visitor.ticketNo == null) {
      throw new Error("Visitor creation failed");
    }

    // 4) Commit
    await session.commitTransaction();
    committed = true;

    return res.status(201).json({
      success: true,
      ticketNo: visitor.ticketNo,
      visitor,
    });
  } catch (err) {
    // abort & cleanup if not committed
    if (started && !committed) {
      await session.abortTransaction();
    }
    if (!committed && photoPath) {
      await fs.unlink(photoPath).catch(() => {});
    }

    console.error("registerVisitor error:", err);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: err.message || "Internal server error",
    });
  } finally {
    session.endSession();
  }
};

const notifyEmployee = async (req, res) => {
  const { visitorId, _idOfEmployee } = req.params;

  try {
    // 1) Validate IDs
    if (
      !mongoose.isValidObjectId(visitorId) ||
      !mongoose.isValidObjectId(_idOfEmployee)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid visitor or employee ID",
      });
    }

    // 2) Fetch the visitor
    const visitor = await Visitor.findById(visitorId);
    if (!visitor) {
      return res.status(404).json({
        success: false,
        message: "Visitor not found",
      });
    }

    // 3) Fetch the employee by _id
    const emp = await User.findById(_idOfEmployee).select("fullName email");
    if (!emp) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    // 4) Build and send the email
    const visitDateStr = formatVisitDate(visitor.visitingDate);
    const hostNotice = hostVisitRequest({
      hostName: emp.fullName,
      visitorName: visitor.name,
      date: visitDateStr,
      time: visitor.visitingTiming,
      organization: visitor.organization,
      purpose: visitor.purposeOfMeeting,
    });
    await sendNotice({
      to: emp.email,
      subject: hostNotice.subject,
      text: hostNotice.text,
      html: hostNotice.html,
    });

    return res.status(200).json({
      success: true,
      message: "Employee notified",
    });
  } catch (err) {
    console.error("Error in notifyEmployee:", err);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

const notifyVisitorByEmail = asynchandler(async (req, res) => {
  const { visitorId } = req.params;

  const visitor = await Visitor.findById(
    visitorId,
    "name email visitingDate visitingTiming purposeOfMeeting"
  );
  if (!visitor) {
    res.status(404);
    throw new Error("Visitor not found");
  }
  if (!visitor.email) {
    res.status(400);
    throw new Error("This visitor has no email address");
  }

  const formattedDate = formatVisitDate(visitor.visitingDate);

  try {
    const notice = visitorRequestReceived({
      visitorName: visitor.name,
      date: formattedDate,
      time: visitor.visitingTiming,
      purpose: visitor.purposeOfMeeting,
    });
    await sendNotice({
      to: visitor.email,
      subject: notice.subject,
      text: notice.text,
      html: notice.html,
    });

    return res.status(200).json({
      success: true,
      message: "Visitor notified by email",
    });
  } catch (err) {
    console.error("Error emailing visitor:", err);
    return res.status(500).json({
      success: false,
      error: err.message || "Internal Server Error",
    });
  }
});

export { registerVisitor, notifyEmployee, notifyVisitorByEmail };
