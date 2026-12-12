// routes/visitorRoutes.js
import express from "express";
import multer from "multer";
import {
  registerVisitor,
  notifyEmployee,
  notifyVisitorByEmail,
} from "../controllers/visitors.js";

const router = express.Router();
const upload = multer(); // configure storage as needed

// 1. Register Visitor
router.post("/register-meeting", upload.single("photo"), registerVisitor);

// 2. Notify Employee
// router.post("/:visitorId/notify-employee", notifyEmployee);
router.post(
  "/:visitorId/notify-employee/:_idOfEmployee",
  notifyEmployee
);

router.post("/:visitorId/notify-email", notifyVisitorByEmail);

export default router;
