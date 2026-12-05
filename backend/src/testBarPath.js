import path from "node:path";
import { analyzeBarPath } from "./services/barPathAnalyzer.js";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

analyzeBarPath(videoDirectory);
