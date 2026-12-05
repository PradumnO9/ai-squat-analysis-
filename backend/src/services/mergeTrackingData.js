import fs from "node:fs";
import path from "node:path";

export function mergeTrackingData(videoDirectory) {
  const poseData = JSON.parse(
    fs.readFileSync(path.join(videoDirectory, "pose-results.json"), "utf-8"),
  );

  const barbellData = JSON.parse(
    fs.readFileSync(
      path.join(videoDirectory, "barbell-tracking.json"),
      "utf-8",
    ),
  );

  const repData = JSON.parse(
    fs.readFileSync(path.join(videoDirectory, "rep-results.json"), "utf-8"),
  );

  const validationData = JSON.parse(
    fs.readFileSync(
      path.join(videoDirectory, "barbell-validation.json"),
      "utf-8",
    ),
  );

  const suspiciousFrames = new Set(
    validationData.suspiciousMovements.map((item) => item.frameIndex),
  );

  const frames = poseData.frames.map((poseFrame) => {
    const barbellFrame = barbellData.results.find(
      (item) => item.frameIndex === poseFrame.frameIndex,
    );

    const activeRep = repData.repetitions.find(
      (rep) =>
        poseFrame.frameIndex >= rep.start.frameIndex &&
        poseFrame.frameIndex <= rep.end.frameIndex,
    );

    return {
      frameIndex: poseFrame.frameIndex,
      timestampSeconds: poseFrame.timestampSeconds,

      repetition: activeRep?.repetition ?? null,

      keypoints: poseFrame.keypoints,

      barbell: barbellFrame
        ? {
            center: barbellFrame.barbellCenter,
            similarity: barbellFrame.similarity,
            status: barbellFrame.status,
            suspicious: [...suspiciousFrames].some(
              (suspiciousFrame) =>
                Math.abs(poseFrame.frameIndex - suspiciousFrame) <= 3,
            ),
          }
        : null,
    };
  });

  const output = {
    totalFrames: frames.length,
    repetitions: repData.repetitions.length,
    frames,
  };

  const outputPath = path.join(videoDirectory, "annotation-data.json");

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("Annotation data generated!");
  console.log("Total frames:", frames.length);
  console.log("Repetitions:", repData.repetitions.length);
  console.log("Output:", outputPath);

  return output;
}
