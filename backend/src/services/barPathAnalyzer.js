import fs from "node:fs";
import path from "node:path";

export function analyzeBarPath(videoDirectory) {
  const barbellData = JSON.parse(
    fs.readFileSync(
      path.join(videoDirectory, "barbell-tracking.json"),
      "utf-8",
    ),
  );

  const repData = JSON.parse(
    fs.readFileSync(path.join(videoDirectory, "rep-results.json"), "utf-8"),
  );

  const skill = JSON.parse(
    fs.readFileSync(path.resolve("src/skills/squat_skill.json"), "utf-8"),
  );

  const criterion = skill.criteria.find((item) => item.id === "bar_path");

  const results = repData.repetitions.map((rep) => {
    const barbell = barbellData.results.find(
      (frame) => frame.frameIndex === rep.bottom.frameIndex,
    );

    const trackingReliable = barbell && barbell.status === "tracked";

    return {
      repetition: rep.repetition,
      timestampSeconds: rep.bottom.timestampSeconds,

      criterion: "bar_path",

      // Technique judgment remains unassessed.
      status: "cannot_assess",

      // Tracking measurement is reported separately.
      measurementStatus: trackingReliable ? "tracked" : "unavailable",

      measurementLabel: trackingReliable
        ? "Barbell position tracked"
        : "Barbell position unavailable",

      barbellObservation: trackingReliable ? barbell.barbellCenter : null,

      observed: trackingReliable
        ? {
            barbellPosition: {
              x: barbell.barbellCenter.x,
              y: barbell.barbellCenter.y,
            },
          }
        : null,

      explanation: trackingReliable
        ? "The barbell position was successfully tracked at the bottom position. However, reliable midfoot landmarks are unavailable, so bar-over-midfoot alignment cannot be assessed."
        : "Reliable barbell tracking was unavailable at the bottom position.",

      source: {
        section: criterion.source.section,
        page: criterion.source.page,
      },

      uncertainty: trackingReliable
        ? "Barbell position is tracked, but its alignment with the midfoot cannot be established reliably."
        : "Barbell position could not be reliably tracked at this frame.",

      limitations: [
        "Heel and foot-index landmarks are not reliably available.",
        "Bar-over-midfoot alignment cannot be established.",
      ],
    };
  });

  const output = {
    criterion: "bar_path",
    totalRepetitions: results.length,
    results,
  };

  const outputPath = path.join(videoDirectory, "bar-path-analysis.json");

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("Bar-path analysis completed!");
  console.log(JSON.stringify(output, null, 2));

  return output;
}
