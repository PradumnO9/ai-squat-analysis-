import fs from "node:fs/promises";
import path from "node:path";

async function testMotion() {
  try {
    const resultsPath = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
      "pose-results.json",
    );

    const rawData = await fs.readFile(resultsPath, "utf-8");
    const data = JSON.parse(rawData);

    function getBestLandmark(keypoints, joint) {
      const candidates = keypoints.filter(
        (point) =>
          point.name === `left_${joint}` || point.name === `right_${joint}`,
      );

      const usable = candidates.filter((point) => point.quality === "usable");

      if (usable.length === 0) return null;

      return usable.reduce((best, current) =>
        current.confidence > best.confidence ? current : best,
      );
    }

    const measurements = data.frames.map((frame) => {
      const hip = getBestLandmark(frame.keypoints, "hip");
      const knee = getBestLandmark(frame.keypoints, "knee");

      return {
        frameIndex: frame.frameIndex,
        timestamp: frame.timestampSeconds,
        hipY: hip ? hip.y : null,
        hipConfidence: hip ? hip.confidence : null,
        hipSide: hip ? hip.name : null,
        kneeY: knee ? knee.y : null,
        kneeConfidence: knee ? knee.confidence : null,
        kneeSide: knee ? knee.name : null,
      };
    });

    const validHipFrames = measurements.filter((item) => item.hipY !== null);

    const validKneeFrames = measurements.filter((item) => item.kneeY !== null);

    console.log("\nVIDEO SUMMARY");
    console.log("----------------------------");
    console.log("FPS:", data.fps);
    console.log("Total frames:", data.totalFrames);
    console.log(
      "Approximate duration:",
      (data.totalFrames / data.fps).toFixed(2),
      "seconds",
    );
    console.log("Frames with usable hip:", validHipFrames.length);
    console.log("Frames with usable knee:", validKneeFrames.length);

    if (validHipFrames.length > 0) {
      const lowestHip = validHipFrames.reduce((a, b) =>
        a.hipY > b.hipY ? a : b,
      );

      const highestHip = validHipFrames.reduce((a, b) =>
        a.hipY < b.hipY ? a : b,
      );

      console.log("\nHIP MOVEMENT");
      console.log("Highest hip Y:", highestHip.hipY);
      console.log("Lowest hip Y:", lowestHip.hipY);
      console.log(
        "Vertical movement:",
        (lowestHip.hipY - highestHip.hipY).toFixed(2),
        "pixels",
      );
      console.log("Lowest hip timestamp:", lowestHip.timestamp, "seconds");
    }

    console.log("\nSAMPLED FRAME MEASUREMENTS");
    console.table(
      measurements.filter(
        (_, index) => index % 5 === 0 || index === measurements.length - 1,
      ),
    );
  } catch (error) {
    console.error("Motion inspection failed:", error);
  }
}

testMotion();
