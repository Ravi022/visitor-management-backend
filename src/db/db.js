import mongoose from "mongoose";
import { DB_NAME } from "../constants.js";

export const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_DB.replace(/\/+$/, "");
    const connectionInstance = await mongoose.connect(
      `${mongoUri}/${DB_NAME}`
    );
    console.log(
      `\n MongoDB connected !! DB HOST :${connectionInstance.connection.host}`
    );
  } catch (error) {
    console.log("MongoDB connection error :", error);
    process.exit(1);
  }
};
