import mongoose from "mongoose";

const { Schema, model } = mongoose;

// GatePass Schema
const gatePassSchema = new Schema(
  {
    visitor: {
      type: Schema.Types.ObjectId,
      ref: "Visitor",
      required: true,
      index: true,
    },
    passNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    issuedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expired: {
      type: Boolean,
      required: true,
      default: false,
    },
    expiryDate: {
      type: Date,
      required: false,
    },

    // ← new fields for QR/authentication
    qrCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    secretKey: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// compound index to quickly find active passes
gatePassSchema.index({ visitor: 1, expired: 1, createdAt: -1 });

// Export the model
export const GatePass = model("GatePass", gatePassSchema);
