import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const poseData = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "pose-results.json"), "utf-8"),
);

const firstFrame = poseData.frames[0];

const requiredPoints = [
  "left_heel",
  "right_heel",
  "left_foot_index",
  "right_foot_index",
  "left_ankle",
  "right_ankle",
];

console.log("FOOT LANDMARK CHECK");
console.log("-------------------");

for (const name of requiredPoints) {
  const point = firstFrame.keypoints.find((keypoint) => keypoint.name === name);

  console.log(
    name,
    point
      ? {
          x: point.x,
          y: point.y,
          confidence: point.confidence,
          status: point.status,
        }
      : "Not detected",
  );
}
