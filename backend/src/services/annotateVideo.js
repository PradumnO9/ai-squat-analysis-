import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

function createSvg(frame, width, height) {
  const points = frame.keypoints || [];

  // Only draw landmarks with sufficient confidence.
  const getPoint = (name) =>
    points.find(
      (point) =>
        point.name === name &&
        point.confidence >= 0.3 &&
        point.x >= 0 &&
        point.x <= width &&
        point.y >= 0 &&
        point.y <= height,
    );

  const connections = [
    ["left_shoulder", "left_hip"],
    ["left_hip", "left_knee"],
    ["left_knee", "left_ankle"],
    ["right_shoulder", "right_hip"],
    ["right_hip", "right_knee"],
    ["right_knee", "right_ankle"],
    ["left_shoulder", "right_shoulder"],
    ["left_hip", "right_hip"],
  ];

  const lines = connections.map(([aName, bName]) => {
    const a = getPoint(aName);
    const b = getPoint(bName);

    if (!a || !b) return "";

    return `
      <line
        x1="${a.x}" y1="${a.y}"
        x2="${b.x}" y2="${b.y}"
        stroke="#00E5FF"
        stroke-width="6"
        stroke-linecap="round"
      />
    `;
  });

  const landmarkNames = [
    "left_shoulder",
    "right_shoulder",
    "left_hip",
    "right_hip",
    "left_knee",
    "right_knee",
    "left_ankle",
    "right_ankle",
  ];

  const circles = landmarkNames.map((name) => {
    const point = getPoint(name);

    if (!point) return "";

    return `
      <circle
        cx="${point.x}"
        cy="${point.y}"
        r="10"
        fill="#00E5FF"
        stroke="white"
        stroke-width="2"
      />
    `;
  });

  // Barbell marker.
  let barbell = "";

  if (frame.barbell?.center) {
    const { x, y } = frame.barbell.center;

    barbell = `
      <circle
        cx="${x}" cy="${y}" r="16"
        fill="none"
        stroke="#FFD60A"
        stroke-width="6"
      />
      <circle
        cx="${x}" cy="${y}" r="4"
        fill="#FFD60A"
      />
      <text
        x="${x + 22}" y="${y - 15}"
        font-size="25"
        fill="#FFD60A"
        font-weight="bold"
      >BAR</text>
    `;
  }

  const repText = frame.repetition ? `REP ${frame.repetition}` : "SETUP / REST";

  // Prominent red warning only on suspicious frames.
  const warning = frame.barbell?.suspicious
    ? `
      <rect
        x="15" y="115" width="330" height="55"
        rx="10" fill="#FF3B30"
      />
      <text
        x="30" y="152"
        font-size="25"
        fill="white"
        font-weight="bold"
      >TRACKING REVIEW</text>
    `
    : "";

  return `
    <svg xmlns="http://www.w3.org/2000/svg"
      width="${width}" height="${height}">

      ${lines.join("")}
      ${circles.join("")}
      ${barbell}

      <rect
        x="15" y="15" width="360" height="85"
        rx="12" fill="#000000" opacity="0.8"
      />

      <text
        x="35" y="52"
        font-size="27"
        fill="white"
        font-weight="bold"
      >${repText}</text>

      <text
        x="35" y="83"
        font-size="20"
        fill="#FFD60A"
      >${frame.timestampSeconds.toFixed(1)} sec</text>

      ${warning}
    </svg>
  `;
}

export async function annotateVideo(
  videoPath,
  annotationPath,
  outputPath,
  width,
  height,
) {
  const annotationData = JSON.parse(await fs.readFile(annotationPath, "utf-8"));

  const overlayDirectory = path.join(path.dirname(annotationPath), "overlays");

  await fs.rm(overlayDirectory, {
    recursive: true,
    force: true,
  });

  await fs.mkdir(overlayDirectory, {
    recursive: true,
  });

  for (const frame of annotationData.frames) {
    const svg = createSvg(frame, width, height);

    await sharp(Buffer.from(svg))
      .png()
      .toFile(
        path.join(
          overlayDirectory,
          `overlay-${String(frame.frameIndex + 1).padStart(4, "0")}.png`,
        ),
      );
  }

  const filter = ["fps=10", "scale=960:-2", "format=rgba"].join(",");

  await execFileAsync("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoPath,
    "-framerate",
    "10",
    "-i",
    path.join(overlayDirectory, "overlay-%04d.png"),
    "-filter_complex",
    `[0:v]${filter}[base];[base][1:v]overlay=0:0:shortest=1[v]`,
    "-map",
    "[v]",
    "-map",
    "0:a?",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    "-y",
    outputPath,
  ]);
}
