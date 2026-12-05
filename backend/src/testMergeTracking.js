import path from "node:path";
import { mergeTrackingData } from "./services/mergeTrackingData.js";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

mergeTrackingData(videoDirectory);
