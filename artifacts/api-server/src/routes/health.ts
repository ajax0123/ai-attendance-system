import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({
    status: "ok",
    aiModelVersion: "face-api.js@tinyFaceDetector+faceLandmark68+faceRecognitionNet",
  });
  res.json(data);
});

export default router;
