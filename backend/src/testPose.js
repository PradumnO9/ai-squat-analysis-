import path from "node:path";
import fs from "node:fs/promises";
import sharp from "sharp";
import { detectPose } from "./services/poseDetector.js";

async function testPose() {
  try {
    const imagePath = path.resolve(
      "processed",
      "1796384628158-back-squat-side-view",
      "frames",
      "frame-0001.jpg",
    );

    const result = await detectPose(imagePath);

    console.log(JSON.stringify(result, null, 2));

    if (!result.detected) {
      console.log("No person detected.");
      return;
    }

    const metadata = await sharp(imagePath).metadata();
    const { width, height } = metadata;

    // Connections between body landmarks
    const connections = [
      ["left_shoulder", "right_shoulder"],
      ["left_shoulder", "left_elbow"],
      ["left_elbow", "left_wrist"],
      ["right_shoulder", "right_elbow"],
      ["right_elbow", "right_wrist"],
      ["left_shoulder", "left_hip"],
      ["right_shoulder", "right_hip"],
      ["left_hip", "right_hip"],
      ["left_hip", "left_knee"],
      ["left_knee", "left_ankle"],
      ["right_hip", "right_knee"],
      ["right_knee", "right_ankle"],
    ];

    const points = Object.fromEntries(
      result.keypoints.map((point) => [point.name, point]),
    );

    // Only draw reliable-enough points for visualization.
    // This is not a squat assessment threshold.
    const isDrawable = (point) =>
      point &&
      point.confidence >= 0.3 &&
      point.x >= 0 &&
      point.x < width &&
      point.y >= 0 &&
      point.y < height;

    const lines = connections
      .filter(([a, b]) => isDrawable(points[a]) && isDrawable(points[b]))
      .map(([a, b]) => {
        const p1 = points[a];
        const p2 = points[b];

        return `
          <line
            x1="${p1.x}" y1="${p1.y}"
            x2="${p2.x}" y2="${p2.y}"
            stroke="lime"
            stroke-width="5"
          />
        `;
      })
      .join("");

    const circles = result.keypoints
      .filter(isDrawable)
      .map(
        (point) => `
        <circle
          cx="${point.x}"
          cy="${point.y}"
          r="7"
          fill="red"
          stroke="white"
          stroke-width="2"
        />
      `,
      )
      .join("");

    const svg = `
      <svg
        width="${width}"
        height="${height}"
        xmlns="http://www.w3.org/2000/svg"
      >
        ${lines}
        ${circles}
      </svg>
    `;

    const outputPath = path.resolve(
      path.dirname(imagePath),
      "pose-preview.jpg",
    );

    await sharp(imagePath)
      .composite([{ input: Buffer.from(svg) }])
      .jpeg()
      .toFile(outputPath);

    console.log("Pose preview saved:", outputPath);
  } catch (error) {
    console.error("Pose detection failed:", error);
  }
}

testPose();
