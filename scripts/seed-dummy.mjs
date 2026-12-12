import dotenv from "dotenv";
import crypto from "crypto";
import mongoose from "mongoose";
import { User } from "../src/models/user.js";
import { Visitor } from "../src/models/visitors.js";
import { GatePass } from "../src/models/gatePass.js";
import { connectDB } from "../src/db/db.js";

dotenv.config({ path: "./.env" });

const PASSWORD = "Demo@123";
const ORG = "Dummy Visits";

const extraUsers = [
  {
    jobId: "DEMO004",
    fullName: "Priya Shah",
    email: "priya.shah@local.test",
    role: "EMPLOYEE",
  },
  {
    jobId: "DEMO005",
    fullName: "Arjun Rao",
    email: "arjun.rao@local.test",
    role: "EMPLOYEE",
  },
];

function day(offset) {
  const date = new Date();
  date.setHours(9, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

await connectDB();

for (const person of extraUsers) {
  const existing = await User.findOne({ jobId: person.jobId });
  if (existing) continue;
  await User.create({ ...person, password: PASSWORD });
  console.log("created user", person.jobId, person.role);
}

const admin = await User.findOne({ jobId: "DEMO001" });
const employee = await User.findOne({ jobId: "DEMO002" });
const priya = await User.findOne({ jobId: "DEMO004" });

if (!admin || !employee || !priya) {
  throw new Error("Dummy users DEMO001, DEMO002, and DEMO004 must exist");
}

const oldVisitors = await Visitor.find({ organization: ORG }).select("_id");
const oldIds = oldVisitors.map((visitor) => visitor._id);
if (oldIds.length) {
  await GatePass.deleteMany({ visitor: { $in: oldIds } });
  await Visitor.deleteMany({ _id: { $in: oldIds } });
  console.log("removed previous dummy visitors", oldIds.length);
}

const host = String(employee._id);
const priyaId = String(priya._id);

const rows = [
  {
    name: "Amit Sharma",
    mobileNumber: "9811111101",
    time: "10:00 AM",
    purpose: "Vendor machine inspection",
    host,
    employee: "Pending",
  },
  {
    name: "Neha Gupta",
    mobileNumber: "9811111102",
    time: "11:30 AM",
    purpose: "Safety audit discussion",
    host,
    employee: "Pending",
  },
  {
    name: "Suresh Patel",
    mobileNumber: "9811111103",
    time: "02:00 PM",
    purpose: "Raw material supply meeting",
    host,
    employee: "Accepted",
    admin: "Pending",
  },
  {
    name: "Kavita Singh",
    mobileNumber: "9811111104",
    time: "03:30 PM",
    purpose: "Contract review",
    host,
    employee: "Accepted",
    admin: "Pending",
  },
  {
    name: "Rohan Mehta",
    mobileNumber: "9811111105",
    time: "09:30 AM",
    purpose: "Plant walkthrough",
    host,
    employee: "Accepted",
    admin: "Accepted",
    pass: true,
  },
  {
    name: "Anjali Desai",
    mobileNumber: "9811111106",
    time: "04:00 PM",
    purpose: "Quality check visit",
    host,
    employee: "Accepted",
    admin: "Accepted",
    pass: true,
  },
  {
    name: "Vikram Joshi",
    mobileNumber: "9811111107",
    time: "01:00 PM",
    purpose: "Unscheduled sales call",
    host,
    employee: "Rejected",
  },
  {
    name: "Meera Nair",
    mobileNumber: "9811111108",
    time: "12:15 PM",
    purpose: "Training session",
    host,
    employee: "Accepted",
    admin: "Rejected",
  },
  {
    name: "Rahul Verma",
    mobileNumber: "9811111109",
    time: "10:45 AM",
    purpose: "Electrical maintenance quote",
    host: priyaId,
    employee: "Pending",
  },
];

const passes = [];

for (const [index, row] of rows.entries()) {
  const employeeStatus = row.employee;
  const adminStatus = row.admin || "Pending";
  const visitor = await Visitor.create({
    name: row.name,
    mobileNumber: row.mobileNumber,
    email: `${row.name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    whomeToMeet: row.host,
    visitingDate: day(1 + (index % 3)),
    visitingTiming: row.time,
    fromDate: day(1),
    toDate: day(7),
    organization: ORG,
    purposeOfMeeting: row.purpose,
    photoOfVisitor: `http://127.0.0.1:8000/photos/${["amit", "neha", "suresh", "kavita", "rohan", "priya"][index % 6]}.jpg`,
    employeePermission: {
      status: employeeStatus,
      approvedBy: employeeStatus === "Pending" ? undefined : employee._id,
      approvedAt: employeeStatus === "Pending" ? undefined : day(-1),
    },
    adminPermission: {
      status: adminStatus,
      approvedBy: adminStatus === "Pending" ? undefined : admin._id,
      approvedAt: adminStatus === "Pending" ? undefined : day(0),
    },
  });

  if (row.pass) {
    const qrCode = crypto.randomBytes(8).toString("hex");
    await GatePass.create({
      visitor: visitor._id,
      passNumber: String(visitor.ticketNo),
      expiryDate: day(7),
      expired: false,
      qrCode,
      secretKey: crypto.randomBytes(16).toString("hex"),
    });
    passes.push({ name: row.name, ticketNo: visitor.ticketNo, qrCode });
  }

  console.log(
    "visitor",
    visitor.ticketNo,
    row.name,
    `employee=${employeeStatus}`,
    `admin=${adminStatus}`
  );
}

console.log("GATE_PASSES");
for (const pass of passes) {
  console.log(`${pass.name} ticket ${pass.ticketNo} qr ${pass.qrCode}`);
}

await mongoose.disconnect();
