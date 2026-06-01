import * as faceapi from 'face-api.js';

const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';

let modelsLoaded = false;

export const loadModels = async () => {
  if (modelsLoaded) return;
  
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]);
  
  modelsLoaded = true;
};

export const detectFaceDescriptor = async (input: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement): Promise<Float32Array | null> => {
  if (!modelsLoaded) await loadModels();
  
  const detection = await faceapi
    .detectSingleFace(
      input,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 320,
        scoreThreshold: 0.3,
      }),
    )
    .withFaceLandmarks()
    .withFaceDescriptor();
    
  return detection ? detection.descriptor : null;
};

export const detectAllDescriptors = async (input: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement) => {
  if (!modelsLoaded) await loadModels();
  
  const detections = await faceapi
    .detectAllFaces(
      input,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 320,
        scoreThreshold: 0.3,
      }),
    )
    .withFaceLandmarks()
    .withFaceDescriptors();
    
  return detections.map(d => ({
    descriptor: d.descriptor,
    box: d.detection.box
  }));
};

export const cosineSimilarity = (a: number[] | Float32Array, b: number[] | Float32Array): number => {
  if (a.length !== b.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

export const euclideanDistanceToSimilarity = (distance: number): number => {
  return Math.max(0, 1 - distance / 2);
};
