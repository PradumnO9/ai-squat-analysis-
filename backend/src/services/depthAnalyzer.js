import fs from "node:fs/promises";
import path from "node:path";

function getLandmark(keypoints, name) {
  return (
    keypoints
      .filter((point) => point.name === name && point.quality === "usable")
      .sort((a, b) => b.confidence - a.confidence)[0] ?? null
  );
}

export async function analyzeSquatDepth(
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

  const criterion = skill.criteria.find((item) => item.id === "squat_depth");

  if (!criterion) {
    throw new Error("Squat depth criterion missing from skill.");
  }

  const assessments = repData.repetitions.map((rep) => {
    const frame = poseData.frames.find(
      (item) => item.frameIndex === rep.bottom.frameIndex,
    );

    if (!frame || !frame.detected) {
      return {
        repetition: rep.repetition,
        criterion: criterion.name,
        status: "cannot_assess",
        timestampSeconds: rep.bottom.timestampSeconds,
        explanation:
          "No usable pose was detected at the candidate bottom frame.",
      };
    }

    // Use the same side for hip and knee where possible.
    const sides = ["left", "right"];

    const candidates = sides
      .map((side) => {
        const hip = getLandmark(frame.keypoints, `${side}_hip`);
        const knee = getLandmark(frame.keypoints, `${side}_knee`);

        if (!hip || !knee) return null;

        return {
          side,
          hip,
          knee,
          combinedConfidence: Math.min(hip.confidence, knee.confidence),
        };
      })
      .filter(Boolean);

    candidates.sort((a, b) => b.combinedConfidence - a.combinedConfidence);

    const selected = candidates[0];

    if (!selected) {
      return {
        repetition: rep.repetition,
        criterion: criterion.name,
        status: "cannot_assess",
        timestampSeconds: rep.bottom.timestampSeconds,
        explanation:
          "Hip and knee landmarks were not both reliable on the same side.",
      };
    }

    // Image coordinates increase from top to bottom.
    // This is only a comparison of estimated joint centers.
    const proxyVerticalDifference = Number(
      (selected.hip.y - selected.knee.y).toFixed(2),
    );

    return {
      repetition: rep.repetition,
      criterion: criterion.name,
      status: "cannot_assess",
      measurementStatus: "estimated",
      measurementLabel: "Joint-position estimate available",

      observed: {
        side: selected.side,

        estimatedHipJoint: {
          x: selected.hip.x,
          y: selected.hip.y,
          confidence: selected.hip.confidence,
        },

        estimatedKneeJoint: {
          x: selected.knee.x,
          y: selected.knee.y,
          confidence: selected.knee.confidence,
        },

        hipToKneeJointVerticalDifferencePixels: proxyVerticalDifference,

        interpretation:
          proxyVerticalDifference < 0
            ? "Estimated hip joint is above the estimated knee joint."
            : proxyVerticalDifference > 0
              ? "Estimated hip joint is below the estimated knee joint."
              : "Estimated hip and knee joints are at approximately the same vertical level.",
      },
      explanation:
        "The reference compares the hip with the top of the patella. " +
        "The available pose model provides an estimated knee-joint center, " +
        "not the top of the patella. Therefore the required anatomical " +
        "comparison cannot be established from these landmarks alone.",
      feedback:
        "Record a clear side-view video with the hip and kneecap visible. " +
        "No depth pass or fail conclusion is made for this repetition.",
      source: {
        document: skill.source.document,
        section: criterion.source.section,
        page: criterion.source.page,
        figure: criterion.source.figure,
      },
      uncertainty: "High: patella top is not directly detected.",
    };
  });

  const result = {
    criterionId: criterion.id,
    criterion: criterion.name,
    totalRepetitions: assessments.length,
    assessments,
  };

  const outputPath = path.join(
    path.dirname(repResultsPath),
    "depth-results.json",
  );

  await fs.writeFile(outputPath, JSON.stringify(result, null, 2), "utf-8");

  return {
    outputPath,
    ...result,
  };
}
