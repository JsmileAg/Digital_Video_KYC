const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '20mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '20mb' }));

// Serve external signature pad app as static content
// External dependencies are organized under /external_deps for better repo hygiene
const SIGN_APP_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature-pad-app';
const SIGNATURE_VER_ROOT = '/Users/jigyasaagrawal/Documents/Integration/external_deps/signature_ver';
const SIGNATURE_VER_SCRIPT = path.join(SIGNATURE_VER_ROOT, 'signature_compare.py');
const FACE_BACKEND_ROOT = path.join(__dirname, '..', 'face-recognition-backend');
const DIGITAL_SIGNATURES_DIR = path.join(__dirname, 'digital_signatures');

if (!fs.existsSync(DIGITAL_SIGNATURES_DIR)) {
  fs.mkdirSync(DIGITAL_SIGNATURES_DIR, { recursive: true });
}

app.use('/static', express.static(path.join(SIGN_APP_ROOT, 'build', 'static')));
app.use('/signature-pad', express.static(path.join(SIGN_APP_ROOT, 'build')));
app.get('/signature-pad', (req, res) => {
  try {
    return res.sendFile(path.join(SIGN_APP_ROOT, 'build', 'index.html'));
  } catch (e) {
    return res.status(500).json({ error: 'Failed to load signature app' });
  }
});

const runSignatureComparison = (panPath, digitalPath) =>
  new Promise((resolve, reject) => {
    const args = ['run', '-n', 'ocr_env', 'python', SIGNATURE_VER_SCRIPT, panPath, digitalPath, '--use-curve-alignment'];
    const proc = spawn('conda', args, { cwd: SIGNATURE_VER_ROOT });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(stderr || `Signature compare exited with code ${code}`));
      }
      resolve(stdout);
    });
    proc.on('error', reject);
  });

app.post('/api/signature/compare', async (req, res) => {
  try {
    const { signatureData, timestamp, sessionId, panSignaturePath } = req.body || {};
    if (!signatureData || !panSignaturePath) {
      return res.status(400).json({ error: 'Missing signature data or PAN signature path' });
    }

    const safeSession = sessionId || `session_${Date.now()}`;
    const sessionDir = path.join(DIGITAL_SIGNATURES_DIR, safeSession);
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

    const safeTs = (timestamp || new Date().toISOString()).replace(/[:.]/g, '-');
    const filename = `digital_signature_${safeTs}.png`;
    const digitalPath = path.join(sessionDir, filename);
    const base64Data = signatureData.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(digitalPath, Buffer.from(base64Data, 'base64'));

    const panPathAbs = path.isAbsolute(panSignaturePath)
      ? panSignaturePath
      : path.join(FACE_BACKEND_ROOT, panSignaturePath);

    if (!fs.existsSync(panPathAbs)) {
      return res.status(404).json({ error: 'PAN signature file not found', panPath: panPathAbs });
    }

    const output = await runSignatureComparison(panPathAbs, digitalPath);
    const scoreMatch = /Final combined score:\s*([0-9.]+)/i.exec(output);
    const decisionMatch = /Decision:\s*(.+)/i.exec(output);
    const score = scoreMatch ? parseFloat(scoreMatch[1]) : null;
    const decisionText = decisionMatch ? decisionMatch[1].trim() : 'Result unavailable';
    const match = score !== null ? score >= 0.4 : /same person/i.test(decisionText);

    return res.json({
      success: true,
      match,
      score,
      decision: decisionText,
      output,
      digitalSignaturePath: digitalPath,
      panSignaturePath: panPathAbs,
    });
  } catch (e) {
    console.error('Error comparing signature:', e);
    return res.status(500).json({ error: 'Signature comparison failed', details: e.message });
  }
});

app.post('/api/kyc/log-event', (req, res) => {
  try {
    const { step, status, sessionId, phoneNumber, details } = req.body || {};

    if (!step || !status) {
      return res.status(400).json({
        success: false,
        error: 'Step and status are required'
      });
    }

    const entry = {
      id: generateUniqueId(),
      timestamp: new Date().toISOString(),
      step,
      status,
      sessionId: sessionId || null,
      phoneNumber: phoneNumber || null,
      details: details || null,
    };

    const saved = appendResult(entry);
    if (!saved) {
      return res.status(500).json({ success: false, error: 'Failed to write audit log' });
    }

    res.json({ success: true, entry });
  } catch (e) {
    console.error('Audit log error:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

app.get('/api/kyc/log-event/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'Session ID is required' });
    }
    const entries = readResults().filter((entry) => entry.sessionId === sessionId || entry.phoneNumber === sessionId);
    res.json({ success: true, entries });
  } catch (e) {
    console.error('Audit log fetch error:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

// File-based storage setup
const DATA_FILE = path.join(__dirname, 'data', 'kyc_submissions.json');
const RESULTS_FILE = path.join(__dirname, 'data', 'kyc_results.json');
const DATA_DIR = path.dirname(DATA_FILE);

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initialize data file if it doesn't exist
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify([]));
}
if (!fs.existsSync(RESULTS_FILE)) {
  fs.writeFileSync(RESULTS_FILE, JSON.stringify([]));
}

// Helper functions for file operations
const readData = () => {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading data:', error);
    return [];
  }
};

const writeData = (data) => {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('Error writing data:', error);
    return false;
  }
};

const readResults = () => {
  try {
    const data = fs.readFileSync(RESULTS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading results:', error);
    return [];
  }
};

const appendResult = (event) => {
  try {
    const current = readResults();
    current.push(event);
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(current, null, 2));
    return true;
  } catch (error) {
    console.error('Error writing results:', error);
    return false;
  }
};

// OTP Storage (in-memory for demo, use Redis/DB in production)
const otpStorage = new Map();

// OTP Helper Functions
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit OTP
};

const storeOTP = (phoneNumber, otp) => {
  const expiryTime = Date.now() + (5 * 60 * 1000); // 5 minutes expiry
  otpStorage.set(phoneNumber, {
    otp: otp,
    expiresAt: expiryTime,
    attempts: 0
  });
};

const validateOTP = (phoneNumber, inputOtp) => {
  const otpData = otpStorage.get(phoneNumber);
  
  if (!otpData) {
    return { valid: false, message: 'OTP not found or expired' };
  }
  
  if (Date.now() > otpData.expiresAt) {
    otpStorage.delete(phoneNumber);
    return { valid: false, message: 'OTP has expired' };
  }
  
  if (otpData.attempts >= 3) {
    otpStorage.delete(phoneNumber);
    return { valid: false, message: 'Too many attempts. Please request a new OTP' };
  }
  
  otpData.attempts++;
  
  if (otpData.otp === inputOtp) {
    otpStorage.delete(phoneNumber); // Clear OTP after successful validation
    return { valid: true, message: 'OTP verified successfully' };
  }
  
  return { valid: false, message: 'Invalid OTP' };
};

// Simulate SMS sending (in production, use Twilio, AWS SNS, etc.)
const sendSMS = (phoneNumber, otp) => {
  // For demo purposes, we'll just log the OTP
  console.log(`📱 SMS to ${phoneNumber}: Your KYC OTP is ${otp}. Valid for 5 minutes.`);
  
  // In production, you would integrate with SMS service:
  // await twilioClient.messages.create({
  //   body: `Your KYC OTP is ${otp}. Valid for 5 minutes.`,
  //   from: '+1234567890',
  //   to: phoneNumber
  // });
  
  return true; // Simulate successful SMS sending
};

console.log('✅ File-based storage initialized!');

// Track spawned external processes
let whisperProcess = null;
let whisperLogLines = [];
const appendWhisperLog = (text) => {
  const parts = text.toString().split(/\r?\n/);
  for (const line of parts) {
    if (line.trim().length === 0) continue;
    whisperLogLines.push(line);
  }
  if (whisperLogLines.length > 500) {
    whisperLogLines = whisperLogLines.slice(-500);
  }
};

// Utility function to generate unique ID
const generateUniqueId = () => {
  return 'KYC_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
};

// Routes

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'KYC Backend API is running!',
    timestamp: new Date().toISOString()
  });
});

// POST - Send OTP to phone number
app.post('/api/send-otp', (req, res) => {
  try {
    const { phoneNumber } = req.body;

    // Validation
    if (!phoneNumber) {
      return res.status(400).json({
        error: 'Missing phone number',
        message: 'Phone number is required'
      });
    }

    // Phone validation
    if (!/^[0-9]{10}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Invalid phone number',
        message: 'Phone number should be 10 digits'
      });
    }

    // Generate and store OTP
    const otp = generateOTP();
    storeOTP(phoneNumber, otp);

    // Send SMS (simulated)
    const smsSent = sendSMS(phoneNumber, otp);

    if (!smsSent) {
      return res.status(500).json({
        error: 'SMS sending failed',
        message: 'Failed to send OTP. Please try again.'
      });
    }

    res.json({
      success: true,
      message: 'OTP sent successfully',
      data: {
        phoneNumber: phoneNumber,
        expiresIn: 300, // 5 minutes in seconds
        // For demo purposes, include OTP in response (remove in production)
        otp: otp
      }
    });

  } catch (error) {
    console.error('Error sending OTP:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to send OTP'
    });
  }
});

// POST - Verify OTP
app.post('/api/verify-otp', (req, res) => {
  try {
    const { phoneNumber, otp } = req.body;

    // Validation
    if (!phoneNumber || !otp) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['phoneNumber', 'otp']
      });
    }

    // Phone validation
    if (!/^[0-9]{10}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Invalid phone number',
        message: 'Phone number should be 10 digits'
      });
    }

    // OTP validation
    if (!/^[0-9]{6}$/.test(otp)) {
      return res.status(400).json({
        error: 'Invalid OTP format',
        message: 'OTP should be 6 digits'
      });
    }

    // Validate OTP
    const validation = validateOTP(phoneNumber, otp);

    if (!validation.valid) {
      return res.status(400).json({
        error: 'OTP verification failed',
        message: validation.message
      });
    }

    res.json({
      success: true,
      message: validation.message,
      data: {
        phoneNumber: phoneNumber,
        verified: true,
        verifiedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Error verifying OTP:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to verify OTP'
    });
  }
});

// POST - Create new KYC submission
app.post('/api/kyc', (req, res) => {
  try {
    const { name, dob, panCard, phoneNumber } = req.body;

    // Validation
    if (!name || !dob || !panCard || !phoneNumber) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['name', 'dob', 'panCard', 'phoneNumber']
      });
    }

    // PAN validation
    const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    if (!panPattern.test(panCard.toUpperCase())) {
      return res.status(400).json({
        error: 'Invalid PAN format',
        message: 'PAN should be in format: ABCDE1234F'
      });
    }

    // Phone validation
    if (!/^[0-9]{10}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Invalid phone number',
        message: 'Phone number should be 10 digits'
      });
    }

    // Read existing data
    const existingData = readData();

    // Check if PAN already exists
    const existingPan = existingData.find(record => record.panCard === panCard.toUpperCase());
    if (existingPan) {
      return res.status(409).json({
        error: 'PAN already registered',
        message: 'This PAN card is already registered in our system'
      });
    }

    // Create new KYC record
    const kycData = {
      id: generateUniqueId(),
      name,
      dob,
      panCard: panCard.toUpperCase(),
      phoneNumber,
      submittedAt: new Date().toISOString(),
      status: 'submitted',
      videoKYCCompleted: false
    };

    // Add to existing data
    existingData.push(kycData);

    // Save to file
    if (!writeData(existingData)) {
      throw new Error('Failed to save data');
    }

    res.status(201).json({
      success: true,
      message: 'KYC submission successful!',
      data: {
        id: kycData.id,
        submittedAt: kycData.submittedAt,
        status: kycData.status
      }
    });

  } catch (error) {
    console.error('Error creating KYC:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to save KYC data'
    });
  }
});

// GET - Retrieve KYC by ID
app.get('/api/kyc/:id', (req, res) => {
  try {
    const { id } = req.params;
    const allData = readData();
    const kycData = allData.find(record => record.id === id);

    if (!kycData) {
      return res.status(404).json({
        error: 'KYC not found',
        message: `No KYC record found with ID: ${id}`
      });
    }

    res.json({
      success: true,
      data: kycData
    });

  } catch (error) {
    console.error('Error fetching KYC:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to fetch KYC data'
    });
  }
});

// GET - Retrieve all KYC submissions (with pagination)
app.get('/api/kyc', (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const allData = readData();
    
    // Sort by submittedAt (latest first)
    const sortedData = allData.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
    
    // Apply pagination
    const paginatedData = sortedData.slice(skip, skip + limit);
    const total = allData.length;

    res.json({
      success: true,
      data: paginatedData,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        count: paginatedData.length,
        totalRecords: total
      }
    });

  } catch (error) {
    console.error('Error fetching KYC list:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to fetch KYC data'
    });
  }
});

// DELETE - Delete KYC by ID
app.delete('/api/kyc/:id', (req, res) => {
  try {
    const { id } = req.params;
    const allData = readData();
    const recordIndex = allData.findIndex(record => record.id === id);

    if (recordIndex === -1) {
      return res.status(404).json({
        error: 'KYC not found',
        message: `No KYC record found with ID: ${id}`
      });
    }

    // Remove the record
    const deletedRecord = allData.splice(recordIndex, 1)[0];
    
    // Save updated data
    if (!writeData(allData)) {
      throw new Error('Failed to save data');
    }

    res.json({
      success: true,
      message: 'KYC record deleted successfully',
      data: { id: deletedRecord.id }
    });

  } catch (error) {
    console.error('Error deleting KYC:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to delete KYC data'
    });
  }
});

// DELETE - Delete all KYC records (admin only)
app.delete('/api/kyc', (req, res) => {
  try {
    const allData = readData();
    const deletedCount = allData.length;
    
    // Clear all data
    if (!writeData([])) {
      throw new Error('Failed to save data');
    }

    res.json({
      success: true,
      message: `Deleted ${deletedCount} KYC records`,
      deletedCount: deletedCount
    });

  } catch (error) {
    console.error('Error deleting all KYC:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to delete KYC data'
    });
  }
});

// POST - Complete Video KYC
app.post('/api/kyc/:id/video-kyc', (req, res) => {
  try {
    const { id } = req.params;
    const { verificationPassed, sessionId, matchCount, totalChecks, successRate } = req.body;

    // Validation
    if (!verificationPassed || !sessionId) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['verificationPassed', 'sessionId']
      });
    }

    // Read existing data
    const allData = readData();
    const kycIndex = allData.findIndex(record => record.id === id);

    if (kycIndex === -1) {
      return res.status(404).json({
        error: 'KYC not found',
        message: `No KYC record found with ID: ${id}`
      });
    }

    // Update KYC record with video KYC data
    allData[kycIndex].videoKYCCompleted = true;
    allData[kycIndex].videoKYCData = {
      verificationPassed,
      sessionId,
      matchCount,
      totalChecks,
      successRate,
      completedAt: new Date().toISOString()
    };
    allData[kycIndex].status = verificationPassed ? 'verified' : 'pending_review';

    // Save updated data
    if (!writeData(allData)) {
      throw new Error('Failed to save data');
    }

    res.json({
      success: true,
      message: 'Video KYC completed successfully',
      data: {
        id: allData[kycIndex].id,
        status: allData[kycIndex].status,
        videoKYCCompleted: true
      }
    });

  } catch (error) {
    console.error('Error updating video KYC:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update video KYC data'
    });
  }
});

// POST - Start Whisper realtime script
app.post('/api/whisper/start', (req, res) => {
  try {
    if (whisperProcess && !whisperProcess.killed) {
      return res.json({ success: true, message: 'Whisper already running', pid: whisperProcess.pid });
    }

    // Default to webcam speech game (no stdin prompts)
    const whisperScript = '/Users/jigyasaagrawal/Documents/Integration/external_deps/whisper-main/webcam_speech_game.py';

    // Run within conda env using absolute env path for reliability
    const pythonBin = '/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python';
    whisperProcess = spawn(pythonBin, [whisperScript], {
      cwd: path.dirname(whisperScript),
      stdio: ['ignore', 'pipe', 'pipe']
    });

    whisperLogLines = [];
    whisperProcess.stdout.on('data', (data) => {
      appendWhisperLog(data);
      console.log(`[whisper] ${data.toString().trim()}`);
    });
    whisperProcess.stderr.on('data', (data) => {
      appendWhisperLog(data);
      console.error(`[whisper:error] ${data.toString().trim()}`);
    });
    whisperProcess.on('exit', (code, signal) => {
      console.log(`Whisper exited with code=${code} signal=${signal}`);
      whisperProcess = null;
      appendWhisperLog(`Whisper exited with code=${code} signal=${signal}`);
    });

    return res.json({ success: true, message: 'Whisper starting', pid: whisperProcess.pid });
  } catch (error) {
    console.error('Error starting Whisper:', error);
    return res.status(500).json({ success: false, error: 'Failed to start Whisper' });
  }
});

// POST - Stop Whisper realtime script
app.post('/api/whisper/stop', (req, res) => {
  try {
    if (!whisperProcess || whisperProcess.killed) {
      return res.json({ success: true, message: 'Whisper not running' });
    }
    whisperProcess.kill('SIGTERM');
    whisperProcess = null;
    return res.json({ success: true, message: 'Whisper stopped' });
  } catch (error) {
    console.error('Error stopping Whisper:', error);
    return res.status(500).json({ success: false, error: 'Failed to stop Whisper' });
  }
});

// GET - Whisper status
app.get('/api/whisper/status', (req, res) => {
  return res.json({
    success: true,
    running: Boolean(whisperProcess && !whisperProcess.killed),
    pid: whisperProcess && !whisperProcess.killed ? whisperProcess.pid : null,
  });
});

// GET - Whisper logs (last N lines)
app.get('/api/whisper/logs', (req, res) => {
  const limit = Math.max(10, Math.min(500, parseInt(req.query.limit || '200', 10)));
  const lines = whisperLogLines.slice(-limit);
  return res.json({ success: true, lines });
});

// POST - Transcribe uploaded WAV (base64 data URL or raw base64)
app.post('/api/whisper/transcribe', (req, res) => {
  try {
    const { audio } = req.body || {};
    if (!audio) {
      return res.status(400).json({ success: false, error: 'Missing audio' });
    }

    // Decode base64 (supports data URL prefix)
    const base64 = audio.includes(',') ? audio.split(',')[1] : audio;
    const buf = Buffer.from(base64, 'base64');
    const tmpPath = path.join(os.tmpdir(), `whisper_${Date.now()}.wav`);
    fs.writeFileSync(tmpPath, buf);

    const pythonBin = '/Users/jigyasaagrawal/miniconda3/envs/ocr_env/bin/python';
    const whisperRoot = '/Users/jigyasaagrawal/Documents/Integration/external_deps/whisper-main';
    const code = `import json,sys,os, wave\n\ntry:\n    # Ensure local package path is available\n    sys.path.insert(0, os.path.abspath('${whisperRoot}'.replace('\\\\','/')))\n    import whisper_pkg as whisper\n    import numpy as np\n    audio_path = sys.argv[1]\n\n    # Read PCM WAV without ffmpeg\n    with wave.open(audio_path, 'rb') as wf:\n        sr = wf.getframerate()\n        n = wf.getnframes()\n        ch = wf.getnchannels()\n        sampwidth = wf.getsampwidth()\n        raw = wf.readframes(n)\n\n    if sampwidth == 2:\n        audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0\n    elif sampwidth == 1:\n        audio = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0\n    else:\n        raise RuntimeError(f'Unsupported sample width: {sampwidth}')\n\n    if ch > 1:\n        audio = audio.reshape(-1, ch).mean(axis=1)\n\n    # Normalize gain\n    mx = float(np.max(np.abs(audio))) if audio.size else 0.0\n    if mx > 1e-6:\n        audio = audio * (0.97 / mx)\n\n    # Trim leading/trailing silence with simple energy threshold\n    thr = 0.02\n    idx = np.where(np.abs(audio) > thr)[0]\n    if idx.size > 0:\n        start = max(idx[0] - int(0.02*sr), 0)\n        end = min(idx[-1] + int(0.02*sr), audio.shape[0])\n        audio = audio[start:end]\n\n    # Ensure at least 0.5s audio\n    min_len = int(0.5 * sr)\n    if audio.shape[0] < min_len and n > 0:\n        pad = np.zeros(min_len - audio.shape[0], dtype=audio.dtype)\n        audio = np.concatenate([audio, pad])\n\n    model = whisper.load_model('base')\n    result = model.transcribe(audio, language='en')\n    print(json.dumps({'ok': True, 'text': result.get('text','').strip()}))\nexcept Exception as e:\n    import traceback\n    error_details = traceback.format_exc()\n    print(json.dumps({'ok': False, 'error': str(e), 'traceback': error_details}))`;

    const proc = spawn(pythonBin, ['-c', code, tmpPath], { stdio: ['ignore', 'pipe', 'pipe'], cwd: whisperRoot });
    let out = '';
    let err = '';
    proc.stdout.on('data', d => { out += d.toString(); });
    proc.stderr.on('data', d => { err += d.toString(); });
    proc.on('exit', (codeExit) => {
      try { fs.unlinkSync(tmpPath); } catch(_) {}
      if (codeExit !== 0) {
        return res.status(500).json({ success: false, error: err || 'Transcription failed' });
      }
      try {
        const parsed = JSON.parse(out.trim().split('\n').slice(-1)[0]);
        if (parsed.ok) {
          return res.json({ success: true, text: parsed.text });
        }
        return res.status(500).json({ success: false, error: parsed.error || 'Transcription error' });
      } catch (e) {
        return res.status(500).json({ success: false, error: 'Invalid transcription output' });
      }
    });
  } catch (e) {
    return res.status(500).json({ success: false, error: e.message });
  }
});

// POST - Reverse geocode GPS coordinates to location name
app.post('/api/location/reverse-geocode', async (req, res) => {
  try {
    const { latitude, longitude } = req.body || {};
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return res.status(400).json({ success: false, error: 'Latitude and longitude are required' });
    }

    console.log('🔍 Reverse geocode request', { latitude, longitude });

    // Use OpenStreetMap Nominatim API (free, no API key needed)
    const https = require('https');
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`;
    
    const requestOptions = {
      headers: {
        'User-Agent': 'KYC-Verification-App/1.0'
      }
    };

    https.get(url, requestOptions, (response) => {
      let data = '';
      response.on('data', (chunk) => { data += chunk; });
      response.on('end', () => {
        try {
          const result = JSON.parse(data);
          if (result.error) {
            console.error('❌ Reverse geocode error from provider:', result.error);
            return res.status(500).json({ success: false, error: result.error });
          }

          // Extract location components
          const address = result.address || {};
          const locationParts = [
            address.city || address.town || address.village,
            address.state || address.region,
            address.country
          ].filter(Boolean);

          const locationName = locationParts.join(', ') || result.display_name || 'Unknown location';

          console.log('✅ Reverse geocode success', locationName);

          res.json({
            success: true,
            location: locationName,
            address: address,
            displayName: result.display_name,
            components: {
              city: address.city || address.town || address.village,
              state: address.state || address.region,
              country: address.country,
              postcode: address.postcode
            }
          });
        } catch (e) {
          console.error('❌ Reverse geocode parse failure', e);
          return res.status(500).json({ success: false, error: 'Failed to parse geocoding response' });
        }
      });
    }).on('error', (err) => {
      console.error('❌ Reverse geocode request failed', err);
      return res.status(500).json({ success: false, error: `Geocoding failed: ${err.message}` });
    });
  } catch (e) {
    console.error('❌ Reverse geocode internal error', e);
    return res.status(500).json({ success: false, error: e.message });
  }
});

// POST - Match spoken location with GPS location
app.post('/api/location/match', async (req, res) => {
  try {
    const { spokenText, gpsLocation, gpsComponents } = req.body || {};
    if (!spokenText || !gpsLocation) {
      return res.status(400).json({ success: false, error: 'Spoken text and GPS location are required' });
    }

    console.log('🗺️ Matching spoken location', { spokenText, gpsLocation });

    // Normalize both texts for comparison
    const normalize = (text) => {
      return text.toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    const spokenNormalized = normalize(spokenText);
    const gpsNormalized = normalize(gpsLocation);

    // Extract key location words from GPS location
    const gpsWords = gpsNormalized.split(',').map((s) => s.trim()).filter((s) => s.length > 2);
    const spokenWords = spokenNormalized.split(/\s+/).filter((s) => s.length > 2);

    const levenshteinDistance = (a, b) => {
      const s1 = a || '';
      const s2 = b || '';
      const len1 = s1.length;
      const len2 = s2.length;
      if (!len1) return len2;
      if (!len2) return len1;
      const matrix = Array.from({ length: len1 + 1 }, () => new Array(len2 + 1).fill(0));
      for (let i = 0; i <= len1; i += 1) matrix[i][0] = i;
      for (let j = 0; j <= len2; j += 1) matrix[0][j] = j;
      for (let i = 1; i <= len1; i += 1) {
        for (let j = 1; j <= len2; j += 1) {
          if (s1[i - 1] === s2[j - 1]) {
            matrix[i][j] = matrix[i - 1][j - 1];
          } else {
            matrix[i][j] = Math.min(
              matrix[i - 1][j] + 1,
              matrix[i][j - 1] + 1,
              matrix[i - 1][j - 1] + 1,
            );
          }
        }
      }
      return matrix[len1][len2];
    };

    const normalizedSimilarity = (a, b) => {
      if (!a || !b) return 0;
      const len = Math.max(a.length, b.length);
      if (len === 0) return 1;
      const distance = levenshteinDistance(a, b);
      return Number((1 - distance / len).toFixed(2));
    };

    const evaluateComponentMatch = (component, threshold = 0.7) => {
      if (!component) {
        return { matched: false, similarity: 0, matchedToken: null };
      }

      const compNorm = normalize(component);
      if (!compNorm) {
        return { matched: false, similarity: 0, matchedToken: null };
      }

      const compactSpoken = spokenNormalized.replace(/\s+/g, '');
      const compactComp = compNorm.replace(/\s+/g, '');

      const matchReasons = [];
      const registerMatch = (reason, similarity = 1, token = component) => {
        matchReasons.push({
          matched: true,
          similarity: Number(Math.min(1, Math.max(0, similarity)).toFixed(2)),
          matchedToken: token,
          reason,
        });
      };

      const prefix = compactComp.slice(0, 5);
      if (prefix && compactSpoken.includes(prefix)) {
        registerMatch('prefix', 1);
      }

      const sequentialMatchCount = (a, b) => {
        if (!a || !b) return 0;
        let i = 0;
        let j = 0;
        let count = 0;
        const aLower = a.toLowerCase();
        const bLower = b.toLowerCase();
        while (i < aLower.length && j < bLower.length) {
          if (aLower[i] === bLower[j]) {
            count += 1;
            i += 1;
            j += 1;
          } else {
            j += 1;
          }
        }
        return count;
      };

      const sequentialScore = sequentialMatchCount(compactComp, compactSpoken);
      if (sequentialScore >= 3) {
        const similarity = sequentialScore / Math.max(compactComp.length, 1);
        registerMatch('sequential', similarity);
      }

      const charDistance = levenshteinDistance(compactComp, compactSpoken);
      if (charDistance <= 5) {
        const similarity = 1 - (charDistance / Math.max(compactComp.length || 1, compactSpoken.length || 1));
        registerMatch('levenshtein', similarity);
      }

      const charSetSimilarity = (a, b) => {
        if (!a || !b) return 0;
        const setA = new Set(a.split(''));
        const setB = new Set(b.split(''));
        let intersection = 0;
        for (const ch of setA) {
          if (setB.has(ch)) intersection += 1;
        }
        return intersection / Math.max(setA.size, setB.size || 1);
      };

      const trigramSimilarity = (a, b) => {
        if (!a || !b) return 0;
        const grams = (str) => {
          const res = [];
          for (let i = 0; i < str.length - 2; i += 1) {
            res.push(str.slice(i, i + 3));
          }
          return res;
        };
        const aGrams = grams(compactComp);
        const bGrams = new Set(grams(compactSpoken));
        if (!aGrams.length || !bGrams.size) return 0;
        let hits = 0;
        for (const g of aGrams) {
          if (bGrams.has(g)) hits += 1;
        }
        return hits / aGrams.length;
      };

      const charSetScore = charSetSimilarity(compactComp, compactSpoken);
      if (charSetScore >= 0.45) {
        registerMatch('charset', charSetScore);
      }

      const trigramScore = trigramSimilarity(compactComp, compactSpoken);
      if (trigramScore >= 0.3) {
        registerMatch('trigram', trigramScore);
      }

      if (spokenNormalized.includes(compNorm)) {
        registerMatch('substring', 1);
      }

      let bestSimilarity = normalizedSimilarity(compNorm, spokenNormalized);
      let matchedToken = null;
      let matched = bestSimilarity >= threshold;

      const compTokens = compNorm.split(' ').filter((t) => t.length > 2);
      for (const token of compTokens) {
        if (spokenNormalized.includes(token)) {
          registerMatch('token-substring', 1, token);
          matched = true;
          matchedToken = token;
          bestSimilarity = 1;
          break;
        }
        const tokenSimilarity = spokenWords.reduce(
          (acc, word) => Math.max(
            acc,
            normalizedSimilarity(token, word),
            levenshteinDistance(token, word) <= 5 ? 1 - (levenshteinDistance(token, word) / Math.max(token.length, word.length || 1)) : 0
          ),
          0,
        );
        if (tokenSimilarity > bestSimilarity) {
          bestSimilarity = tokenSimilarity;
        }
        if (tokenSimilarity >= threshold) {
          matched = true;
          matchedToken = token;
          registerMatch('token-similarity', tokenSimilarity, token);
          break;
        }
      }

      if (!matchReasons.length && bestSimilarity >= threshold) {
        registerMatch('normalized', bestSimilarity, matchedToken || component);
      }

      if (matchReasons.length) {
        matchReasons.sort((a, b) => b.similarity - a.similarity);
        return matchReasons[0];
      }

      return {
        matched,
        similarity: Number(bestSimilarity.toFixed(2)),
        matchedToken,
      };
    };

    const matchedWordsSet = new Set();
    let matchScore = 0;

    const addMatch = (word, weight = 1) => {
      if (!word) return;
      matchScore += weight;
      matchedWordsSet.add(word);
    };

    // Check if any GPS location words appear in spoken text
    for (const gpsWord of gpsWords) {
      if (spokenNormalized.includes(gpsWord)) {
        addMatch(gpsWord, 1);
      }
    }

    let cityMatched = false;
    let stateMatched = false;

    let citySimilarity = 0;
    let stateSimilarity = 0;

    if (gpsComponents) {
      const cityResult = evaluateComponentMatch(gpsComponents.city, 0.7);
      const stateResult = evaluateComponentMatch(gpsComponents.state, 0.75);
      const countryResult = evaluateComponentMatch(gpsComponents.country, 0.6);

      cityMatched = cityResult.matched;
      stateMatched = stateResult.matched;
      citySimilarity = cityResult.similarity;
      stateSimilarity = stateResult.similarity;

      if (cityMatched) {
        addMatch(gpsComponents.city, 2.25);
      }
      if (stateMatched) {
        addMatch(gpsComponents.state, 2);
      }
      if (countryResult.matched) {
        addMatch(gpsComponents.country, 1);
      }
    }

    // Calculate similarity ratio based on matches vs total gps words
    const similarityRatio = gpsWords.length > 0 ? matchScore / gpsWords.length : 0;

    const isMatch = (
      cityMatched ||
      stateMatched ||
      similarityRatio >= 0.3 ||
      matchScore >= 2.5 ||
      citySimilarity >= 0.7 ||
      stateSimilarity >= 0.75
    );

    console.log('🗺️ Location match result', { matchScore, similarityRatio, isMatch, cityMatched, stateMatched, matchedWords: Array.from(matchedWordsSet) });

    res.json({
      success: true,
      matched: isMatch,
      matchScore,
      similarityRatio: Number(similarityRatio.toFixed(2)),
      matchedWords: Array.from(matchedWordsSet),
      cityMatched,
      citySimilarity: Number(citySimilarity.toFixed(2)),
      stateMatched,
      stateSimilarity: Number(stateSimilarity.toFixed(2)),
      spokenText,
      gpsLocation,
    });
  } catch (e) {
    console.error('❌ Location match error', e);
    return res.status(500).json({ success: false, error: e.message });
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    message: 'The requested endpoint does not exist'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 KYC Backend server running on port ${PORT}`);
  console.log(`📍 API Base URL: http://localhost:${PORT}/api`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
});
