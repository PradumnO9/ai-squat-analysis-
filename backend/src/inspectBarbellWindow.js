import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const data = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "barbell-tracking.json"), "utf-8"),
);

const ranges = [
  { name: "REPETITION 1", start: 17, end: 25 },
  { name: "REPETITION 2", start: 58, end: 66 },
];

for (const range of ranges) {
  console.log(`\n${range.name}`);
  console.log("----------------------------");

  for (let i = range.start; i <= range.end; i++) {
    const frame = data.results.find((item) => item.frameIndex === i);

    if (!frame) continue;

    console.log({
      frame: frame.frameIndex,
      x: frame.barbellCenter?.x,
      y: frame.barbellCenter?.y,
      similarity: frame.similarity,
    });
  }
}
