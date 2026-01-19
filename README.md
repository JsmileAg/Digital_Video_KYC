# KYC Automation Platform

A comprehensive Know Your Customer (KYC) automation platform with multi-step verification including OTP verification, PAN card extraction, face recognition, liveness detection, speech verification, lip-sync detection, and location verification.

## Features

- **Multi-Step KYC Flow**: Complete user onboarding process
- **OTP Verification**: Phone number verification via SMS (simulated)
- **PAN Card Processing**: OCR-based PAN card details extraction with signature detection
- **Face Recognition**: Real-time face matching using DeepFace
- **Liveness Detection**: Anti-spoofing liveness checks
- **Speech Verification**: Number reading verification using Whisper
- **Lip-Sync Detection**: Real-time lip movement synchronization scoring
- **Location Verification**: GPS-based location matching with spoken location
- **Digital Signature**: Signature capture and comparison
- **Audit Logging**: Comprehensive logging of all verification steps

## Architecture

### Frontend (React - Port 3000)
- React 18 with functional components
- MediaPipe Face Mesh for lip-sync detection
- Webcam integration for video capture
- GPS location tracking
- Audio recording and processing

### Backend Services

1. **Main Backend API** (Node.js/Express - Port 5001)
   - RESTful API endpoints
   - OTP generation and verification
   - KYC data management
   - Whisper transcription orchestration
   - Location matching and reverse geocoding
   - Audit logging

2. **Face Recognition Service** (Flask - Port 5002)
   - PAN card OCR using EasyOCR
   - Face extraction from PAN cards
   - Face matching using DeepFace
   - Signature detection using YOLO
   - Session management

3. **Liveness Detection Service** (Flask - Port 5003)
   - Anti-spoofing liveness checks
   - Random challenge generation
   - Real-time verification

## Prerequisites

### Required Software
- **Node.js** (v14 or higher)
- **Python 3.8+**
- **Conda** (for Python environment management)
- **Git**

### External Dependencies (Outside KYC 2 folder)

The following external dependencies need to be set up in the parent directory (`/Users/jigyasaagrawal/Documents/Integration/`):

1. **Whisper** (`whisper-main/`)
   - OpenAI Whisper for speech-to-text
   - Required script: `webcam_speech_game.py`
   - Path: `/Users/jigyasaagrawal/Documents/Integration/whisper-main/`

2. **Signature Pad App** (`signature-pad-app/`)
   - React app for digital signature capture
   - Must be built before use: `npm run build`
   - Path: `/Users/jigyasaagrawal/Documents/Integration/signature-pad-app/`

3. **Signature Verification** (`signature_ver/` or `signature_ver_extracted/signature_ver/`)
   - Python script for signature comparison
   - Required script: `signature_compare.py`
   - Path: `/Users/jigyasaagrawal/Documents/Integration/signature_ver/`

4. **Face Liveness Detection** (`face_liveness_detection-Anti-spoofing-master/`)
   - Anti-spoofing liveness detection library
   - Required modules: `f_liveness_detection`, `questions`
   - Path: `/Users/jigyasaagrawal/Documents/Integration/face_liveness_detection-Anti-spoofing-master/`

5. **YOLO Signature Detection** (`yolo_signature_detection/`)
   - YOLOv8 model for signature detection on PAN cards
   - Path: `/Users/jigyasaagrawal/Documents/Integration/yolo_signature_detection/`

### Conda Environment

- **Environment Name**: `ocr_env`
- **Python Path**: `/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python`
- **Required Packages**: See `face-recognition-backend/requirements.txt`

## Installation

### 1. Clone the Repository
```bash
git clone <repository-url>
cd "KYC 2"
```

### 2. Install Node.js Dependencies

```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd backend
npm install
cd ..
```

### 3. Setup Python Environment

```bash
# Navigate to face recognition backend
cd face-recognition-backend

# Create and activate conda environment
conda create -n ocr_env python=3.9
conda activate ocr_env

# Install Python dependencies
pip install -r requirements.txt

cd ..
```

### 4. Setup Liveness Server

```bash
cd liveness-server
# Ensure conda environment is activated
conda activate ocr_env
pip install -r requirements.txt  # If requirements.txt exists
cd ..
```

### 5. Configure External Dependencies

Update the following paths in the codebase to match your system:

**In `backend/server.js`:**
- Line 18: `SIGN_APP_ROOT` - Path to signature-pad-app
- Line 19: `SIGNATURE_VER_ROOT` - Path to signature_ver
- Line 691: `whisperScript` - Path to whisper webcam_speech_game.py
- Line 694: `pythonBin` - Path to conda Python executable

**In `face-recognition-backend/app.py`:**
- Line 37: `SIGNATURE_VER_ROOT` - Path to signature verification

**In `liveness-server/liveness_api.py`:**
- Line 18: `LIVENESS_PATH` - Path to face liveness detection

### 6. Build Signature Pad App

```bash
cd ../signature-pad-app
npm install
npm run build
cd ../"KYC 2"
```

## Running the Application

### Option 1: Start All Services (Recommended)

```bash
# Make script executable (first time only)
chmod +x START_ALL_SERVERS.sh

# Start all services
./START_ALL_SERVERS.sh
```

This will start:
- Backend API on port 5001
- Face Recognition Service on port 5002
- Liveness Detection Service on port 5003
- Frontend on port 3000

### Option 2: Start Services Individually

**Terminal 1 - Backend API:**
```bash
cd backend
npm start
```

**Terminal 2 - Face Recognition Service:**
```bash
cd face-recognition-backend
conda activate ocr_env
python app.py
```

**Terminal 3 - Liveness Detection Service:**
```bash
cd liveness-server
conda activate ocr_env
python liveness_api.py
```

**Terminal 4 - Frontend:**
```bash
npm start
```

## Application Flow

1. **Access Bank Portal** - Landing page
2. **Basic Details** - Enter name, DOB, PAN, phone number
3. **OTP Verification** - Verify phone number with OTP
4. **Consent Page** - Accept terms and conditions
5. **Video KYC** - PAN card capture and face verification
   - Capture PAN card image
   - Extract PAN details (name, DOB, PAN number)
   - Extract signature from PAN card
   - Capture reference face image
   - Perform face matching
6. **Liveness Detection** - Anti-spoofing verification
   - Random challenge generation
   - Real-time liveness checks
7. **Speech & Lip-Sync Verification** - Number reading and lip-sync
   - Read random numbers
   - Lip-sync scoring
   - Location verification (city/state)
8. **Completion Page** - Final confirmation

## API Endpoints

### Backend API (Port 5001)

#### OTP
- `POST /api/send-otp` - Send OTP to phone number
- `POST /api/verify-otp` - Verify OTP

#### KYC Management
- `POST /api/kyc` - Create new KYC submission
- `GET /api/kyc` - Get all KYC submissions
- `GET /api/kyc/:id` - Get KYC by ID
- `DELETE /api/kyc/:id` - Delete KYC by ID
- `POST /api/kyc/:id/video-kyc` - Complete video KYC

#### Whisper
- `POST /api/whisper/start` - Start Whisper process
- `POST /api/whisper/stop` - Stop Whisper process
- `GET /api/whisper/status` - Get Whisper status
- `POST /api/whisper/transcribe` - Transcribe audio

#### Location
- `POST /api/location/reverse-geocode` - Convert GPS to address
- `POST /api/location/match` - Match spoken location with GPS

#### Audit Logging
- `POST /api/kyc/log-event` - Log verification event
- `GET /api/kyc/log-event/:sessionId` - Get logs by session

#### Signature
- `POST /api/signature/compare` - Compare PAN and digital signatures

### Face Recognition API (Port 5002)

- `POST /api/face-recognition/start-session` - Start verification session
- `POST /api/face-recognition/capture-pan` - Capture and process PAN card
- `POST /api/face-recognition/capture-reference` - Capture reference face
- `POST /api/face-recognition/verify-face` - Verify face match
- `POST /api/face-recognition/complete-session` - Complete session

### Liveness API (Port 5003)

- `POST /api/liveness/start` - Start liveness check
- `POST /api/liveness/challenge` - Get random challenge
- `POST /api/liveness/verify` - Verify challenge response
- `GET /api/liveness/health` - Health check

## Data Storage

### File-Based Storage
- **KYC Submissions**: `backend/data/kyc_submissions.json`
- **Audit Logs**: `backend/data/kyc_results.json`
- **Captured Images**: `face-recognition-backend/captured_images/`
- **PAN Images**: `face-recognition-backend/pan_images/`
- **PAN Signatures**: `face-recognition-backend/pan_signatures/`
- **Digital Signatures**: `backend/digital_signatures/`

## Technology Stack

### Frontend
- React 18.2.0
- MediaPipe Face Mesh (for lip-sync)
- HTML5 Video/Canvas API
- Web Audio API
- Geolocation API

### Backend
- Node.js + Express
- File-based JSON storage
- CORS enabled
- Child process management

### Face Recognition
- Python 3.9
- Flask + Flask-CORS
- DeepFace (VGG-Face model)
- EasyOCR
- OpenCV
- YOLOv8 (for signature detection)

### Speech Processing
- OpenAI Whisper
- AudioContext API

### Location Services
- OpenStreetMap Nominatim API
- Fuzzy string matching algorithms

## Configuration

### Environment Variables

Create a `.env` file in the project root (optional):

```env
# Backend
PORT=5001
NODE_ENV=development

# Face Recognition
FACE_RECOGNITION_PORT=5002

# Liveness
LIVENESS_PORT=5003

# Frontend
REACT_APP_API_URL=http://localhost:5001/api
```

### Hardcoded Paths (Require Manual Configuration)

The following paths need to be updated based on your system:

1. **Signature Pad App**: Update `SIGN_APP_ROOT` in `backend/server.js`
2. **Signature Verification**: Update `SIGNATURE_VER_ROOT` in `backend/server.js` and `face-recognition-backend/app.py`
3. **Whisper Script**: Update `whisperScript` path in `backend/server.js`
4. **Conda Python**: Update `pythonBin` path in `backend/server.js`
5. **Liveness Path**: Update `LIVENESS_PATH` in `liveness-server/liveness_api.py`

## Troubleshooting

### Port Already in Use
```bash
# Kill processes on specific ports
lsof -ti:3000 | xargs kill -9  # Frontend
lsof -ti:5001 | xargs kill -9  # Backend
lsof -ti:5002 | xargs kill -9  # Face Recognition
lsof -ti:5003 | xargs kill -9  # Liveness
```

### Services Not Starting
1. Check if conda environment is activated: `conda activate ocr_env`
2. Verify all dependencies are installed
3. Check log files in respective directories
4. Ensure external dependencies are in correct paths

### Camera Not Working
- Grant camera permissions in browser
- Use HTTPS or localhost (secure context required)
- Close other applications using the camera

### GPS Location Not Working
- Grant location permissions in browser
- Ensure HTTPS or localhost
- Check internet connection for reverse geocoding

### Signature Pad Not Loading
- Ensure signature-pad-app is built: `cd ../signature-pad-app && npm run build`
- Check if build directory exists
- Verify `SIGN_APP_ROOT` path in `backend/server.js`

## Security Considerations

⚠️ **For Production:**
1. Add proper authentication and authorization
2. Implement rate limiting
3. Encrypt stored images and data
4. Use environment variables for sensitive configuration
5. Enable HTTPS
6. Implement proper session management
7. Add data retention policies
8. Secure API endpoints
9. Validate and sanitize all inputs
10. Implement proper error handling

## Project Structure

```
KYC 2/
├── backend/                 # Node.js backend API
│   ├── data/               # JSON data storage
│   ├── server.js           # Main server file
│   └── package.json
├── face-recognition-backend/  # Flask face recognition service
│   ├── app.py              # Main Flask app
│   ├── requirements.txt    # Python dependencies
│   └── ...
├── liveness-server/        # Flask liveness detection service
│   ├── liveness_api.py    # Main Flask app
│   └── ...
├── src/                    # React frontend
│   ├── components/        # React components
│   ├── services/          # API service layer
│   └── App.js             # Main app component
├── public/                 # Static files
├── START_ALL_SERVERS.sh   # Startup script
└── README.md              # This file
```

## License

MIT

## Support

For issues or questions:
1. Check all services are running on correct ports
2. Verify external dependencies are properly configured
3. Check log files for errors
4. Ensure conda environment is activated
5. Verify camera and location permissions

## Future Enhancements

- [ ] Signature comparison model training (dataset required)
- [ ] Enhanced liveness detection
- [ ] Multi-language support
- [ ] Database integration (MongoDB/PostgreSQL)
- [ ] Real SMS integration
- [ ] Advanced fraud detection
- [ ] Mobile app support
- [ ] Biometric authentication


