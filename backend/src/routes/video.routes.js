import { Router } from "express";
import { uploadVideo } from "../middleware/upload.middleware.js";
import { receiveVideo } from "../controllers/video.controller.js";

const router = Router();

router.post("/", uploadVideo.single("video"), receiveVideo);

export default router;
