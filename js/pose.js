// 2D point array -> its 3D (world) points from the same detection
export const worldOf = new WeakMap();
// MediaPipe Pose Landmarker wrapper (vendored, runs fully on the phone).
import { PoseLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs';

export const MODELS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};

let filesetPromise = null;

export async function createPose(model = 'lite') {
  filesetPromise ||= FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
  const fileset = await filesetPromise;
  const opts = delegate => ({
    baseOptions: { modelAssetPath: MODELS[model] || MODELS.lite, delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  let lmk, delegate = 'GPU';
  try { lmk = await PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
  catch (e) { console.warn('GPU delegate failed, using CPU', e); delegate = 'CPU'; lmk = await PoseLandmarker.createFromOptions(fileset, opts('CPU')); }
  let lastTs = 0;
  const stats = { delegate, model, calls: 0, found: 0, errors: 0, lastError: '', ms: 0 };
  return {
    stats,
    // returns flat array [x,y,vis]*33 or null
    detect(source, tMs) {
      const ts = Math.max(lastTs + 1, Math.round(tMs));
      lastTs = ts;
      let r;
      const t0 = performance.now();
      stats.calls++;
      try { r = lmk.detectForVideo(source, ts); } catch (e) { stats.errors++; stats.lastError = String(e && e.message || e).slice(0, 200); return null; }
      stats.ms = stats.ms * 0.9 + (performance.now() - t0) * 0.1;
      const p = r && r.landmarks && r.landmarks[0];
      if (!p) return null;
      stats.found++;
      const lm = new Array(99);
      for (let i = 0; i < 33; i++) {
        lm[i * 3] = Math.round(p[i].x * 10000) / 10000;
        lm[i * 3 + 1] = Math.round(p[i].y * 10000) / 10000;
        lm[i * 3 + 2] = Math.round((p[i].visibility ?? 1) * 100) / 100;
      }
      // 3D points in metres (origin between the hips, camera axes): kept beside the 2D points
      const wp = r.worldLandmarks && r.worldLandmarks[0];
      if (wp) { const w = new Array(99); for (let i = 0; i < 33; i++) { w[i * 3] = Math.round(wp[i].x * 1000) / 1000; w[i * 3 + 1] = Math.round(wp[i].y * 1000) / 1000; w[i * 3 + 2] = Math.round(wp[i].z * 1000) / 1000; } worldOf.set(lm, w); }
      return lm;
    },
    close() { try { lmk.close(); } catch {} },
  };
}
