import path from "node:path";
import { validateBarbellTracking } from "./services/validateBarbellTracking.js";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

validateBarbellTracking(videoDirectory);
