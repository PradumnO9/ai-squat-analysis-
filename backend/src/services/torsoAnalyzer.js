import fs from "node:fs/promises";
import path from "node:path";

function getLandmark(keypoints, name) {
  return (
    keypoints
      .filter((point) => point.name === name && point.quality === "usable")
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null
  );
}

function calculateTorsoAngle(shoulder, hip) {
  const horizontalDifference = shoulder.x - hip.x;
  const verticalDifference = shoulder.y - hip.y;

  // Angle relative to the vertical axis.
  const angleRadians = Math.atan2(
    Math.abs(horizontalDifference),
    Math.abs(verticalDifference),
  );

  return Number(((angleRadians * 180) / Math.PI).toFixed(2));
}

export async function analyzeTorsoAngle(
  poseResultsPath,
  repResultsPath,
  skillPath,
) {
  const [poseRaw, repRaw, skillRaw] = await Promise.all([
    fs.readFile(poseResultsPath, "utf-8"),
    fs.readFile(repResultsPath, "utf-8"),
    fs.readFile(skillPath, "utf-8"),
  ]);

  const poseData = JSON.parse(poseRaw);
  const repData = JSON.parse(repRaw);
  const skill = JSON.parse(skillRaw);

  const criterion = skill.criteria.find((item) => item.id === "torso_angle");

  if (!criterion) {
    throw new Error("Torso angle criterion not found in squat skill.");
  }

  const assessments = repData.repetitions.map((rep) => {
    const frame = poseData.frames.find(
      (item) => item.frameIndex === rep.bottom.frameIndex,
    );

    if (!frame || !frame.detected) {
      return {
        repetition: rep.repetition,
        criterion: "Torso angle",
        status: "cannot_assess",
        timestampSeconds: rep.bottom.timestampSeconds,
        explanation:
          "No usable person detection was available at the bottom position.",
        uncertainty: "High: required frame or person detection is unavailable.",
      };
    }

    const candidates = ["left", "right"]
      .map((side) => {
        const shoulder = getLandmark(frame.keypoints, `${side}_shoulder`);

        const hip = getLandmark(frame.keypoints, `${side}_hip`);

        if (!shoulder || !hip) return null;

        return {
          side,
          shoulder,
          hip,
          confidence: Math.min(shoulder.confidence, hip.confidence),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.confidence - a.confidence);

    const selected = candidates[0];

    if (!selected) {
      return {
        repetition: rep.repetition,
        criterion: "Torso angle",
        status: "cannot_assess",
        timestampSeconds: rep.bottom.timestampSeconds,
        explanation:
          "A usable shoulder and hip landmark pair could not be detected.",
        uncertainty: "High: required landmarks are unavailable or unreliable.",
      };
    }

    const angle = calculateTorsoAngle(selected.shoulder, selected.hip);

    return {
      repetition: rep.repetition,
      criterion: "Torso angle",
      status: "cannot_assess",
      measurementStatus: "measured",
      measurementLabel: "Torso angle measured",
      timestampSeconds: rep.bottom.timestampSeconds,

      observed: {
        side: selected.side,
        torsoAngleFromVerticalDegrees: angle,
        shoulder: {
          x: selected.shoulder.x,
          y: selected.shoulder.y,
          confidence: selected.shoulder.confidence,
        },
        hip: {
          x: selected.hip.x,
          y: selected.hip.y,
          confidence: selected.hip.confidence,
        },
      },

      explanation: `The estimated torso angle relative to vertical is ${angle} degrees. This measurement is available, but it does not independently establish correct or incorrect squat technique. The reference does not specify a universal acceptable torso-angle threshold.`,

      feedback:
        "Review the torso position alongside the bar position and balance. This measurement alone does not establish whether the technique meets the reference standard.",

      uncertainty:
        "Moderate to high: the angle depends on camera alignment and estimated shoulder and hip landmarks.",

      source: {
        document: skill.source.document,
        section: criterion.source.section,
        page: criterion.source.page,
      },
    };
  });

  const result = {
    criterionId: "torso_angle",
    criterion: "Torso angle",
    totalRepetitions: assessments.length,
    assessments,
  };

  const outputPath = path.join(
    path.dirname(repResultsPath),
    "torso-results.json",
  );

  await fs.writeFile(outputPath, JSON.stringify(result, null, 2), "utf-8");

  return {
    outputPath,
    ...result,
  };
}
