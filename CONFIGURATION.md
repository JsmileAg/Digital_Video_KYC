# Configuration Guide

This document lists all hardcoded paths that need to be configured before running the application.

## Required External Dependencies

All external dependencies are organized under: `/Users/jigyasaagrawal/Documents/Integration/external_deps/`

### 1. Whisper (Speech Recognition)
- **Path**: `/Users/jigyasaagrawal/Documents/Integration/external_deps/whisper-main/`
- **Required File**: `webcam_speech_game.py`
- **Configuration Location**: `backend/server.js` (Line 691)
- **Usage**: Speech-to-text transcription for number reading

### 2. Signature Pad App
- **Path**: `/Users/jigyasaagrawal/Documents/Integration/external_deps/signature-pad-app/`
- **Required**: Built React app (`build/` directory)
- **Configuration Location**: `backend/server.js` (Line 18)
- **Build Command**: `cd signature-pad-app && npm run build`
- **Usage**: Digital signature capture interface

### 3. Signature Verification
- **Path**: `/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver/` OR `/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver_extracted/signature_ver/`
- **Required File**: `signature_compare.py`
- **Configuration Locations**: 
  - `backend/server.js` (Line 19)
  - `face-recognition-backend/app.py` (Line 37)
- **Usage**: Compare PAN card signature with digital signature

### 4. Face Liveness Detection
- **Path**: `/Users/jigyasaagrawal/Documents/Integration/external_deps/face_liveness_detection-Anti-spoofing-master/`
- **Required Modules**: `f_liveness_detection`, `questions`
- **Configuration Location**: `liveness-server/liveness_api.py` (Line 18)
- **Usage**: Anti-spoofing liveness verification

### 5. YOLO Signature Detection
- **Path**: `/Users/jigyasaagrawal/Documents/Integration/external_deps/yolo_signature_detection/`
- **Configuration Location**: Referenced in `face-recognition-backend/app.py`
- **Usage**: Extract signatures from PAN card images

## Conda Environment

- **Environment Name**: `ocr_env`
- **Python Path**: `/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python`
- **Configuration Location**: `backend/server.js` (Line 694)
- **Required Packages**: See `face-recognition-backend/requirements.txt`

## Configuration Steps

### Step 1: Update Paths in `backend/server.js`

```javascript
// Line 18 - Signature Pad App
const SIGN_APP_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature-pad-app';

// Line 19 - Signature Verification
const SIGNATURE_VER_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver';

// Line 691 - Whisper Script
const whisperScript = '/Users/jigyasaagrawal/Documents/Integration/external_deps/whisper-main/webcam_speech_game.py';

// Line 694 - Conda Python
const pythonBin = '/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python';
```

### Step 2: Update Paths in `face-recognition-backend/app.py`

```python
# Line 37 - Signature Verification
SIGNATURE_VER_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver_extracted/signature_ver'
```

### Step 3: Update Paths in `liveness-server/liveness_api.py`

```python
# Line 18 - Liveness Detection
LIVENESS_PATH = '/Users/jigyasaagrawal/Documents/Integration/external_deps/face_liveness_detection-Anti-spoofing-master'
```

## Verification Checklist

Before running the application, verify:

- [ ] All external dependencies are in the correct paths
- [ ] Signature pad app is built (`signature-pad-app/build/` exists)
- [ ] Conda environment `ocr_env` is created and activated
- [ ] All Python packages are installed in conda environment
- [ ] All paths in configuration files are updated
- [ ] Whisper script exists at specified path
- [ ] Signature verification script exists at specified path
- [ ] Liveness detection modules are accessible

## Alternative: Using Environment Variables

For better portability, consider using environment variables:

```bash
# .env file
SIGN_APP_ROOT=/Users/jigyasaagrawal/Documents/Integration/external_deps/signature-pad-app
SIGNATURE_VER_ROOT=/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver
WHISPER_ROOT=/Users/jigyasaagrawal/Documents/Integration/external_deps/whisper-main
LIVENESS_PATH=/Users/jigyasaagrawal/Documents/Integration/external_deps/face_liveness_detection-Anti-spoofing-master
CONDA_PYTHON=/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python
```

Then update code to read from `process.env` or `os.environ`.

## Notes

- All paths are absolute paths specific to macOS
- For Linux/Windows, update paths accordingly
- Ensure all external dependencies are cloned/downloaded before running
- Signature pad app must be built before first use
- Conda environment must be created and activated

