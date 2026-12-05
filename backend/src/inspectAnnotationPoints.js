import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const data = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "annotation-data.json"), "utf-8"),
);

for (const frameIndex of [0, 21, 52, 62]) {
  const frame = data.frames.find((item) => item.frameIndex === frameIndex);

  console.log(`\nFRAME ${frameIndex}`);
  console.log("Repetition:", frame.repetition);
  console.log("Barbell:", frame.barbell);

  console.log(
    "Selected keypoints:",
    frame.keypoints
      .filter((point) =>
        [
          "left_shoulder",
          "left_hip",
          "left_knee",
          "left_ankle",
          "right_shoulder",
          "right_hip",
          "right_knee",
          "right_ankle",
        ].includes(point.name),
      )
      .map((point) => ({
        name: point.name,
        x: point.x,
        y: point.y,
        confidence: point.confidence,
        status: point.status,
      })),
  );
}
