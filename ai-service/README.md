# AI Service

FastAPI-based microservice for face recognition and attendance detection.

## Features

- Face detection and embedding generation using DeepFace or face_recognition library
- Cosine similarity matching against class embeddings
- Request caching and rate limiting
- Circuit breaker pattern for resilience

## Setup

```bash
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

The service will run on `http://localhost:8001` by default.

## API Endpoints

### POST /embed

Register a student's face embedding.

Request:
```json
{
  "student_id": "<string>",
  "face_image_b64": "<base64 jpeg>"
}
```

Response:
```json
{
  "embedding": [<128 floats>],
  "processing_ms": <int>
}
```

### POST /detect

Detect faces in a frame and match against class embeddings.

Request:
```json
{
  "class_id": "<string>",
  "frame_b64": "<base64 jpeg>",
  "embeddings": [
    { "student_id": "<string>", "embedding": [<128 floats>] }
  ],
  "confidence_threshold": 0.6
}
```

Response:
```json
{
  "matches": [
    { "student_id": "<string>", "confidence": <float> }
  ],
  "faces_detected": <int>,
  "processing_ms": <int>
}
```

## Configuration

Environment variables (all with defaults):

- `CONFIDENCE_THRESHOLD=0.60`
- `MAX_FACES_PER_FRAME=10`
- `MAX_CONCURRENT_DETECTIONS=4`
- `FRAME_MAX_BYTES=2097152`
- `AI_MODEL_NAME=VGG-Face`
- `BACKEND_BASE_URL=http://localhost:8080`
