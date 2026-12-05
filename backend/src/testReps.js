import path from "node:path";
import { detectRepetitions } from "./services/repDetector.js";

async function testReps() {
  try {
    const poseResultsPath = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
      "pose-results.json",
    );

    const result = await detectRepetitions(poseResultsPath);

    console.log("\nREPETITION DETECTION RESULT");
    console.log("--------------------------------");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Repetition detection failed:", error);
  }
}

testReps();
