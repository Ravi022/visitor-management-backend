import express from "express";
import {
  adminApprovalPendingList,
  adminApprovalAcceptedList,
  adminApprovalRejectedList,
  adminApproval, // your POST /api/visitors/admin-approval
  notifyVisitorByAdmin,
} from "../controllers/admin.js";
import { verifyjwt } from "../middlewares/auth.js";

const router = express.Router();

router.route("/admin-approvals/pending").get(adminApprovalPendingList);

router.route("/admin-approvals/accepted").get(adminApprovalAcceptedList);

router.route("/admin-approvals/rejected").get(adminApprovalRejectedList);

router.route("/adminApprovals").post(verifyjwt, adminApproval);

router.route("/notifyVisitorByAdmin").get(verifyjwt, notifyVisitorByAdmin);

export default router;
