import path from "node:path";
import { analyzeSquatDepth } from "./services/depthAnalyzer.js";

async function testDepth() {
  try {
    const videoDirectory = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
    );

    const result = await analyzeSquatDepth(
      path.join(videoDirectory, "pose-results.json"),
      path.join(videoDirectory, "rep-results.json"),
      path.resolve("src", "skills", "squat_skill.json"),
    );

    console.log("\nSQUAT DEPTH ASSESSMENT");
    console.log("--------------------------------");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Depth analysis failed:", error);
  }
}

testDepth();
