import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const data = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "barbell-tracking.json"), "utf-8"),
);

const bottomFrames = [21, 62];

for (const index of bottomFrames) {
  const frame = data.results.find((item) => item.frameIndex === index);

  console.log(`\nBOTTOM FRAME ${index}`);
  console.log(JSON.stringify(frame, null, 2));
}
