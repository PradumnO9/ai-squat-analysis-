import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

async function prepareReference() {
  try {
    const videoDirectory = path.resolve(
      "processed",
      "1796385389813-back-squat-side-view",
    );

    const framesDirectory = path.join(videoDirectory, "frames");

    const referenceFrame = path.join(framesDirectory, "frame-0001.jpg");

    const outputPath = path.join(videoDirectory, "barbell-reference.jpg");

    await fs.access(referenceFrame);
    await fs.copyFile(referenceFrame, outputPath);

    const metadata = await sharp(outputPath).metadata();

    console.log("\nBARBELL REFERENCE FRAME");
    console.log("----------------------------");
    console.log("Image:", outputPath);
    console.log("Width:", metadata.width);
    console.log("Height:", metadata.height);
    console.log("Format:", metadata.format);
    console.log("\nOpen this image and identify the barbell region.");
  } catch (error) {
    console.error("Reference preparation failed:", error.message);
  }
}

prepareReference();
