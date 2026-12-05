import path from "node:path";
import { trackBarbell } from "./services/barbellTracker.js";

async function testBarbell() {
  try {
    const videoDirectory = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
    );

    const result = await trackBarbell(
      path.join(videoDirectory, "frames"),
      {
        region: {
          x: 571,
          y: 630,
          width: 50,
          height: 50,
        },
      },
      videoDirectory,
    );

    console.log("\nBARBELL TRACKING RESULTS");
    console.log("----------------------------");
    console.log("Total frames:", result.totalFrames);
    console.log("Tracked frames:", result.trackedFrames);
    console.log("Low similarity frames:", result.lowSimilarityFrames);
    console.log("Output:", result.outputPath);

    console.log("\nFirst 5 results:");
    console.log(JSON.stringify(result.results.slice(0, 5), null, 2));
  } catch (error) {
    console.error("Barbell tracking failed:", error);
  }
}

testBarbell();
