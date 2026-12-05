import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const data = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "barbell-tracking.json"), "utf-8"),
);

const framesToInspect = [0, 10, 20, 30, 40, 50, 60, 70, 78];

console.log("BARBELL MOVEMENT CHECK");
console.log("----------------------");

for (const index of framesToInspect) {
  const frame = data.results.find((item) => item.frameIndex === index);

  if (!frame) continue;

  console.log({
    frame: frame.frameIndex,
    time: frame.timestampSeconds,
    x: frame.barbellCenter?.x,
    y: frame.barbellCenter?.y,
    similarity: frame.similarity,
    status: frame.status,
  });
}
