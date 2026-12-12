import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { MAX_LIMIT_OF_DATA, STORE_STATIC_DATA } from "./constants.js";

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN,
    credentials: true,
  })
);

app.use(express.json({ limit: `${MAX_LIMIT_OF_DATA}` })); //accept data : json format
app.use(express.urlencoded({ extended: true, limit: `${MAX_LIMIT_OF_DATA}` })); //accept data : url
app.use(express.static(`${STORE_STATIC_DATA}`)); //store  static data  in public folder.
app.use(cookieParser());

//routes import
import userRouter from "./routes/user.js";
import visitorRouter from "./routes/visitors.js";
import employeeRouter from "./routes/employee.js";
import adminRouter from "./routes/admin.js";
import gateRouter from "./routes/gatePass.js"

//routes declaration
app.use("/users", userRouter);
app.use("/visitor", visitorRouter);
app.use("/employee", employeeRouter);
app.use("/admin",adminRouter);
app.use("/gate",gateRouter);

export { app };
