import { asynchandler } from "../utils/asynchandler.js";
import { GatePass } from "../models/gatePass.js";

const validateGatePass = asynchandler(async (req, res) => {
  const { qrCode } = req.query;

  const now = new Date();

  // 1) Find a non-expired pass matching that QR string
  const gp = await GatePass.findOne({
    qrCode,
    expired: false,
    expiryDate: { $gte: now },
  })
    .populate("visitor", "name ticketNo photoOfVisitor")
    .lean();

  if (!gp) {
    // No match, or it’s already expired
    return res.status(404).json({
      valid: false,
      message: "Invalid or expired pass",
    });
  }

  // Optionally: mark it used so it can’t be re-used
  // await GatePass.updateOne({ _id: gp._id }, { expired: true });

  // 2) Return visitor info so the guard can confirm identity
  res.json({
    valid: true,
    visitor: gp.visitor, // { _id, name, ticketNo }
    pass: {
      passNumber: gp.passNumber,
      issuedAt: gp.issuedAt,
      expiryDate: gp.expiryDate,
    },
  });
});

export { validateGatePass };
