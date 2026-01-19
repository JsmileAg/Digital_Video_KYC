# KYC Application with Video Face Recognition

Complete KYC system with integrated face recognition using DeepFace.

## Architecture

- **Frontend**: React (Port 3000)
- **Backend API**: Node.js/Express (Port 5001)
- **Face Recognition**: Python/Flask/DeepFace (Port 5002)
- **Database**: MongoDB (Port 27017)

## Prerequisites

1. **Node.js** (v14 or higher)
2. **Python 3** (v3.8 or higher)
3. **MongoDB** (installed via Homebrew)
4. **Homebrew** (for macOS)

## Installation Steps

### 1. Install MongoDB (Already Done)
```bash
brew services start mongodb/brew/mongodb-community@7.0
```

### 2. Install Frontend & Backend Dependencies
```bash
# From project root (KYC 2)
npm install

# Install backend dependencies
cd backend
npm install
cd ..
```

### 3. Setup Face Recognition Server
```bash
# Navigate to face recognition backend
cd face-recognition-backend

# Make setup script executable
chmod +x setup.sh

# Run setup
./setup.sh

cd ..
```

## Running the Application

### Option 1: Start All Services at Once (Recommended)
```bash
# From project root
chmod +x START_ALL_SERVERS.sh
./START_ALL_SERVERS.sh
```

### Option 2: Start Services Individually

**Terminal 1 - MongoDB** (if not already running):
```bash
brew services start mongodb/brew/mongodb-community@7.0
```

**Terminal 2 - Backend API**:
```bash
cd backend
npm start
```

**Terminal 3 - Face Recognition Server**:
```bash
cd face-recognition-backend
source venv/bin/activate
python app.py
```

**Terminal 4 - Frontend**:
```bash
npm start
```

## Application Flow

1. **Access Bank Portal** - Landing page
2. **Basic Details** - Enter name, DOB, PAN, phone number
3. **OTP Verification** - Verify phone number
4. **Consent Page** - Accept terms for video KYC
5. **Video KYC** - Face recognition verification
   - Captures reference image
   - Performs live face matching
   - Validates identity in real-time

## API Endpoints

### Backend API (Port 5001)
- `POST /api/send-otp` - Send OTP to phone
- `POST /api/verify-otp` - Verify OTP
- `POST /api/kyc` - Create KYC record
- `GET /api/kyc` - Get all KYC records
- `POST /api/kyc/:id/video-kyc` - Complete video KYC

### Face Recognition API (Port 5002)
- `POST /api/face-recognition/start-session` - Start verification session
- `POST /api/face-recognition/capture-reference` - Capture reference image
- `POST /api/face-recognition/verify-face` - Verify face against reference
- `POST /api/face-recognition/complete-session` - Complete verification

## Features

✅ Multi-step KYC form  
✅ Phone number verification with OTP  
✅ Real-time face recognition using DeepFace  
✅ Live face matching with confidence scores  
✅ Webcam integration  
✅ MongoDB data persistence  
✅ Admin data viewer  
✅ Responsive UI  

## Technology Stack

**Frontend:**
- React 18
- HTML5 Video/Canvas API
- Fetch API for REST calls

**Backend:**
- Node.js + Express
- File-based JSON storage
- CORS enabled

**Face Recognition:**
- Python 3
- Flask + Flask-CORS
- DeepFace (VGG-Face model)
- OpenCV
- NumPy

**Database:**
- MongoDB (Community Edition 7.0)

## Troubleshooting

### Port Already in Use
```bash
# Find and kill process on specific port
lsof -ti:3000 | xargs kill -9  # Frontend
lsof -ti:5001 | xargs kill -9  # Backend
lsof -ti:5002 | xargs kill -9  # Face Recognition
```

### MongoDB Not Running
```bash
brew services start mongodb/brew/mongodb-community@7.0
brew services list  # Check status
```

### Python Virtual Environment Issues
```bash
cd face-recognition-backend
rm -rf venv
./setup.sh  # Re-run setup
```

### Camera Not Accessible
- Check browser permissions for camera access
- Use HTTPS or localhost (camera requires secure context)
- Ensure no other application is using the camera

## Development Notes

- Face recognition uses VGG-Face model
- Verification requires 3+ successful matches
- Images stored in `face-recognition-backend/captured_images/`
- Reference images stored in `face-recognition-backend/reference_images/`

## Security Considerations

⚠️ **For Production:**
1. Add proper authentication
2. Implement rate limiting
3. Encrypt stored images
4. Use environment variables for configuration
5. Add HTTPS
6. Implement proper session management
7. Add data retention policies

## Support

For issues or questions, check:
1. All services are running on correct ports
2. MongoDB is active
3. Camera permissions granted
4. Python virtual environment activated

