import express from "express";
import { validateGatePass } from "../controllers/gaurd.js";
import { verifyjwt } from "../middlewares/auth.js";

const router = express.Router();

router.route("/validateGatePass").get(verifyjwt, validateGatePass);

export default router;
