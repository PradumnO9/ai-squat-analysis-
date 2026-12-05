import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-cpu";
import * as poseDetection from "@tensorflow-models/pose-detection";
import sharp from "sharp";

let detectorPromise = null;

// Initialize MoveNet only once
async function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      await tf.setBackend("cpu");
      await tf.ready();

      const detector = await poseDetection.createDetector(
        poseDetection.SupportedModels.MoveNet,
        {
          modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
        },
      );

      return detector;
    })();
  }

  return detectorPromise;
}

// Detect body landmarks in one image
export async function detectPose(imagePath) {
  const detector = await getDetector();

  // Decode JPEG image
  const { data, info } = await sharp(imagePath)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Convert image pixels into a TensorFlow tensor
  const imageTensor = tf.tensor3d(
    new Uint8Array(data),
    [info.height, info.width, info.channels],
    "int32",
  );

  try {
    const poses = await detector.estimatePoses(imageTensor, {
      maxPoses: 1,
      flipHorizontal: false,
    });

    if (!poses.length) {
      return {
        detected: false,
        message: "No person detected.",
        keypoints: [],
      };
    }

    return {
      detected: true,
      keypoints: poses[0].keypoints.map((point) => ({
        name: point.name,
        x: Number(point.x.toFixed(2)),
        y: Number(point.y.toFixed(2)),
        confidence: Number(point.score.toFixed(3)),
      })),
    };
  } finally {
    imageTensor.dispose();
  }
}
