# Running the Integrated KYC System

## Quick Start

All servers are now running and integrated! Access the application at:

**http://localhost:3000**

## What's Integrated

Your KYC system now includes:
1. **Basic KYC Flow** (Backend API - Port 5001)
2. **PAN Card OCR** (Face Recognition API - Port 5002)
3. **Face Verification** (Face Recognition API - Port 5002)
4. **Liveness Detection** (Liveness API - Port 5003)
5. **React Frontend** (Port 3000)

## Server Status

Check if all servers are running:
```bash
cd "/path/to/your/clone/KYC 2"
./check_status.sh
```

Or check manually:
```bash
lsof -ti:3000,5001,5002,5003
```

## Starting All Servers

If you need to restart all servers:

```bash
cd "/path/to/your/clone/KYC 2"
./START_INTEGRATED_KYC.sh
```

This will start:
- Backend API on port 5001
- Face Recognition + OCR on port 5002
- Liveness Detection on port 5003
- React Frontend on port 3000

## API Endpoints

### Backend API (Port 5001)
- `GET /api/health` - Health check
- `POST /api/kyc` - Submit KYC data
- `GET /api/kyc` - Get all KYC submissions
- `POST /api/send-otp` - Send OTP
- `POST /api/verify-otp` - Verify OTP
- `POST /api/kyc/:id/video-kyc` - Complete video KYC

### Face Recognition API (Port 5002)
- `GET /api/face-recognition/health` - Health check
- `POST /api/face-recognition/start-session` - Start verification
- `POST /api/face-recognition/capture-pan` - Capture & OCR PAN card
- `POST /api/face-recognition/capture-reference` - Capture reference photo
- `POST /api/face-recognition/verify-face` - Verify face matches
- `POST /api/face-recognition/complete-session` - Complete verification

### Liveness API (Port 5003)
- `GET /api/liveness/health` - Health check
- `POST /api/liveness/start-session` - Start liveness test
- `POST /api/liveness/check` - Check liveness

## Features

### 1. PAN Card OCR
- Automatic PAN card detection
- OCR extraction of PAN number, name, DOB
- Photo extraction from PAN card
- EasyOCR-based text recognition

### 2. Face Verification
- DeepFace-based face recognition
- VGG-Face model for matching
- Compare live photos against PAN photo
- Multiple verification checks

### 3. Liveness Detection
- Anti-spoofing challenges
- Blink detection
- Emotion detection
- Head movement detection
- Challenge-based verification

## Testing the Flow

1. Open http://localhost:3000
2. Complete basic details (Name, DOB, PAN, Phone)
3. Verify OTP (check terminal logs for OTP)
4. Accept consent
5. **Capture PAN card** - System will OCR and extract details
6. **Face verification** - Compare live photo with PAN photo
7. **Liveness test** - Complete challenges (blink, smile, etc.)
8. View results

## Troubleshooting

### Server not starting
Check logs:
```bash
tail -f /tmp/kyc_*.log
```

### Port already in use
Kill existing servers:
```bash
lsof -ti:3000,5001,5002,5003 | xargs kill -9
```

### Python environment issues
Make sure ocr_env is activated:
```bash
conda activate ocr_env
conda env list | grep ocr_env
```

### Dependencies missing
Face Recognition and Liveness use the ocr_env environment:
```bash
conda activate ocr_env
pip install tensorflow flask flask-cors deepface easyocr imutils cv2 numpy
```

## Log Files

All servers write logs to `/tmp/`:
- `/tmp/kyc_backend.log` - Backend server logs
- `/tmp/kyc_face.log` - Face recognition logs
- `/tmp/kyc_liveness.log` - Liveness detection logs
- `/tmp/kyc_frontend.log` - Frontend build logs

## Key Technologies

- **Frontend:** React, face-api.js
- **Backend:** Node.js, Express, file-based storage
- **Face Recognition:** DeepFace, VGG-Face
- **OCR:** EasyOCR
- **Liveness:** dlib, OpenCV, emotion detection
- **Image Processing:** OpenCV, NumPy

## Notes

- MongoDB is optional (backend uses file storage)
- All images saved to `face-recognition-backend/` directories
- Debug mode disabled for stability
- TensorFlow imported first to avoid compatibility issues

## Support

If you encounter issues:
1. Check server logs
2. Verify ports are available
3. Ensure ocr_env is properly set up
4. Try restarting all servers

Enjoy your integrated KYC system!

