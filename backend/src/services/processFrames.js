import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { detectPose } from "./poseDetector.js";

// Engineering quality gate, not a squat technique standard.
const MIN_CONFIDENCE = 0.3;

export async function processFrames(framesDirectory, fps = 10) {
  const files = await fs.readdir(framesDirectory);

  const frameFiles = files
    .filter((file) => /^frame-\d+\.jpg$/i.test(file))
    .sort();

  if (frameFiles.length === 0) {
    throw new Error("No extracted frames found.");
  }

  const results = [];

  // Process one frame at a time to control memory usage.
  for (let index = 0; index < frameFiles.length; index++) {
    const filename = frameFiles[index];
    const imagePath = path.join(framesDirectory, filename);

    // Get the dimensions of the current frame.
    const metadata = await sharp(imagePath).metadata();

    // Run MoveNet on this frame.
    const pose = await detectPose(imagePath);

    const keypoints = pose.keypoints.map((point) => {
      const insideFrame =
        point.x >= 0 &&
        point.y >= 0 &&
        point.x < metadata.width &&
        point.y < metadata.height;

      let quality = "usable";

      if (!insideFrame) {
        quality = "out_of_bounds";
      } else if (point.confidence < MIN_CONFIDENCE) {
        quality = "low_confidence";
      }

      return {
        ...point,
        quality,
      };
    });

    results.push({
      frameIndex: index,
      filename,
      timestampSeconds: Number((index / fps).toFixed(2)),
      detected: pose.detected,
      keypoints,
    });

    // Progress in the terminal.
    if ((index + 1) % 10 === 0 || index + 1 === frameFiles.length) {
      console.log(`Pose processing: ${index + 1}/${frameFiles.length} frames`);
    }
  }

  const detectedFrames = results.filter((frame) => frame.detected).length;

  const output = {
    fps,
    totalFrames: results.length,
    detectedFrames,
    failedFrames: results.length - detectedFrames,
    confidenceThreshold: MIN_CONFIDENCE,
    frames: results,
  };

  // Save the JSON next to the frames folder.
  const outputPath = path.join(
    path.dirname(framesDirectory),
    "pose-results.json",
  );

  await fs.writeFile(outputPath, JSON.stringify(output, null, 2), "utf-8");

  return {
    outputPath,
    totalFrames: results.length,
    detectedFrames,
    failedFrames: results.length - detectedFrames,
  };
}
