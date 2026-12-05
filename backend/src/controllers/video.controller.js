import path from "node:path";
import sharp from "sharp";

import { getVideoMetadata, extractFrames } from "../services/videoProcessor.js";

import { processFrames } from "../services/processFrames.js";
import { detectRepetitions } from "../services/repDetector.js";
import { trackBarbell } from "../services/barbellTracker.js";
import { analyzeSquatDepth } from "../services/depthAnalyzer.js";
import { analyzeTorsoAngle } from "../services/torsoAnalyzer.js";
import { analyzeBarPath } from "../services/barPathAnalyzer.js";
import { validateBarbellTracking } from "../services/validateBarbellTracking.js";
import { mergeTrackingData } from "../services/mergeTrackingData.js";
import { generateSquatReport } from "../services/reportGenerator.js";
import { annotateVideo } from "../services/annotateVideo.js";

const FPS = 10;

export async function receiveVideo(req, res) {
  try {
    // 1. Validate uploaded video.
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a video.",
      });
    }

    // 2. Read barbell reference region from the frontend.
    let region;

    try {
      region =
        typeof req.body.barbellRegion === "string"
          ? JSON.parse(req.body.barbellRegion)
          : req.body.barbellRegion;
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid barbell reference region.",
      });
    }

    if (
      !region ||
      !Number.isFinite(region.x) ||
      !Number.isFinite(region.y) ||
      region.width !== 50 ||
      region.height !== 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid 50x50 barbell reference region.",
      });
    }

    const videoPath = req.file.path;
    const videoName = path.parse(req.file.filename).name;

    const videoDirectory = path.resolve("processed", videoName);
    const framesDirectory = path.join(videoDirectory, "frames");

    const skillPath = path.resolve("src", "skills", "squat_skill.json");

    // 3. Read video metadata.
    console.log("Step 1: Reading video metadata...");

    const metadata = await getVideoMetadata(videoPath);

    // 4. Extract video frames.
    console.log("Step 2: Extracting frames...");

    const frames = await extractFrames(videoPath, framesDirectory);

    if (!frames.length) {
      throw new Error("No frames were extracted from the video.");
    }

    // 5. Detect body landmarks.
    console.log("Step 3: Detecting poses...");

    const poseResult = await processFrames(framesDirectory, FPS);

    const poseResultsPath = poseResult.outputPath;

    // 6. Detect squat repetitions.
    console.log("Step 4: Detecting repetitions...");

    const repResult = await detectRepetitions(poseResultsPath);

    const repResultsPath = repResult.outputPath;

    // 7. Track the barbell using the user-selected region.
    console.log("Step 5: Tracking barbell...");

    console.time("BARBELL_TRACKING");

    const trackingResult = await trackBarbell(
      framesDirectory,
      { region },
      videoDirectory,
    );

    console.timeEnd("BARBELL_TRACKING");

    console.log("Barbell tracking completed:", trackingResult);

    // 8. Validate barbell tracking movements.
    console.log("Step 6: Validating barbell tracking...");

    validateBarbellTracking(videoDirectory);

    // 9. Analyze squat depth.
    console.log("Step 7: Analyzing squat depth...");

    await analyzeSquatDepth(poseResultsPath, repResultsPath, skillPath);

    // 10. Analyze torso angle.
    console.log("Step 8: Analyzing torso angle...");

    await analyzeTorsoAngle(poseResultsPath, repResultsPath, skillPath);

    // 11. Analyze bar path.
    console.log("Step 9: Analyzing bar path...");

    analyzeBarPath(videoDirectory);

    // 12. Merge pose and barbell tracking data.
    console.log("Step 10: Merging tracking data...");

    mergeTrackingData(videoDirectory);

    // 13. Generate structured squat report.
    console.log("Step 11: Generating squat report...");

    const report = generateSquatReport(videoDirectory);

    // 14. Get dimensions of extracted frames for annotation.
    const firstFramePath = path.join(framesDirectory, frames[0]);

    const frameMetadata = await sharp(firstFramePath).metadata();

    // 15. Generate annotated video.
    console.log("Step 12: Generating annotated video...");

    const annotationPath = path.join(videoDirectory, "annotation-data.json");

    const annotatedVideoPath = path.join(videoDirectory, "annotated-squat.mp4");

    await annotateVideo(
      videoPath,
      annotationPath,
      annotatedVideoPath,
      frameMetadata.width,
      frameMetadata.height,
    );

    console.log("All processing steps completed!");

    // 16. Return results.
    return res.status(200).json({
      success: true,
      message: "Squat analysis completed successfully.",

      video: {
        originalName: req.file.originalname,
        ...metadata,
      },

      processing: {
        extractedFrames: frames.length,
        processedFrames: poseResult.totalFrames,
        detectedRepetitions: repResult.totalRepetitions,
        sampleRate: `${FPS} frames per second`,
      },

      report,

      annotatedVideo: {
        filename: "annotated-squat.mp4",
        relativePath: `processed/${videoName}/annotated-squat.mp4`,
      },
    });
  } catch (error) {
    console.error("Squat processing error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to complete squat analysis.",
      error: error.message,
    });
  }
}
