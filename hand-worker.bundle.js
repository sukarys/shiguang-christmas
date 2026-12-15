// 拾光圣诞 · 手势识别 Worker（干净实现，通信协议与原混淆包一致）
// 主包消息：{type:'init'} 建模型；{frame,time} 推理
// 回传：{ready:true} / {result:{landmarks,worldLandmarks,handedness}} / {error:String}
// 用动态 import()，兼容经典 worker 与 module worker 两种构造方式。

const appRoot = self.location.href.replace(/\/[^/]*$/, '/');
const BUNDLE_URL = new URL('vendor/mediapipe/vision_bundle.js', appRoot).href;
const WASM_DIR = new URL('vendor/mediapipe/wasm/', appRoot).href;
const MODEL_URL = new URL('public/models/hand_landmarker.task', appRoot).href;

let FilesetResolver = null;
let HandLandmarker = null;
let handLandmarker = null;

async function ensureBundle() {
  if (!FilesetResolver || !HandLandmarker) {
    const mod = await import(BUNDLE_URL);
    FilesetResolver = mod.FilesetResolver;
    HandLandmarker = mod.HandLandmarker;
  }
}

async function createHandModel() {
  await ensureBundle();
  const vision = await FilesetResolver.forVisionTasks(WASM_DIR);
  const options = {
    baseOptions: { modelAssetPath: MODEL_URL },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.4,
    minHandPresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  };
  try {
    handLandmarker = await HandLandmarker.createFromOptions(vision, options);
  } catch (errGpu) {
    options.baseOptions.delegate = 'CPU';
    handLandmarker = await HandLandmarker.createFromOptions(vision, options);
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      await createHandModel();
      self.postMessage({ ready: true });
    } else {
      const { landmarks, worldLandmarks, handedness } =
        handLandmarker.detectForVideo(data.frame, data.time);
      self.postMessage({ result: { landmarks, worldLandmarks, handedness } });
    }
  } catch (err) {
    self.postMessage({ error: String((err && err.message) || err) });
  } finally {
    if (data.frame && typeof data.frame.close === 'function') {
      data.frame.close();
    }
  }
};
