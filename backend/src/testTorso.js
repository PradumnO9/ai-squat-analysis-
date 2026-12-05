import path from "node:path";
import { analyzeTorsoAngle } from "./services/torsoAnalyzer.js";

async function testTorso() {
  try {
    const videoDirectory = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
    );

    const result = await analyzeTorsoAngle(
      path.join(videoDirectory, "pose-results.json"),
      path.join(videoDirectory, "rep-results.json"),
      path.resolve("src", "skills", "squat_skill.json"),
    );

    console.log("\nTORSO ANGLE ASSESSMENT");
    console.log("--------------------------------");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Torso analysis failed:", error);
  }
}

testTorso();
