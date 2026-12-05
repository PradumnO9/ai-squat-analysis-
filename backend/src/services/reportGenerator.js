import fs from "node:fs";
import path from "node:path";

function readJson(directory, filename) {
  const filePath = path.join(directory, filename);

  if (!fs.existsSync(filePath)) {
    throw new Error(`Required file not found: ${filename}`);
  }

  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

// Checks whether a value is a valid finite number.
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

// Determines whether a measurement is available.
// This does NOT determine whether the squat technique is correct.
function getDepthMeasurement(depth) {
  if (depth.measurementStatus) {
    return {
      measurementStatus: depth.measurementStatus,
      measurementLabel: depth.measurementLabel || "Measurement available",
    };
  }

  const difference = depth.observed?.hipToKneeJointVerticalDifferencePixels;

  if (isFiniteNumber(difference)) {
    return {
      measurementStatus: "estimated",
      measurementLabel: "Joint-position estimate available",
    };
  }

  return {
    measurementStatus: "unavailable",
    measurementLabel: "Measurement unavailable",
  };
}

function getTorsoMeasurement(torso) {
  if (torso.measurementStatus) {
    return {
      measurementStatus: torso.measurementStatus,
      measurementLabel: torso.measurementLabel || "Measurement available",
    };
  }

  const angle = torso.observed?.torsoAngleFromVerticalDegrees;

  if (isFiniteNumber(angle)) {
    return {
      measurementStatus: "measured",
      measurementLabel: "Torso angle measured",
    };
  }

  return {
    measurementStatus: "unavailable",
    measurementLabel: "Measurement unavailable",
  };
}

function getBarPathMeasurement(barPath) {
  if (barPath.measurementStatus) {
    return {
      measurementStatus: barPath.measurementStatus,
      measurementLabel: barPath.measurementLabel || "Measurement available",
    };
  }

  const position = barPath.barbellObservation;

  if (position && isFiniteNumber(position.x) && isFiniteNumber(position.y)) {
    return {
      measurementStatus: "tracked",
      measurementLabel: "Barbell tracking available",
    };
  }

  return {
    measurementStatus: "unavailable",
    measurementLabel: "Measurement unavailable",
  };
}

export function generateSquatReport(videoDirectory) {
  const repData = readJson(videoDirectory, "rep-results.json");
  const depthData = readJson(videoDirectory, "depth-results.json");
  const torsoData = readJson(videoDirectory, "torso-results.json");
  const barPathData = readJson(videoDirectory, "bar-path-analysis.json");
  const validationData = readJson(videoDirectory, "barbell-validation.json");
  const trackingData = readJson(videoDirectory, "barbell-tracking.json");
  const poseData = readJson(videoDirectory, "pose-results.json");

  const suspiciousMovements = validationData.suspiciousMovements || [];

  const repetitions = repData.repetitions.map((rep) => {
    const depth = depthData.assessments.find(
      (item) => item.repetition === rep.repetition,
    );

    const torso = torsoData.assessments.find(
      (item) => item.repetition === rep.repetition,
    );

    // Bar-path file uses "results", not "assessments".
    // Match it by timestamp because it does not contain a repetition number.
    // Bar-path file uses "results", not "assessments".
    // Ignore null or invalid entries before matching by timestamp.
    const validBarPathResults = (barPathData.results || []).filter(
      (item) => item && Number.isFinite(item.timestampSeconds),
    );

    let barPath = validBarPathResults.find(
      (item) =>
        Math.abs(item.timestampSeconds - rep.bottom.timestampSeconds) < 0.01,
    );

    // If no matching bar-path result exists, preserve the report
    // and explicitly mark this criterion as unavailable.
    if (!barPath) {
      barPath = {
        status: "cannot_assess",
        measurementStatus: "unavailable",
        measurementLabel: "Measurement unavailable",
        timestampSeconds: rep.bottom.timestampSeconds,
        barbellObservation: null,
        explanation:
          "A reliable barbell position was not available at this repetition's bottom position.",
        source: {
          section: "Bar path",
          page: 14,
        },
        limitations: [
          "Barbell tracking data was missing or unavailable at the bottom position.",
          "Bar path alignment could not be assessed reliably.",
        ],
      };
    }

    if (!depth || !torso || !barPath) {
      throw new Error(`Missing assessment for repetition ${rep.repetition}`);
    }

    const repWarnings = suspiciousMovements.filter(
      (movement) =>
        movement.frameIndex >= rep.start.frameIndex &&
        movement.frameIndex <= rep.end.frameIndex,
    );

    const depthMeasurement = getDepthMeasurement(depth);
    const torsoMeasurement = getTorsoMeasurement(torso);
    const barPathMeasurement = getBarPathMeasurement(barPath);

    return {
      repetition: rep.repetition,

      timing: {
        startSeconds: rep.start.timestampSeconds,
        bottomSeconds: rep.bottom.timestampSeconds,
        endSeconds: rep.end.timestampSeconds,
      },

      findings: [
        {
          criterionId: "squat_depth",
          criterion: depth.criterion,
          status: depth.status,

          ...depthMeasurement,

          timestampSeconds: depth.timestampSeconds,
          observed: depth.observed,
          explanation: depth.explanation,
          feedback: depth.feedback,
          source: depth.source,
          uncertainty: depth.uncertainty,
        },

        {
          criterionId: "torso_angle",
          criterion: torso.criterion,
          status: torso.status,

          ...torsoMeasurement,

          timestampSeconds: torso.timestampSeconds,
          observed: torso.observed,
          explanation: torso.explanation,
          feedback: torso.feedback,
          source: torso.source,
          uncertainty: torso.uncertainty,
        },

        {
          criterionId: "bar_path",
          criterion: "Bar path",
          status: barPath.status,

          ...barPathMeasurement,

          timestampSeconds: barPath.timestampSeconds,

          observed: {
            barbellPosition: barPath.barbellObservation,
          },

          explanation: barPath.explanation,

          feedback:
            "Record a clear side-view video with the feet and barbell fully visible so their alignment can be evaluated.",

          source: {
            document: "AI_Engineer_Hiring_Assignment.pdf",
            section: barPath.source.section,
            page: barPath.source.page,
          },

          uncertainty: barPath.limitations.join(" "),
        },
      ],

      trackingWarnings: repWarnings.map((warning) => ({
        timestampSeconds: warning.timestampSeconds,
        frameIndex: warning.frameIndex,
        movementPixels: Number(warning.distance.toFixed(2)),
        message:
          "Unusually large barbell tracking movement detected. Review this section of the annotated video.",
      })),
    };
  });

  const report = {
    reportVersion: "1.0.0",
    generatedAt: new Date().toISOString(),

    video: {
      totalFrames: poseData.totalFrames,
      analyzedFrames: poseData.detectedFrames,
      failedFrames: poseData.failedFrames,
      framesPerSecond: repData.fps,
      durationSeconds: Number((poseData.totalFrames / repData.fps).toFixed(2)),
    },

    summary: {
      repetitionsDetected: repData.totalRepetitions,
      overallStatus: "partial_assessment",
      note: "Some squat criteria cannot be assessed reliably from the available side-view landmarks. No unsupported pass/fail conclusions are made.",
    },

    trackingQuality: {
      barbellTransitions: validationData.totalTransitions,
      medianMovementPixels: validationData.medianMovementPixels,
      suspiciousMovementCount: suspiciousMovements.length,
      suspiciousMovements,
      note: validationData.note,
    },

    barbellTracking: {
      totalFrames: trackingData.results.length,
      trackedFrames: trackingData.results.filter(
        (item) => item.status === "tracked",
      ).length,
      lowSimilarityFrames: trackingData.results.filter(
        (item) => item.status !== "tracked",
      ).length,
    },

    repetitions,
  };

  const outputPath = path.join(videoDirectory, "squat-report.json");

  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));

  console.log("Squat report generated successfully!");
  console.log("Repetitions:", repetitions.length);
  console.log("Output:", outputPath);

  return report;
}
