import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const process = spawn(command, args, { windowsHide: true });

    let stdout = "";
    let stderr = "";

    process.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    process.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    process.on("error", reject);

    process.on("close", (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `${command} exited with code ${code}`));
      }
    });
  });
}

export async function getVideoMetadata(videoPath) {
  const output = await runCommand("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration:stream=codec_name,width,height,r_frame_rate",
    "-of",
    "json",
    videoPath,
  ]);

  const data = JSON.parse(output);
  const videoStream = data.streams?.find(
    (stream) => stream.width && stream.height,
  );

  if (!videoStream) {
    throw new Error("No valid video stream found.");
  }

  return {
    durationSeconds: Number(data.format?.duration),
    width: videoStream.width,
    height: videoStream.height,
    frameRate: videoStream.r_frame_rate,
    codec: videoStream.codec_name,
  };
}

export async function extractFrames(videoPath, outputDirectory) {
  await fs.mkdir(outputDirectory, { recursive: true });

  await runCommand("ffmpeg", [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoPath,
    "-vf",
    "fps=10,scale=960:-2",
    "-q:v",
    "2",
    "-y",
    path.join(outputDirectory, "frame-%04d.jpg"),
  ]);

  const files = await fs.readdir(outputDirectory);

  return files.filter((file) => file.endsWith(".jpg")).sort();
}
