import express from "express";
import dotenv from "dotenv";
import fileUpload from "express-fileupload";
import bodyParser from "body-parser";


import { ConnectDB } from "./config/db.config.js";
import userRoutes from "./routes/user.routes.js";
import videoRoutes from "./routes/video.routes.js";

dotenv.config();

const app = express();

ConnectDB();

app.use(express.json());

app.use(bodyParser.json());

app.use(fileUpload({
    useTempFiles: true,
    tempFileDir: "/tmp/"
}))

app.use("/api/v1/user", userRoutes)
app.use("/api/v1/video", videoRoutes)


const port = Number(process.env.PORT) || 8000;
app.listen(port, ()=>{
    console.log(`Server is running at http://localhost:${port}`);
    
})
