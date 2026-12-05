import path from "node:path";
import sharp from "sharp";

import { annotateVideo } from "./services/annotateVideo.js";
import { getVideoMetadata } from "./services/videoProcessor.js";

async function testAnnotation() {
  const videoDirectory = path.resolve(
    "processed",
    "1796385389813-back-squat-side-view",
  );

  const videoPath = path.resolve(
    "uploads",
    "1796385389813-back-squat-side-view.mp4",
  );

  const annotationPath = path.join(videoDirectory, "annotation-data.json");

  const metadata = await getVideoMetadata(videoPath);

  // Read the actual dimensions of an extracted frame.
  const framePath = path.join(videoDirectory, "frames", "frame-0001.jpg");

  const frameMetadata = await sharp(framePath).metadata();

  console.log("Original video:", metadata.width, metadata.height);
  console.log(
    "Annotation dimensions:",
    frameMetadata.width,
    frameMetadata.height,
  );

  const outputPath = path.join(videoDirectory, "annotated-squat.mp4");

  await annotateVideo(
    videoPath,
    annotationPath,
    outputPath,
    frameMetadata.width,
    frameMetadata.height,
  );

  console.log("Annotated video generated!");
  console.log(outputPath);
}

testAnnotation().catch(console.error);
