import { useEffect, useRef, useState } from "react";

const API_URL = "http://localhost:5000";
const FRAME_WIDTH = 960;
const BOX_SIZE = 50;

type BarbellRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type UploadResponse = {
  success: boolean;
  message: string;
  video?: {
    originalName?: string;
  };
  processing?: {
    extractedFrames?: number;
    processedFrames?: number;
    detectedRepetitions?: number;
  };
  report?: SquatReport;
  annotatedVideo?: {
    filename?: string;
    relativePath?: string;
  };
};

type Finding = {
  criterionId?: string;
  criterion: string;
  status: string;
  measurementStatus?: string;
  measurementLabel?: string;
  timestampSeconds?: number;
  observed?: unknown;
  explanation?: string;
  feedback?: string;
  source?: {
    section?: string;
    page?: number;
  };
  uncertainty?: unknown;
};

type TrackingWarning = Record<string, unknown>;

type Repetition = {
  repetition: number;
  timing: {
    startSeconds?: number;
    bottomSeconds?: number;
    endSeconds?: number;
  };
  findings: Finding[];
  trackingWarnings: TrackingWarning[];
};

type SquatReport = {
  reportVersion?: string;
  generatedAt?: string;
  video: {
    totalFrames: number;
    analyzedFrames: number;
    failedFrames: number;
    framesPerSecond: number;
    durationSeconds: number;
  };
  summary: {
    repetitionsDetected: number;
    overallStatus: string;
    note?: string;
  };
  trackingQuality: {
    barbellTransitions: number;
    medianMovementPixels: number;
    suspiciousMovementCount: number;
    suspiciousMovements?: TrackingWarning[];
    note?: string;
  };
  barbellTracking: {
    totalFrames: number;
    trackedFrames: number;
    lowSimilarityFrames: number;
  };
  repetitions: Repetition[];
};

function formatTime(seconds?: number) {
  if (seconds === undefined || !Number.isFinite(seconds)) {
    return "N/A";
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = (seconds % 60).toFixed(1);

  return `${String(minutes).padStart(2, "0")}:${remainingSeconds.padStart(4, "0")}`;
}

function formatObserved(value: unknown): string {
  if (value === undefined || value === null) {
    return "Not available";
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return JSON.stringify(value, null, 2);
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

function statusClass(status: string) {
  if (status === "cannot_assess") return "status-cannot-assess";
  if (status === "pass") return "status-pass";
  if (status === "fail") return "status-fail";
  return "status-neutral";
}

function displayWarning(warning: TrackingWarning) {
  const timestamp = warning.timestampSeconds;

  if (typeof timestamp === "number") {
    return `Tracking review at ${formatTime(timestamp)}`;
  }

  if (typeof warning.message === "string") {
    return warning.message;
  }

  return "Unusual barbell movement flagged for review.";
}

function getMeasurementLabel(finding: any) {
  if (finding.measurementStatus === "measured") {
    return "Measurement available";
  }

  if (finding.measurementStatus === "estimated") {
    return "Estimate available";
  }

  if (finding.measurementStatus === "tracked") {
    return "Tracking available";
  }

  if (finding.measurementStatus === "unavailable") {
    return "Measurement unavailable";
  }

  return "Cannot assess";
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [region, setRegion] = useState<BarbellRegion | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<UploadResponse | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Create and clean up the local video preview URL.
  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Draw the selection rectangle on the canvas.
  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !frameReady) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    context.clearRect(0, 0, canvas.width, canvas.height);

    if (!region) return;

    context.fillStyle = "rgba(199, 243, 106, 0.18)";
    context.fillRect(region.x, region.y, region.width, region.height);

    context.strokeStyle = "#c7f36a";
    context.lineWidth = 4;

    context.strokeRect(region.x, region.y, region.width, region.height);

    context.fillStyle = "#c7f36a";
    context.font = "bold 24px Arial";

    context.fillText("BARBELL", region.x, Math.max(28, region.y - 12));
  }, [region, frameReady]);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;

    setFile(selectedFile);
    setRegion(null);
    setFrameReady(false);
    setResult(null);
    setError("");
    setStatus("");
  }

  function handleFrameLoaded(event: React.SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    const canvas = canvasRef.current;

    if (!canvas || !video.videoWidth || !video.videoHeight) {
      return;
    }

    // Match the backend's 960px width and even output height.
    const outputHeight =
      Math.round((FRAME_WIDTH * video.videoHeight) / video.videoWidth / 2) * 2;

    canvas.width = FRAME_WIDTH;
    canvas.height = outputHeight;

    setFrameReady(true);
  }

  // Click near the barbell to position a fixed 50x50 selection.
  function handleCanvasClick(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;

    if (!canvas || !frameReady || busy) return;

    const rect = canvas.getBoundingClientRect();

    const pointerX = ((event.clientX - rect.left) / rect.width) * canvas.width;

    const pointerY = ((event.clientY - rect.top) / rect.height) * canvas.height;

    const x = Math.max(
      0,
      Math.min(FRAME_WIDTH - BOX_SIZE, Math.round(pointerX - BOX_SIZE / 2)),
    );

    const y = Math.max(
      0,
      Math.min(canvas.height - BOX_SIZE, Math.round(pointerY - BOX_SIZE / 2)),
    );

    setRegion({
      x,
      y,
      width: BOX_SIZE,
      height: BOX_SIZE,
    });

    setError("");
  }

  async function handleUpload() {
    if (!file) {
      setError("Choose a squat video first.");
      return;
    }

    if (!region) {
      setError("Select the barbell on the video frame first.");
      return;
    }

    setBusy(true);
    setError("");
    setResult(null);
    setStatus("Uploading video and starting squat analysis...");

    try {
      const formData = new FormData();

      formData.append("video", file);
      formData.append("barbellRegion", JSON.stringify(region));

      const response = await fetch(`${API_URL}/api/videos`, {
        method: "POST",
        body: formData,
      });

      const data: UploadResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Squat analysis failed.");
      }

      setResult(data);
      setStatus("Squat analysis completed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  const annotatedVideoUrl = result?.annotatedVideo?.relativePath
    ? `${API_URL}/${result.annotatedVideo.relativePath.replace(/^\/+/, "")}`
    : "";

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand-mark">SA</div>
        <span>FORM / LAB</span>
        <span className="topbar-note">AI SQUAT ANALYZER</span>
      </header>

      <section className="hero">
        <p className="eyebrow">MOVEMENT ANALYSIS · EARLY ACCESS</p>

        <h1>
          Make every rep
          <br />
          <em>count.</em>
        </h1>

        <p className="intro">
          Upload a side-view barbell squat video. Review movement evidence
          against the supplied squat reference.
        </p>

        {/* STEP 01: VIDEO UPLOAD */}
        <div className="upload-card">
          <div className="upload-heading">
            <div>
              <p className="eyebrow">STEP 01</p>
              <h2>Upload your set</h2>
            </div>

            <span className="format-tag">MP4 · MOV · WEBM</span>
          </div>

          <label className="dropzone">
            <input
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              onChange={handleFileChange}
              disabled={busy}
            />

            <span className="upload-icon">↑</span>

            <strong>{file ? file.name : "Choose a video to upload"}</strong>

            <small>
              {file
                ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                : "Side view · Full body and bar visible · Max 250 MB"}
            </small>
          </label>
        </div>

        {/* STEP 02: BARBELL SELECTION */}
        {previewUrl && (
          <div className="upload-card">
            <div className="upload-heading">
              <div>
                <p className="eyebrow">STEP 02</p>
                <h2>Select the barbell</h2>
              </div>

              <span className="format-tag">50 × 50 PX</span>
            </div>

            <p className="section-description">
              Click near a clearly visible part of the barbell in the first
              frame. Position the selection box over it.
            </p>

            <div className="video-selection">
              <div className="video-stage">
                <video
                  ref={videoRef}
                  src={previewUrl}
                  muted
                  playsInline
                  preload="auto"
                  onLoadedData={handleFrameLoaded}
                />

                <canvas
                  ref={canvasRef}
                  className="selection-canvas"
                  onPointerDown={handleCanvasClick}
                />
              </div>
            </div>

            {!frameReady && (
              <p className="message">Loading first video frame...</p>
            )}

            {frameReady && (
              <p className={region ? "selection-success" : "selection-hint"}>
                {region
                  ? `Barbell region selected: x=${region.x}, y=${region.y}, 50 × 50 px`
                  : "Click on the barbell to position the selection box."}
              </p>
            )}

            {region && (
              <button
                className="secondary-button"
                onClick={() => setRegion(null)}
                disabled={busy}
              >
                Reset selection
                <span>↺</span>
              </button>
            )}
          </div>
        )}

        {/* STEP 03: ANALYSIS */}
        {file && (
          <div className="upload-card">
            <div className="upload-heading">
              <div>
                <p className="eyebrow">STEP 03</p>
                <h2>Analyze your squat</h2>
              </div>
            </div>

            <p className="section-description">
              Your video will be processed for pose landmarks, repetitions,
              barbell movement and technique evidence.
            </p>

            <button onClick={handleUpload} disabled={busy || !file || !region}>
              {busy ? "Analyzing video..." : "Start squat analysis"}
              <span>→</span>
            </button>

            {busy && (
              <p className="message">
                Processing may take a few minutes. Keep this page open.
              </p>
            )}

            {error && <p className="message error">{error}</p>}
            {status && <p className="message success">{status}</p>}
          </div>
        )}

        {/* STEP 04: RESULTS */}

        {/* STEP 04: RESULTS */}
        {result?.report && (
          <div className="upload-card results-card">
            {(() => {
              const report = result.report!;

              return (
                <>
                  <div className="upload-heading">
                    <div>
                      <p className="eyebrow">STEP 04</p>
                      <h2>Your squat analysis</h2>
                    </div>
                    <span className="format-tag">COMPLETED</span>
                  </div>

                  <p className="section-description">
                    {report.summary.note ||
                      "Review your detected repetitions and available movement evidence."}
                  </p>

                  {/* SUMMARY METRICS */}
                  <div className="dashboard-stats">
                    <div className="stat-card">
                      <span className="stat-value">
                        {report.summary.repetitionsDetected}
                      </span>
                      <span className="stat-label">REPS DETECTED</span>
                    </div>

                    <div className="stat-card">
                      <span className="stat-value">
                        {report.video.durationSeconds.toFixed(1)}s
                      </span>
                      <span className="stat-label">VIDEO DURATION</span>
                    </div>

                    <div className="stat-card">
                      <span className="stat-value">
                        {report.video.analyzedFrames}
                      </span>
                      <span className="stat-label">FRAMES ANALYZED</span>
                    </div>

                    <div className="stat-card">
                      <span className="stat-value">
                        {report.trackingQuality.suspiciousMovementCount}
                      </span>
                      <span className="stat-label">TRACKING REVIEW FLAGS</span>
                    </div>
                  </div>

                  {/* ANNOTATED VIDEO */}
                  {annotatedVideoUrl && (
                    <div className="result-video">
                      <div className="result-section-heading">
                        <div>
                          <p className="eyebrow">VIDEO EVIDENCE</p>
                          <h3>Annotated squat recording</h3>
                        </div>
                      </div>

                      <video src={annotatedVideoUrl} controls playsInline />
                    </div>
                  )}

                  {/* TECHNIQUE OVERVIEW */}
                  <div className="assessment-section">
                    <p className="eyebrow">TECHNIQUE REVIEW</p>
                    <h3>Assessment overview</h3>

                    <div className="assessment-grid">
                      {[
                        {
                          id: "squat_depth",
                          title: "Squat depth",
                          description:
                            "Hip position relative to the top of the patella.",
                        },
                        {
                          id: "torso_angle",
                          title: "Torso angle",
                          description: "Estimated shoulder-to-hip orientation.",
                        },
                        {
                          id: "bar_path",
                          title: "Bar path",
                          description:
                            "Barbell alignment relative to the midfoot.",
                        },
                      ].map((item) => {
                        const findings = report.repetitions.flatMap(
                          (rep) => rep.findings,
                        );

                        const matching = findings.filter(
                          (finding) =>
                            finding.criterionId === item.id ||
                            finding.criterion === item.id,
                        );

                        const measurementStatuses = [
                          ...new Set(
                            matching.map((finding) =>
                              getMeasurementLabel(finding),
                            ),
                          ),
                        ];

                        const displayStatus =
                          measurementStatuses.length === 0
                            ? "not_available"
                            : measurementStatuses.length === 1
                              ? measurementStatuses[0]
                              : "mixed";

                        return (
                          <div className="assessment-card" key={item.id}>
                            <div className="assessment-card-top">
                              <h4>{item.title}</h4>
                              <span
                                className={`status-pill ${statusClass(displayStatus)}`}
                              >
                                {displayStatus}
                              </span>
                            </div>

                            <p>{item.description}</p>

                            <small>
                              {matching.length} finding(s) across repetitions
                            </small>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* REP-BY-REP BREAKDOWN */}
                  <div className="rep-section">
                    <p className="eyebrow">DETAILED BREAKDOWN</p>
                    <h3>Repetition analysis</h3>

                    {report.repetitions.map((rep) => (
                      <details className="rep-card" key={rep.repetition}>
                        <summary>
                          <div className="rep-summary-title">
                            <strong>Repetition {rep.repetition}</strong>
                            <span>
                              Bottom: {formatTime(rep.timing.bottomSeconds)}
                            </span>
                          </div>
                          <span className="rep-expand">+</span>
                        </summary>

                        <div className="rep-timing">
                          <div>
                            <small>START</small>
                            <strong>
                              {formatTime(rep.timing.startSeconds)}
                            </strong>
                          </div>
                          <div>
                            <small>BOTTOM</small>
                            <strong>
                              {formatTime(rep.timing.bottomSeconds)}
                            </strong>
                          </div>
                          <div>
                            <small>END</small>
                            <strong>{formatTime(rep.timing.endSeconds)}</strong>
                          </div>
                        </div>

                        <div className="finding-list">
                          {rep.findings.map((finding, index) => (
                            <div
                              className="finding-card"
                              key={`${finding.criterionId || finding.criterion}-${index}`}
                            >
                              <div className="finding-heading">
                                <h4>
                                  {finding.criterion.replaceAll("_", " ")}
                                </h4>

                                <span
                                  className={`status-pill ${statusClass(finding.status)}`}
                                >
                                  {statusLabel(finding.status)}
                                </span>
                              </div>

                              <div className="finding-observed">
                                <small>OBSERVED MEASUREMENTS</small>

                                {finding.criterionId === "torso_angle" &&
                                  (finding.observed as any)
                                    ?.torsoAngleFromVerticalDegrees !==
                                    undefined && (
                                    <p>
                                      Torso angle:{" "}
                                      {
                                        (finding.observed as any)
                                          .torsoAngleFromVerticalDegrees
                                      }
                                      °
                                    </p>
                                  )}

                                {finding.criterionId === "squat_depth" &&
                                  (finding.observed as any)
                                    ?.hipToKneeJointVerticalDifferencePixels !==
                                    undefined && (
                                    <p>
                                      Hip-to-knee joint difference:{" "}
                                      {
                                        (finding.observed as any)
                                          .hipToKneeJointVerticalDifferencePixels
                                      }{" "}
                                      px
                                    </p>
                                  )}

                                {finding.criterionId === "bar_path" &&
                                  (finding.observed as any)
                                    ?.barbellPosition && (
                                    <p>
                                      Barbell position: X{" "}
                                      {
                                        (finding.observed as any)
                                          .barbellPosition.x
                                      }
                                      , Y{" "}
                                      {
                                        (finding.observed as any)
                                          .barbellPosition.y
                                      }
                                    </p>
                                  )}

                                {!finding.observed && (
                                  <p>Measurement unavailable.</p>
                                )}
                              </div>

                              {finding.explanation && (
                                <p className="finding-explanation">
                                  {finding.explanation}
                                </p>
                              )}

                              {finding.feedback && (
                                <div className="feedback-box">
                                  <small>FEEDBACK</small>
                                  <p>{finding.feedback}</p>
                                </div>
                              )}

                              {finding.source && (
                                <div className="source-reference">
                                  <small>
                                    REFERENCE:{" "}
                                    {finding.source.section ||
                                      "Squat reference"}
                                    {finding.source.page !== undefined &&
                                      ` · Page ${finding.source.page}`}
                                  </small>
                                </div>
                              )}

                              {finding.uncertainty !== undefined && (
                                <div className="uncertainty-note">
                                  <small>UNCERTAINTY / LIMITATION</small>
                                  <p>{formatObserved(finding.uncertainty)}</p>
                                </div>
                              )}

                              {finding.timestampSeconds !== undefined && (
                                <small className="finding-time">
                                  Evidence timestamp:{" "}
                                  {formatTime(finding.timestampSeconds)}
                                </small>
                              )}
                            </div>
                          ))}
                        </div>

                        {rep.trackingWarnings.length > 0 && (
                          <div className="tracking-warning-section">
                            <h4>
                              Tracking review ({rep.trackingWarnings.length})
                            </h4>

                            {rep.trackingWarnings.map((warning, index) => (
                              <p key={index}>{displayWarning(warning)}</p>
                            ))}
                          </div>
                        )}
                      </details>
                    ))}
                  </div>

                  {/* TRACKING QUALITY */}
                  <div className="tracking-section">
                    <p className="eyebrow">DATA QUALITY</p>
                    <h3>Barbell tracking quality</h3>

                    <div className="tracking-grid">
                      <div>
                        <strong>
                          {report.barbellTracking.trackedFrames}/
                          {report.barbellTracking.totalFrames}
                        </strong>
                        <small>FRAMES TRACKED</small>
                      </div>

                      <div>
                        <strong>
                          {report.barbellTracking.lowSimilarityFrames}
                        </strong>
                        <small>LOW-SIMILARITY FRAMES</small>
                      </div>

                      <div>
                        <strong>
                          {report.trackingQuality.medianMovementPixels.toFixed(
                            1,
                          )}{" "}
                          px
                        </strong>
                        <small>MEDIAN MOVEMENT</small>
                      </div>
                    </div>

                    {report.trackingQuality.note && (
                      <p className="section-description">
                        {report.trackingQuality.note}
                      </p>
                    )}
                  </div>

                  {/* RAW REPORT FOR DEBUGGING */}
                  <details className="raw-report">
                    <summary>View raw analysis data</summary>
                    <pre className="report-json">
                      {JSON.stringify(report, null, 2)}
                    </pre>
                  </details>
                </>
              );
            })()}
          </div>
        )}

        <p className="disclaimer">
          Technique review is based on estimated visual evidence. Some criteria
          cannot be assessed reliably from a side-view video. This tool is for
          technique review, not medical advice.
        </p>
      </section>
    </main>
  );
}
