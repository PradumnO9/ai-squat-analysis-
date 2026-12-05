import fs from "node:fs";
import path from "node:path";

export function validateBarbellTracking(videoDirectory) {
  const filePath = path.join(videoDirectory, "barbell-tracking.json");

  const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));

  const results = data.results;

  const movements = [];

  for (let i = 1; i < results.length; i++) {
    const previous = results[i - 1];
    const current = results[i];

    if (previous.status !== "tracked" || current.status !== "tracked") {
      continue;
    }

    const dx = current.barbellCenter.x - previous.barbellCenter.x;

    const dy = current.barbellCenter.y - previous.barbellCenter.y;

    const distance = Math.sqrt(dx * dx + dy * dy);

    movements.push({
      frameIndex: current.frameIndex,
      timestampSeconds: current.timestampSeconds,
      dx,
      dy,
      distance,
    });
  }

  const distances = movements.map((item) => item.distance);

  const sorted = [...distances].sort((a, b) => a - b);

  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;

  const deviations = distances
    .map((value) => Math.abs(value - median))
    .sort((a, b) => a - b);

  const mad = deviations.length
    ? deviations[Math.floor(deviations.length / 2)]
    : 0;

  const outlierLimit = median + 3 * mad;

  const suspiciousMovements = movements.filter(
    (item) => item.distance > outlierLimit,
  );

  const output = {
    totalTransitions: movements.length,
    medianMovementPixels: Number(median.toFixed(2)),
    medianAbsoluteDeviation: Number(mad.toFixed(2)),
    outlierLimitPixels: Number(outlierLimit.toFixed(2)),
    suspiciousMovements,
    note: "Statistical outliers require review. They are not proof of tracking failure.",
  };

  const outputPath = path.join(videoDirectory, "barbell-validation.json");

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("BARBELL TRACKING VALIDATION");
  console.log("---------------------------");
  console.log(JSON.stringify(output, null, 2));

  return output;
}
