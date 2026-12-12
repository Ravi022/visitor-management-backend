import { asynchandler } from "../utils/asynchandler.js";
import { Visitor } from "../models/visitors.js";
import { User } from "../models/user.js";
import { sendNotice } from "../utils/mail.js";
import { formatVisitDate, hostDecision } from "../utils/notices.js";

async function getEmployeeName(userId) {
  const user = await User.findById(userId).select("fullName").lean();
  if (!user) throw new Error("Employee not found");
  return user.fullName;
}

const getPendingVisitors = asynchandler(async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;
    const userId = req.user._id;

    const visitors = await Visitor.find({
      "employeePermission.status": "Pending",
      whomeToMeet: userId,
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
        "photoOfVisitor",
        "organization",
      ])
      .lean();

    res.json({ page, limit, count: visitors.length, visitors });
  } catch (error) {
    console.error("Error in getPendingVisitors:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

const getAcceptedVisitors = asynchandler(async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;
    const userId = req.user._id;

    const visitors = await Visitor.find({
      "employeePermission.status": "Accepted",
      whomeToMeet: userId,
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
        "employeePermission.approvedBy",
        "employeePermission.approvedAt",
        "photoOfVisitor",
        "organization",
      ])
      .populate("employeePermission.approvedBy", "_id fullName email")
      .lean();

    res.json({ page, limit, count: visitors.length, visitors });
  } catch (error) {
    console.error("Error in getAcceptedVisitors:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

const getRejectedVisitors = asynchandler(async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;
    const userId = req.user._id;

    const visitors = await Visitor.find({
      "employeePermission.status": "Rejected",
      whomeToMeet: userId,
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
        "employeePermission.approvedBy",
        "employeePermission.approvedAt",
        "photoOfVisitor",
        "organization",
      ])
      .populate("employeePermission.approvedBy", "_id fullName email")
      .lean();

    res.json({ page, limit, count: visitors.length, visitors });
  } catch (error) {
    console.error("Error in getRejectedVisitors:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

const employeeApproval = asynchandler(async (req, res) => {
  const { _id, permission, visitingDate, visitingTiming, fromDate, toDate } =
    req.body;
  const userId = req.user._id;

  // Map incoming permission to our status enum
  let status;
  if (permission === "accepted") status = "Accepted";
  else if (permission === "rejected") status = "Rejected";
  else status = permission;

  // Build up the $set object
  const setObj = {
    "employeePermission.status": status,
    "employeePermission.approvedBy": userId,
    "employeePermission.approvedAt": new Date(),
  };

  // When accepted, optionally override date/time fields if provided
  if (status === "Accepted") {
    if (visitingDate) setObj.visitingDate = visitingDate;
    if (visitingTiming) setObj.visitingTiming = visitingTiming;
    if (fromDate) setObj.fromDate = fromDate;
    if (toDate) setObj.toDate = toDate;
  }

  // Only update if still Pending
  const visitor = await Visitor.findOneAndUpdate(
    { _id, "employeePermission.status": "Pending" },
    { $set: setObj },
    {
      new: true,
      projection: {
        ticketNo: 1,
        name: 1,
        email: 1,
        visitingDate: 1,
        visitingTiming: 1,
        fromDate: 1,
        toDate: 1,
        employeePermission: 1,
      },
    }
  )
    .populate("employeePermission.approvedBy", "_id name")
    .lean();

  if (!visitor) {
    return res
      .status(404)
      .json({ message: "Visitor not found or already processed" });
  }

  if (visitor.email) {
    const accepted = status === "Accepted";
    const when = formatVisitDate(visitor.visitingDate);
    try {
      const notice = hostDecision({
        visitorName: visitor.name,
        ticketNo: visitor.ticketNo,
        accepted,
        hostName: req.user.fullName,
        date: when,
        time: visitor.visitingTiming,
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

  res.json({
    message: "Employee permission updated",
    visitor,
  });
});

const fetchAllEmployeeList = asynchandler(async (req, res) => {
  // Find all with role "employee", return only _id and fullName
  const employees = await User.find({ role: "EMPLOYEE" })
    .select("fullName") // _id is included by default
    .sort({ fullName: 1 });

  res.status(200).json({
    success: true,
    count: employees.length,
    employees, // array of { _id, fullName }
  });
});

export {
  employeeApproval,
  fetchAllEmployeeList,
  getPendingVisitors,
  getAcceptedVisitors,
  getRejectedVisitors,
};
