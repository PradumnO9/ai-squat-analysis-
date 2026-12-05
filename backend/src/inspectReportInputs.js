import fs from "node:fs";
import path from "node:path";

const videoDirectory = path.resolve(
  "processed",
  "1796385389813-back-squat-side-view",
);

const files = [
  "rep-results.json",
  "depth-results.json",
  "torso-results.json",
  "bar-path-results.json",
  "barbell-validation.json",
];

for (const file of files) {
  const filePath = path.join(videoDirectory, file);

  console.log(`\n========== ${file} ==========`);

  if (!fs.existsSync(filePath)) {
    console.log("File not found.");
    continue;
  }

  const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));

  console.log("Top-level keys:", Object.keys(data));

  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      console.log(`\n${key}: ${value.length} items`);

      if (value.length > 0) {
        console.log("First item:", JSON.stringify(value[0], null, 2));
      }
    }
  }
}
