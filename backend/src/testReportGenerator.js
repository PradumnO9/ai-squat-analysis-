import path from "node:path";
import { generateSquatReport } from "./services/reportGenerator.js";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const report = generateSquatReport(videoDirectory);

console.log("\nREPORT SUMMARY");
console.log("============================");

console.log("Repetitions detected:", report.summary.repetitionsDetected);

for (const rep of report.repetitions) {
  console.log(`\nRepetition ${rep.repetition}`);

  for (const finding of rep.findings) {
    console.log(`${finding.criterion}: ${finding.status}`);
  }

  console.log("Tracking warnings:", rep.trackingWarnings.length);
}
