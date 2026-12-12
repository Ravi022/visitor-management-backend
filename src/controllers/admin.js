// controllers/adminApprovalController.js
import crypto from "crypto";
import { asynchandler } from "../utils/asynchandler.js";
import { Visitor } from "../models/visitors.js";
import { GatePass } from "../models/gatePass.js";
import { User } from "../models/user.js";
import { sendNotice } from "../utils/mail.js";
import { adminRejection, formatEntryCode, formatVisitDate, gatePassReady } from "../utils/notices.js";
import { buildGatePassPdf } from "../utils/gatePassPdf.js";

const adminApprovalPendingList = asynchandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const pending = await Visitor.find({
    "adminPermission.status": "Pending",
    "employeePermission.status": "Accepted",
  })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .select([
      "ticketNo",
      "name",
      "fromDate",
      "toDate",
      "visitingDate",
      "visitingTiming",
      "purposeOfMeeting",
      "organization",
      "photoOfVisitor",
      "employeePermission.approvedAt",
      "employeePermission.approvedBy",
    ])
    .populate("employeePermission.approvedBy", "fullName email")
    .lean();

  res.json({
    page,
    limit,
    total: pending.length,
    data: pending,
  });
});

const adminApprovalAcceptedList = asynchandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const accepted = await Visitor.find({
    "adminPermission.status": "Accepted",
    "employeePermission.status": "Accepted",
  })
    .sort({ "adminPermission.approvedAt": -1 })
    .skip(skip)
    .limit(limit)
    .select([
      "ticketNo",
      "name",
      "fromDate",
      "toDate",
      "visitingDate",
      "visitingTiming",
      "purposeOfMeeting",
      "organization",
      "adminPermission.status",
      "adminPermission.approvedBy",
      "adminPermission.approvedAt",
      "photoOfVisitor",
      "employeePermission.approvedAt",
      "employeePermission.approvedBy",
    ])
    .populate("adminPermission.approvedBy", "fullName email")
    .lean();

  res.json({
    page,
    limit,
    total: accepted.length,
    data: accepted,
  });
});

const adminApprovalRejectedList = asynchandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const rejected = await Visitor.find({
    "adminPermission.status": "Rejected",
    "employeePermission.status": "Accepted",
  })
    .sort({ "adminPermission.approvedAt": -1 })
    .skip(skip)
    .limit(limit)
    .select([
      "ticketNo",
      "name",
      "fromDate",
      "toDate",
      "visitingDate",
      "visitingTiming",
      "purposeOfMeeting",
      "organization",
      "adminPermission.status",
      "adminPermission.approvedBy",
      "adminPermission.approvedAt",
      "photoOfVisitor",
      "employeePermission.approvedAt",
      "employeePermission.approvedBy",
    ])
    .populate("adminPermission.approvedBy", "fullName email")
    .lean();

  res.json({
    page,
    limit,
    total: rejected.length,
    data: rejected,
  });
});

const adminApproval = asynchandler(async (req, res) => {
  try {
    const { _id, permission, expiredDate, fromDate, toDate } = req.body;
    const adminId = req.user._id;

    // 1) Normalize permission → “Accepted” / “Rejected”
    const status =
      permission.toLowerCase() === "accepted"
        ? "Accepted"
        : permission.toLowerCase() === "rejected"
        ? "Rejected"
        : permission;

    // 2) Build update
    const update = {
      "adminPermission.status": status,
      "adminPermission.approvedBy": adminId,
      "adminPermission.approvedAt": new Date(),
    };
    if (fromDate) update.fromDate = new Date(fromDate);
    if (toDate) update.toDate = new Date(toDate);

    // 3) Update Visitor (only if still pending)
    const visitor = await Visitor.findOneAndUpdate(
      { _id, "adminPermission.status": "Pending" },
      { $set: update },
      {
        new: true,
        projection: {
          ticketNo: 1,
          name: 1,
          visitingDate: 1,
          visitingTiming: 1,
          purposeOfMeeting: 1,
          photoOfVisitor: 1,
          email: 1,
          adminPermission: 1,
        },
      }
    )
      .populate("adminPermission.approvedBy", "_id fullName email")
      .lean();

    if (!visitor) {
      const existing = await Visitor.findById(_id)
        .select(
          "ticketNo name visitingDate visitingTiming purposeOfMeeting photoOfVisitor email adminPermission"
        )
        .populate("adminPermission.approvedBy", "_id fullName email")
        .lean();

      if (
        existing &&
        status === "Accepted" &&
        existing.adminPermission?.status === "Accepted"
      ) {
        let gp = await GatePass.findOne({ visitor: existing._id });
        if (!gp) {
          gp = await GatePass.create({
            visitor: existing._id,
            passNumber: existing.ticketNo.toString(),
            expiryDate: expiredDate ? new Date(expiredDate) : undefined,
            qrCode: crypto.randomBytes(16).toString("hex"),
            secretKey: crypto.randomBytes(32).toString("hex"),
          });
        }

        return res.json({
          message: "Admin permission already recorded",
          visitor: existing,
          gatePass: {
            id: gp._id,
            passNumber: gp.passNumber,
            expiryDate: gp.expiryDate,
            qrCode: gp.qrCode,
          },
        });
      }

      return res
        .status(404)
        .json({ message: "Visitor not found or already processed" });
    }

    if (status === "Rejected" && visitor.email) {
      try {
        const notice = adminRejection({
          visitorName: visitor.name,
          ticketNo: visitor.ticketNo,
        });
        await sendNotice({
          to: visitor.email,
          subject: notice.subject,
          text: notice.text,
          html: notice.html,
        });
      } catch (err) {
        console.error("Visitor email failed:", err);
      }
    }

    // 4) If accepted, create GatePass
    let gatePass = null;
    if (status === "Accepted") {
      const qrCode = crypto.randomBytes(16).toString("hex");
      const secretKey = crypto.randomBytes(32).toString("hex");

      const gp = await GatePass.create({
        visitor: visitor._id,
        passNumber: visitor.ticketNo.toString(),
        expiryDate: expiredDate ? new Date(expiredDate) : undefined,
        qrCode,
        secretKey,
      });

      gatePass = {
        id: gp._id,
        passNumber: gp.passNumber,
        expiryDate: gp.expiryDate,
        qrCode: gp.qrCode,
      };
    }

    // 5) Reply with both visitor + gatePass
    return res.json({
      message: "Admin permission updated",
      visitor, // includes visitor._id + adminPermission info
      gatePass, // or null if not accepted
    });
  } catch (err) {
    console.error("adminApproval error:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
});

const notifyVisitorByAdmin = asynchandler(async (req, res) => {
  try {
    const { visitorId } = req.query;

    const adminId = req.user._id;

    // 1) Fetch visitor + gatePass
    const [visitor, gatePass] = await Promise.all([
      Visitor.findById(visitorId)
        .select(
          "photoOfVisitor name email organization whomeToMeet visitingDate visitingTiming"
        )
        .lean(),
      GatePass.findOne({ visitor: visitorId })
        .select("passNumber qrCode expiryDate")
        .lean(),
    ]);

    if (!visitor) return res.status(404).json({ message: "Visitor not found" });
    if (!gatePass)
      return res.status(404).json({ message: "GatePass not found" });

    // 2) Look up the User.fullName for whomToMeet
    let whomToMeetName = visitor.whomeToMeet;
    try {
      const whomUser = await User.findById(visitor.whomeToMeet)
        .select("fullName")
        .lean();
      if (whomUser && whomUser.fullName) {
        whomToMeetName = whomUser.fullName;
      }
    } catch (err) {
      console.warn("Could not resolve whomToMeet name:", err);
      // fallback to the raw ObjectId string
    }

    const visitDate = formatVisitDate(visitor.visitingDate);
    const visitDateTime = `${visitDate}, ${visitor.visitingTiming}`;
    const validUntil = gatePass.expiryDate
      ? formatVisitDate(gatePass.expiryDate)
      : "Not set";

    if (!visitor.email) {
      return res
        .status(400)
        .json({ message: "Visitor has no email address on file" });
    }

    const notice = gatePassReady({
      visitorName: visitor.name,
      passNumber: gatePass.passNumber,
      entryCode: formatEntryCode(gatePass.qrCode),
      hostName: whomToMeetName,
      visitWhen: visitDateTime,
      validUntil,
    });
    const pdf = await buildGatePassPdf({
      photoUrl: visitor.photoOfVisitor,
      name: visitor.name,
      organization: visitor.organization,
      host: whomToMeetName,
      visitWhen: visitDateTime,
      validUntil,
      passNumber: gatePass.passNumber,
      qrCode: gatePass.qrCode,
    });

    let emailSent = true;
    try {
      await sendNotice({
        to: visitor.email,
        subject: notice.subject,
        text: notice.text,
        html: notice.html,
        attachments: [
          {
            filename: `Gate-Pass-${gatePass.passNumber}.pdf`,
            content: pdf,
            contentType: "application/pdf",
          },
        ],
      });
    } catch (err) {
      emailSent = false;
      console.error("notifyVisitorByAdmin email failed:", err);
    }

    res.json({
      success: true,
      emailSent,
      gatePass: {
        passNumber: gatePass.passNumber,
        validUntil,
        qrCode: gatePass.qrCode,
      },
      message: emailSent
        ? "Gate pass sent by email"
        : "Gate pass is ready, but the email could not be sent",
    });
  } catch (err) {
    console.error("notifyVisitorByAdmin error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal Server Error" });
  }
});

export {
  adminApprovalPendingList,
  adminApprovalRejectedList,
  adminApprovalAcceptedList,
  adminApproval,
  notifyVisitorByAdmin,
};
