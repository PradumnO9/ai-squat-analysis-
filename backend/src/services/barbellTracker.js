import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const TEMPLATE_SIZE = 12;
const SEARCH_RADIUS = 90;
const SEARCH_STEP = 3;

// Extract a grayscale image region.
async function getGrayRegion(imagePath, region) {
  const { data, info } = await sharp(imagePath)
    .extract(region)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data, width: info.width, height: info.height };
}

// Create a small template from the manually selected region.

async function createTemplate(imagePath, region) {
  const { data } = await sharp(imagePath)
    .extract({
      left: region.x,
      top: region.y,
      width: region.width,
      height: region.height,
    })
    .greyscale()
    .resize(TEMPLATE_SIZE, TEMPLATE_SIZE)
    .raw()
    .toBuffer({ resolveWithObject: true });

  return data;
}

// Compare the template against a candidate image position.
function calculateSimilarity(
  searchData,
  searchWidth,
  localX,
  localY,
  template,
) {
  let totalDifference = 0;
  let samples = 0;

  for (let ty = 0; ty < TEMPLATE_SIZE; ty++) {
    for (let tx = 0; tx < TEMPLATE_SIZE; tx++) {
      const sampleX = Math.round((tx / TEMPLATE_SIZE) * 50);
      const sampleY = Math.round((ty / TEMPLATE_SIZE) * 50);

      const imageIndex = (localY + sampleY) * searchWidth + (localX + sampleX);

      const templateIndex = ty * TEMPLATE_SIZE + tx;

      totalDifference += Math.abs(
        searchData[imageIndex] - template[templateIndex],
      );

      samples++;
    }
  }

  const meanDifference = totalDifference / samples;

  return Number((1 - meanDifference / 255).toFixed(4));
}

export async function trackBarbell(
  framesDirectory,
  referenceConfig,
  outputDirectory,
) {
  const files = (await fs.readdir(framesDirectory))
    .filter((file) => /^frame-\d+\.jpg$/i.test(file))
    .sort();

  if (!files.length) {
    throw new Error("No extracted frames found.");
  }

  const referencePath = path.join(framesDirectory, files[0]);

  const metadata = await sharp(referencePath).metadata();

  const { width, height } = metadata;
  const {
    x,
    y,
    width: regionWidth,
    height: regionHeight,
  } = referenceConfig.region;

  if (
    x < 0 ||
    y < 0 ||
    regionWidth !== 50 ||
    regionHeight !== 50 ||
    x + regionWidth > width ||
    y + regionHeight > height
  ) {
    throw new Error(
      "Invalid reference region. This version expects a 50x50 region inside the frame.",
    );
  }

  const template = await createTemplate(referencePath, referenceConfig.region);

  let previousX = x;
  let previousY = y;

  const results = [];

  for (let index = 0; index < files.length; index++) {
    const framePath = path.join(framesDirectory, files[index]);

    const minX = Math.max(0, Math.floor(previousX - SEARCH_RADIUS));

    const minY = Math.max(0, Math.floor(previousY - SEARCH_RADIUS));

    const maxX = Math.min(
      width - regionWidth,
      Math.ceil(previousX + SEARCH_RADIUS),
    );

    const maxY = Math.min(
      height - regionHeight,
      Math.ceil(previousY + SEARCH_RADIUS),
    );

    const searchRegion = {
      left: minX,
      top: minY,
      width: maxX - minX + regionWidth,
      height: maxY - minY + regionHeight,
    };

    const searchImage = await getGrayRegion(framePath, searchRegion);

    let bestMatch = {
      x: previousX,
      y: previousY,
      similarity: -1,
    };

    for (let candidateY = minY; candidateY <= maxY; candidateY += SEARCH_STEP) {
      for (
        let candidateX = minX;
        candidateX <= maxX;
        candidateX += SEARCH_STEP
      ) {
        const similarity = calculateSimilarity(
          searchImage.data,
          searchImage.width,
          candidateX - minX,
          candidateY - minY,
          template,
        );

        if (similarity > bestMatch.similarity) {
          bestMatch = {
            x: candidateX,
            y: candidateY,
            similarity,
          };
        }
      }
    }

    // Similarity below this value is flagged for review.
    const trackingStatus =
      bestMatch.similarity >= 0.7 ? "tracked" : "low_similarity";

    if (trackingStatus === "tracked") {
      previousX = bestMatch.x;
      previousY = bestMatch.y;
    }

    results.push({
      frameIndex: index,
      timestampSeconds: Number((index / 10).toFixed(2)),
      barbellCenter: {
        x: Number((bestMatch.x + regionWidth / 2).toFixed(2)),
        y: Number((bestMatch.y + regionHeight / 2).toFixed(2)),
      },
      region: {
        x: bestMatch.x,
        y: bestMatch.y,
        width: regionWidth,
        height: regionHeight,
      },
      similarity: bestMatch.similarity,
      status: trackingStatus,
    });

    if ((index + 1) % 10 === 0) {
      console.log(`Barbell tracking: ${index + 1}/${files.length} frames`);
    }
  }

  await fs.mkdir(outputDirectory, { recursive: true });

  const outputPath = path.join(outputDirectory, "barbell-tracking.json");

  const result = {
    totalFrames: results.length,
    trackedFrames: results.filter((item) => item.status === "tracked").length,
    lowSimilarityFrames: results.filter(
      (item) => item.status === "low_similarity",
    ).length,
    referenceRegion: referenceConfig.region,
    results,
  };

  await fs.writeFile(outputPath, JSON.stringify(result, null, 2), "utf-8");

  return {
    outputPath,
    ...result,
  };
}
