import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const data = JSON.parse(
  fs.readFileSync(path.join(videoDirectory, "rep-results.json"), "utf-8"),
);

console.log("REPETITION DATA STRUCTURE");
console.log("-------------------------");

console.log(JSON.stringify(data.repetitions, null, 2));
