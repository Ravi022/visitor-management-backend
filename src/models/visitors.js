import mongoose from 'mongoose';

const { Schema, model } = mongoose;

// Counter Schema for auto-increment
const counterSchema = new Schema({
  id: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});
const Counter = model('Counter', counterSchema);

// Visitor Schema
const visitorSchema = new Schema(
  {
    ticketNo: {
      type: Number,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    mobileNumber: {
      type: String,
      required: true,
      match: /^[0-9]{10}$/,  // 10-digit number
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^\S+@\S+\.\S+$/,
    },
    whatsappNumber: {
      type: String,
      required: false,
    },
    whomeToMeet: {
      type: String,
      required: true,
      trim: true,
    },
    identificationProof: {
      aadharNumber: {
        type: String,
        required: false,
      },
    },
    visitingDate: {
      type: Date,
      required: true,
      index: true,
    },
    visitingTiming: {
      type: String,
      required: true,
      trim: true,
    },
    photoOfVisitor: {
      type: String,
      trim: true,
    },
    fromDate: {
      type: Date,
      required: true,
    },
    toDate: {
      type: Date,
      required: true,
      validate: {
        validator: function(v) {
          return v >= this.fromDate;
        },
        message: 'toDate must be greater than or equal to fromDate'
      }
    },
    organization: {
      type: String,
      trim: true,
    },
    purposeOfMeeting: {
      type: String,
      required: true,
      trim: true,
    },
    employeePermission: {
      status: {
        type: String,
        enum: ['Pending', 'Accepted', 'Rejected'],
        default: 'Pending',
        required: true,
      },
      approvedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      approvedAt: Date,
    },
    adminPermission: {
      status: {
        type: String,
        enum: ['Pending', 'Accepted', 'Rejected'],
        default: 'Pending',
        required: true,
      },
      approvedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
      approvedAt: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Compound index for date range queries
visitorSchema.index({ fromDate: 1, toDate: 1 });

// Auto-increment ticketNo before validation
visitorSchema.pre('validate', async function(next) {
  if (this.isNew && this.ticketNo == null) {
    const counter = await Counter.findOneAndUpdate(
      { id: 'visitorTicket' },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    this.ticketNo = counter.seq;
  }
  next();
});

const Visitor = model('Visitor', visitorSchema);

export { Visitor, Counter };
