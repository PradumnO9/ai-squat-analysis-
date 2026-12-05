import fs from "node:fs/promises";
import path from "node:path";

// Smooth the hip trajectory using a small moving average.
function smoothValues(values, windowSize = 3) {
  return values.map((_, index) => {
    const start = Math.max(0, index - Math.floor(windowSize / 2));
    const end = Math.min(values.length, index + Math.ceil(windowSize / 2));

    const window = values.slice(start, end);

    return window.reduce((sum, value) => sum + value, 0) / window.length;
  });
}

function percentile(values, percentage) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.floor((percentage / 100) * (sorted.length - 1));

  return sorted[index];
}

export async function detectRepetitions(poseResultsPath) {
  const raw = await fs.readFile(poseResultsPath, "utf-8");
  const data = JSON.parse(raw);

  // Select the highest-confidence usable hip in each frame.
  const measurements = data.frames.map((frame) => {
    const hips = frame.keypoints.filter(
      (point) =>
        (point.name === "left_hip" || point.name === "right_hip") &&
        point.quality === "usable",
    );

    const bestHip = hips.sort((a, b) => b.confidence - a.confidence)[0];

    return {
      frameIndex: frame.frameIndex,
      timestamp: frame.timestampSeconds,
      hipY: bestHip ? bestHip.y : null,
      confidence: bestHip ? bestHip.confidence : null,
      side: bestHip ? bestHip.name : null,
    };
  });

  // Do not silently interpolate missing hip measurements.
  const validMeasurements = measurements.filter((item) => item.hipY !== null);

  if (validMeasurements.length < data.fps * 2) {
    throw new Error(
      "Not enough reliable hip measurements to detect repetitions.",
    );
  }

  // Use only valid measurements for the initial motion analysis.
  // Keep their original frame indices and timestamps.
  const smoothed = smoothValues(
    validMeasurements.map((item) => item.hipY),
    3,
  );

  const baseline = percentile(smoothed, 10);
  const upperLevel = percentile(smoothed, 95);
  const movementRange = upperLevel - baseline;

  if (movementRange < 40) {
    return {
      totalRepetitions: 0,
      message: "Insufficient vertical hip movement detected.",
      repetitions: [],
    };
  }

  // These values are configurable motion-detection heuristics.
  const movementThreshold = baseline + movementRange * 0.25;
  const minimumPeakHeight = baseline + movementRange * 0.45;
  const minimumPeakDistance = data.fps;

  // Find local maxima: the hip's lowest image position.
  const candidates = [];

  for (let i = 1; i < smoothed.length - 1; i++) {
    const current = smoothed[i];

    const isLocalMaximum =
      current >= smoothed[i - 1] && current >= smoothed[i + 1];

    if (isLocalMaximum && current >= minimumPeakHeight) {
      candidates.push({
        position: i,
        hipY: current,
      });
    }
  }

  // Keep the strongest peak when candidates are too close.
  const peaks = [];

  for (const candidate of candidates) {
    const previous = peaks[peaks.length - 1];

    if (
      previous &&
      candidate.position - previous.position < minimumPeakDistance
    ) {
      if (candidate.hipY > previous.hipY) {
        peaks[peaks.length - 1] = candidate;
      }
    } else {
      peaks.push(candidate);
    }
  }

  const repetitions = [];

  for (const peak of peaks) {
    // Find the beginning of descent.
    let start = peak.position;

    while (start > 0 && smoothed[start] > movementThreshold) {
      start--;
    }

    // Find the end of ascent.
    let end = peak.position;

    while (end < smoothed.length - 1 && smoothed[end] > movementThreshold) {
      end++;
    }

    const bottomMeasurement = validMeasurements[peak.position];

    repetitions.push({
      repetition: repetitions.length + 1,

      start: {
        frameIndex: validMeasurements[start].frameIndex,
        timestampSeconds: validMeasurements[start].timestamp,
      },

      bottom: {
        frameIndex: bottomMeasurement.frameIndex,
        timestampSeconds: bottomMeasurement.timestamp,
        hipY: Number(bottomMeasurement.hipY.toFixed(2)),
        confidence: bottomMeasurement.confidence,
        side: bottomMeasurement.side,
      },

      end: {
        frameIndex: validMeasurements[end].frameIndex,
        timestampSeconds: validMeasurements[end].timestamp,
      },
    });
  }

  const result = {
    totalRepetitions: repetitions.length,
    fps: data.fps,
    baselineHipY: Number(baseline.toFixed(2)),
    movementRangePixels: Number(movementRange.toFixed(2)),
    movementThresholdHipY: Number(movementThreshold.toFixed(2)),
    repetitions,
  };

  const outputPath = path.join(
    path.dirname(poseResultsPath),
    "rep-results.json",
  );

  await fs.writeFile(outputPath, JSON.stringify(result, null, 2), "utf-8");

  return {
    outputPath,
    ...result,
  };
}
