// routes/visitorRoutes.js
import express from "express";
import { verifyjwt } from "../middlewares/auth.js";

import {
  employeeApproval,
  fetchAllEmployeeList,
  getPendingVisitors,
  getAcceptedVisitors,
  getRejectedVisitors,
} from "../controllers/employee.js";

const router = express.Router();

// 2. Notify Employee
router.get("/pending-visitors", verifyjwt, getPendingVisitors);
router.get("/accepted-visitors", verifyjwt, getAcceptedVisitors);
router.get("/rejected-visitors", verifyjwt, getRejectedVisitors);

// 3. Notify Visitor via WhatsApp
router.post("/employee-approval", verifyjwt, employeeApproval);

router.get("/all-employees", fetchAllEmployeeList);

export default router;
