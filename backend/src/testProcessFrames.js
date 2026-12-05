import path from "node:path";
import { processFrames } from "./services/processFrames.js";

async function testProcessFrames() {
  try {
    const framesDirectory = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
      "frames",
    );

    const result = await processFrames(framesDirectory, 10);

    console.log("\nPose processing completed!");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Frame processing failed:", error);
  }
}

testProcessFrames();
