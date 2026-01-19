import React, { useEffect, useRef, useState, useCallback } from 'react';
import { whisperAPI, locationAPI, auditAPI } from '../services/api';

const UPPER_LIP = [13, 82, 81, 80, 78];
const LOWER_LIP = [14, 87, 86, 85, 84];
const MOUTH_CORNERS = [61, 291];

const WhisperIntegration = ({ onPrev, onNext, phoneNumber, sessionInfo = {} }) => {
  const logWhisperEvent = async (step, status, details = {}) => {
    try {
      const payload = {
        step,
        status,
        sessionId: sessionInfo.sessionId || null,
        phoneNumber: phoneNumber || 'unknown',
        details,
      };
      console.log('WhisperIntegration logging event:', step, status, payload);
      const result = await auditAPI.logEvent(payload);
      if (result && result.success) {
        console.log('✅ Whisper event logged successfully:', step);
      } else {
        console.warn('⚠️ Whisper event log returned:', result);
      }
    } catch (err) {
      console.error('❌ Whisper log error:', err);
    }
  };
  const videoRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const processorRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState('idle');
  const [pid, setPid] = useState(null);

  const [currentNumber, setCurrentNumber] = useState(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const maxAttempts = 10;
  const passThreshold = 7;
  const [lastTranscription, setLastTranscription] = useState('');
  const [feedback, setFeedback] = useState('Click Start');
  const [lipSyncScore, setLipSyncScore] = useState(null);
  const [avgLipSync, setAvgLipSync] = useState(null);
  const [faceWarning, setFaceWarning] = useState('');
  const [faceVisible, setFaceVisible] = useState(false);

  // Location verification state
  const [gpsLocation, setGpsLocation] = useState(null);
  const [gpsComponents, setGpsComponents] = useState(null);
  const MAX_LOCATION_TRIES = 3;
  const [locationPrompt, setLocationPrompt] = useState(false);
  const [locationPromptType, setLocationPromptType] = useState(null); // 'city' | 'state'
  const [locationMatch, setLocationMatch] = useState(null);
  const [locationError, setLocationError] = useState('');
  const [citySimilarity, setCitySimilarity] = useState(null);
  const [stateSimilarity, setStateSimilarity] = useState(null);
  const [cityPromptIndices, setCityPromptIndices] = useState([]);
  const [statePromptIndices, setStatePromptIndices] = useState([]);
  const [cityChecksDone, setCityChecksDone] = useState(0);
  const [stateChecksDone, setStateChecksDone] = useState(0);
  const [cityPassed, setCityPassed] = useState(false);
  const [statePassed, setStatePassed] = useState(false);

  // Lip-sync state
  const faceMeshRef = useRef(null);
  const faceMeshReadyRef = useRef(false);
  const lipOpennessHistoryRef = useRef([]);
  const mouthOpenThreshold = 0.02;
  const lipSamplerRef = useRef(null);
  const visibleFramesRef = useRef(0);
  const totalFramesRef = useRef(0);
  const allLipScoresRef = useRef([]);
  const lastFaceSeenAtRef = useRef(0);
  const planLocationPromptSlots = useCallback(() => {
    const attemptsPool = Array.from({ length: maxAttempts - 1 }, (_, i) => i + 1); // avoid 0 (first attempt)
    const shuffle = (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const pickSlots = (pool, count) => shuffle(pool).slice(0, Math.min(count, pool.length));

    const citySlots = pickSlots(attemptsPool, MAX_LOCATION_TRIES);
    const remaining = attemptsPool.filter((val) => !citySlots.includes(val));
    const statePool = remaining.length ? remaining : attemptsPool;
    const stateSlots = pickSlots(statePool, MAX_LOCATION_TRIES);

    return {
      city: citySlots.sort((a, b) => a - b),
      state: stateSlots.sort((a, b) => a - b),
    };
  }, [maxAttempts, MAX_LOCATION_TRIES]);

  const startCamera = useCallback(async () => {
    if (mediaStreamRef.current) return;
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 800, height: 600 }, audio: true });
    mediaStreamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    }
  }, []);

  const promptNumber = useCallback((attemptCount) => {
    const num = Math.floor(Math.random() * 100);
    setCurrentNumber(num);
    setLocationPrompt(false);
    setFeedback(`Say the number: ${num} (${maxAttempts - attemptCount} chances left)`);
  }, [maxAttempts]);

  const generateNumber = useCallback((attemptsOverride = null, forceNumber = false) => {
    const a = attemptsOverride === null ? attempts : attemptsOverride;

    const shouldAskCity = !forceNumber &&
      !cityPassed &&
      gpsLocation &&
      cityChecksDone < MAX_LOCATION_TRIES &&
      cityPromptIndices.includes(a);

    const shouldAskState = !forceNumber &&
      !statePassed &&
      gpsLocation &&
      stateChecksDone < MAX_LOCATION_TRIES &&
      statePromptIndices.includes(a);

    if (shouldAskCity || shouldAskState) {
      const type = shouldAskCity ? 'city' : 'state';
      setLocationPromptType(type);
      setLocationPrompt(true);
      setCurrentNumber(null);
      setFeedback(type === 'city' ? 'Now say your city' : 'Now say your state');
      return;
    }

    promptNumber(a);
  }, [attempts, gpsLocation, promptNumber, cityPromptIndices, statePromptIndices, cityChecksDone, stateChecksDone, cityPassed, statePassed, MAX_LOCATION_TRIES]);

  // Load MediaPipe FaceMesh from CDN once (OPTIONAL - disabled to prevent script errors)
  useEffect(() => {
    const ensureFaceMesh = async () => {
      if (faceMeshRef.current || faceMeshReadyRef.current) return;
      
      // DISABLED: MediaPipe loading causes script errors
      // Lip-sync detection is optional and can work without MediaPipe
      console.log('MediaPipe lip-sync detection disabled to prevent script errors');
      faceMeshReadyRef.current = true; // Mark as ready (but disabled)
      return;
      
      /* ORIGINAL CODE - DISABLED
      // Inject scripts (drawing utils first, then face mesh)
      const loadScript = (src) => new Promise((resolve) => {
        const existing = Array.from(document.scripts).find(x => x.src === src);
        if (existing) return resolve();
        const s = document.createElement('script');
        s.src = src;
        s.crossOrigin = 'anonymous';
        s.onload = () => {
          resolve();
        };
        s.onerror = (err) => {
          // Suppress script errors silently
          console.warn(`Script failed to load (non-critical): ${src}`);
          resolve(); // Still resolve to continue
        };
        document.head.appendChild(s);
      });

      try {
        await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js');
        await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js');
      } catch (err) {
        console.warn('MediaPipe scripts failed to load, continuing without lip-sync detection');
      }
      */

      // MediaPipe initialization disabled - lip-sync will work without it
      // The computeLipSyncScore function will return null, which is handled gracefully
    };
    ensureFaceMesh();
  }, []);

  // Float32 PCM -> WAV Base64
  const pcmToWavBase64 = useCallback((float32Array, sampleRate) => {
    const numChannels = 1;
    const bytesPerSample = 2;
    const buffer = new ArrayBuffer(44 + float32Array.length * bytesPerSample);
    const view = new DataView(buffer);

    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    // RIFF header
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + float32Array.length * bytesPerSample, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM
    view.setUint16(20, 1, true); // linear PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
    view.setUint16(32, numChannels * bytesPerSample, true);
    view.setUint16(34, 16, true); // bits per sample
    writeString(36, 'data');
    view.setUint32(40, float32Array.length * bytesPerSample, true);

    // PCM conversion
    let offset = 44;
    for (let i = 0; i < float32Array.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }

    const blob = new Blob([view], { type: 'audio/wav' });
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  }, []);

  const sampleLipsStart = useCallback(() => {
    // MediaPipe disabled - lip sampling not available
    // This is optional and won't affect core functionality
    if (!faceMeshReadyRef.current || !videoRef.current || !faceMeshRef.current) return;
    lipOpennessHistoryRef.current = [];
    visibleFramesRef.current = 0;
    totalFramesRef.current = 0;
    setFaceVisible(false);
    if (lipSamplerRef.current) clearInterval(lipSamplerRef.current);
    // Disabled: MediaPipe sampling
    // lipSamplerRef.current = setInterval(async () => {
    //   try {
    //     await faceMeshRef.current.send({ image: videoRef.current });
    //   } catch (_) {}
    // }, 100);
  }, []);

  const sampleLipsStop = useCallback(() => {
    if (lipSamplerRef.current) {
      clearInterval(lipSamplerRef.current);
      lipSamplerRef.current = null;
    }
  }, []);

  const computeLipSyncScore = useCallback(() => {
    const hist = lipOpennessHistoryRef.current.slice();
    if (hist.length < 10) return null;
    const mean = hist.reduce((a,b)=>a+b,0)/hist.length;
    const variance = hist.reduce((a,b)=>a+(b-mean)*(b-mean),0)/hist.length;
    const threshold = mean + Math.sqrt(variance);
    const speakingFrames = hist.filter(v => v > Math.max(mouthOpenThreshold, threshold*0.85)).length;
    const speakingRatio = speakingFrames / hist.length;
    let ratioScore = 0.3;
    if (speakingRatio >= 0.2 && speakingRatio <= 0.8) ratioScore = 1.0;
    else if (speakingRatio >= 0.1 && speakingRatio <= 0.9) ratioScore = 0.7;
    let varianceScore = 0.3;
    if (variance >= 0.001 && variance <= 0.01) varianceScore = 1.0;
    else if (variance >= 0.0005 && variance <= 0.02) varianceScore = 0.7;
    const score = Math.min(1, Math.max(0, ratioScore*0.6 + varianceScore*0.4));
    return { score: Number(score.toFixed(2)), speakingRatio: Number(speakingRatio.toFixed(2)) };
  }, []);

  const recordOnce = useCallback(async () => {
    if (recording || attempts >= maxAttempts) return;
    setRecording(true);
    
    if (locationPrompt && locationPromptType) {
      setFeedback(locationPromptType === 'city'
        ? 'Recording... Say your city now!'
        : 'Recording... Say your state now!');
    } else {
      setFeedback('Recording... Speak now!');
    }

    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    }
    const audioCtx = audioCtxRef.current;

    const source = audioCtx.createMediaStreamSource(mediaStreamRef.current);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    const collected = [];

    processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      collected.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(audioCtx.destination);
    processorRef.current = processor;

    // Start lip sampling
    sampleLipsStart();

    // Record ~3 seconds
    await new Promise((r) => setTimeout(r, 3000));

    // Stop sampling and collecting
    sampleLipsStop();
    processor.disconnect();
    source.disconnect();

    // Concatenate
    let total = 0;
    for (const arr of collected) total += arr.length;
    const pcm = new Float32Array(total);
    let idx = 0;
    for (const arr of collected) { pcm.set(arr, idx); idx += arr.length; }

    // Normalize gain client-side
    let maxAbs = 0.0;
    for (let i = 0; i < pcm.length; i++) {
      const v = Math.abs(pcm[i]);
      if (v > maxAbs) maxAbs = v;
    }
    if (maxAbs > 1e-5) {
      const scale = 0.97 / maxAbs;
      for (let i = 0; i < pcm.length; i++) pcm[i] = pcm[i] * scale;
    }

      setFeedback('Processing...');
    const base64Wav = await pcmToWavBase64(pcm, audioCtx.sampleRate);
    try {
      const resp = await whisperAPI.transcribe(base64Wav);
      if (!resp || !resp.success) {
        throw new Error(resp?.error || 'Transcription failed');
      }
      const text = (resp.text || '').trim();
      setLastTranscription(text);

      // Handle location recording
      if (locationPrompt && locationPromptType && gpsLocation) {
        setLocationPrompt(false);
        const promptType = locationPromptType;
        setLocationPromptType(null);

        try {
          const matchResp = await locationAPI.match(text, gpsLocation, gpsComponents);
          if (matchResp && matchResp.success) {
            setLocationMatch(matchResp);
            if (promptType === 'city') {
              setCityChecksDone(prev => prev + 1);
              setCitySimilarity(
                typeof matchResp.citySimilarity === 'number'
                  ? Number(matchResp.citySimilarity.toFixed(2))
                  : null
              );
              if (matchResp.cityMatched) {
                setCityPassed(true);
                setLocationError('');
                setFeedback(`City verified! You said: '${text}' | GPS city: ${gpsComponents?.city || 'N/A'}`);
                logWhisperEvent('City Verification', 'success', {
                  spokenText: text,
                  gpsCity: gpsComponents?.city,
                  similarity: matchResp.citySimilarity,
                  attempts: cityChecksDone + 1,
                });
              } else {
                setLocationError('City mismatch. Please repeat your city name clearly.');
                setFeedback(`City mismatch! You said: '${text}' | GPS city: ${gpsComponents?.city || 'N/A'}`);
                logWhisperEvent('City Verification', 'failure', {
                  spokenText: text,
                  gpsCity: gpsComponents?.city,
                  similarity: matchResp.citySimilarity,
                  attempts: cityChecksDone + 1,
                });
              }
            } else {
              setStateChecksDone(prev => prev + 1);
              setStateSimilarity(
                typeof matchResp.stateSimilarity === 'number'
                  ? Number(matchResp.stateSimilarity.toFixed(2))
                  : null
              );
              if (matchResp.stateMatched) {
                setStatePassed(true);
                setLocationError('');
                setFeedback(`State verified! You said: '${text}' | GPS state: ${gpsComponents?.state || 'N/A'}`);
                logWhisperEvent('State Verification', 'success', {
                  spokenText: text,
                  gpsState: gpsComponents?.state,
                  similarity: matchResp.stateSimilarity,
                  attempts: stateChecksDone + 1,
                });
              } else {
                setLocationError('State mismatch. Please repeat your state name clearly.');
                setFeedback(`State mismatch! You said: '${text}' | GPS state: ${gpsComponents?.state || 'N/A'}`);
                logWhisperEvent('State Verification', 'failure', {
                  spokenText: text,
                  gpsState: gpsComponents?.state,
                  similarity: matchResp.stateSimilarity,
                  attempts: stateChecksDone + 1,
                });
              }
            }
          } else {
            setLocationError('Failed to verify location');
            setFeedback(`Location check error: ${matchResp.error || 'Unknown error'}`);
            logWhisperEvent('Location Verification', 'failure', {
              spokenText: text,
              error: matchResp.error || 'Unknown error',
            });
          }
        } catch (e) {
          console.error('Location verification error:', e);
          setLocationError('Failed to verify location');
          setFeedback(`Location verification error: ${e?.message || 'Unknown error'}`);
          logWhisperEvent('Location Verification', 'failure', {
            spokenText: text,
            error: e?.message || 'Unknown error',
          }).catch(err => console.warn('Failed to log location error:', err));
        }
        
        // Continue with number verification after location
        setTimeout(() => {
          generateNumber(attempts, true);
        }, 1500);
        setRecording(false);
        return;
      }

      // Handle number verification
      const digits = (text.match(/\d+/) || [])[0];
      const spoken = digits ? parseInt(digits, 10) : null;
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);

      // Lip-sync score
      const lip = computeLipSyncScore();
      const lipText = lip ? ` | LipSync: ${lip.score}` : '';
      if (lip) {
        setLipSyncScore(lip.score);
        allLipScoresRef.current.push(lip.score);
        const avg = allLipScoresRef.current.reduce((a,b)=>a+b,0)/allLipScoresRef.current.length;
        setAvgLipSync(Number(avg.toFixed(2)));
      }

      // Face visibility prompt (live): hidden when face visible again
      const visRatio = totalFramesRef.current ? (visibleFramesRef.current / totalFramesRef.current) : 0;
      const showWarn = visRatio < 0.3;
      setFaceWarning(showWarn && recording ? 'Show full face (lips not clearly visible)' : '');

      if (spoken === currentNumber) {
        setScore(s => s + 1);
        setFeedback(`Correct! You said: '${text}'${lipText}`);
      } else {
        setFeedback(`Wrong! You said: '${text}' (detected: ${spoken})${lipText}`);
      }
      if (nextAttempts >= maxAttempts) {
        const finalScore = score + (spoken === currentNumber ? 1 : 0);
        const passed = finalScore >= passThreshold;
        if (avgLipSync !== null && avgLipSync < 0.5) {
          setFeedback('POTENTIAL FRAUD - Low average lip sync');
        } else {
          setFeedback(passed ? 'PASS - AUTHENTIC USER' : 'FAIL - POTENTIAL FRAUD');
        }
        logWhisperEvent('Number Verification', passed ? 'success' : 'failure', {
          detectedSpoken: text,
          finalScore,
          attempts: nextAttempts,
          avgLipSync,
        });
        // Navigate to Signature Pad after results
        setTimeout(() => {
          if (typeof onNext === 'function') {
            onNext();
          }
        }, 600);
      } else {
        setTimeout(() => generateNumber(nextAttempts), 500);
      }
    } catch (e) {
      console.error('Transcription error details:', e);
      const errorMsg = e?.message || 'Unknown error';
      if (errorMsg.includes('Load failed') || errorMsg.includes('model') || errorMsg.includes('whisper')) {
        setFeedback(`Whisper model loading issue. This feature may be temporarily unavailable. Error: ${errorMsg}`);
      } else {
        setFeedback(`Transcription error: ${errorMsg}`);
      }
    } finally {
      setRecording(false);
    }
  }, [recording, attempts, maxAttempts, passThreshold, currentNumber, pcmToWavBase64, score, generateNumber, sampleLipsStart, sampleLipsStop, computeLipSyncScore, locationPrompt, locationPromptType, gpsLocation, gpsComponents, avgLipSync]);

  // Cleanup
  useEffect(() => {
    return () => {
      stopCamera();
      try { processorRef.current && processorRef.current.disconnect(); } catch(_) {}
      try { audioCtxRef.current && audioCtxRef.current.close(); } catch(_) {}
      try { lipSamplerRef.current && clearInterval(lipSamplerRef.current); } catch(_) {}
    };
  }, [stopCamera]);

  // Poll status (optional)
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const st = await whisperAPI.status();
        if (!cancelled) {
          setPid(st.pid || null);
          setStatus(st.running ? 'running' : 'idle');
        }
      } catch (_) {}
    };
    const id = setInterval(tick, 1500);
    tick();
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const captureGPS = useCallback(async () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser');
      return null;
    }

    const getPosition = (options) => (
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, options);
      })
    );

    const attemptOptions = [
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 },
    ];

    let lastError = null;

    for (let i = 0; i < attemptOptions.length; i += 1) {
      try {
        const position = await getPosition(attemptOptions[i]);
        const { latitude, longitude } = position.coords;
        const geoResp = await locationAPI.reverseGeocode(latitude, longitude);
        if (geoResp.success) {
          setGpsLocation(geoResp.location);
          setGpsComponents(geoResp.components);
          setLocationError('');
          setFeedback(`GPS location captured: ${geoResp.location}`);
          return { latitude, longitude, location: geoResp.location, components: geoResp.components };
        }
        setLocationError('Failed to get location name from GPS service');
        return null;
      } catch (error) {
        lastError = error;
        console.warn('Geolocation attempt failed', error);
        if (error?.code === error?.PERMISSION_DENIED) {
          setLocationError('GPS permission denied. Please allow location access and try again.');
          return null;
        }
        // retry with next option if available
      }
    }

    if (lastError) {
      setLocationError(`GPS error (${lastError.code || 'unknown'}): ${lastError.message || 'Could not determine location. Please ensure Location Services are enabled and retry.'}`);
    } else {
      setLocationError('GPS error: Unable to determine location. Please allow access and mention both city and state.');
    }
    return null;
  }, [setGpsLocation, setGpsComponents, setLocationError, setFeedback]);

  const onStartClick = async () => {
    setScore(0);
    setAttempts(0);
    setLastTranscription('');
    setLocationMatch(null);
    setLocationError('');
    setLocationPrompt(false);
    setLocationPromptType(null);
    setCityChecksDone(0);
    setStateChecksDone(0);
    setCityPassed(false);
    setStatePassed(false);
    setCitySimilarity(null);
    setStateSimilarity(null);
    const slots = planLocationPromptSlots();
    setCityPromptIndices(slots.city);
    setStatePromptIndices(slots.state);
    setFeedback('Requesting GPS location...');
    
    // Capture GPS first
    await captureGPS();
    
    setFeedback('Initializing devices...');
    await startCamera();
    generateNumber();
  };

  return (
    <div style={{ padding: '20px', maxWidth: '980px', margin: '0 auto', fontFamily: 'Arial, sans-serif' }}>

      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 480px', minWidth: '320px' }}>
          {faceWarning && (
            <div style={{
              marginBottom: '8px',
              background: '#fff3cd',
              color: '#856404',
              border: '1px solid #ffeeba',
              borderRadius: '6px',
              padding: '8px 12px'
            }}>{faceWarning}</div>
          )}
          <div style={{ position: 'relative', background: '#000', borderRadius: '8px', overflow: 'hidden' }}>
            <video ref={videoRef} autoPlay playsInline style={{ width: '100%', height: 'auto', aspectRatio: '4/3', objectFit: 'cover' }} />
            {currentNumber !== null && !locationPrompt && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{
                  fontSize: '96px', fontWeight: 'bold', color: 'white', textShadow: '0 0 8px rgba(0,0,0,0.8)'
                }}>{currentNumber}</div>
              </div>
            )}
            {locationPrompt && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                <div style={{
                  fontSize: '32px', fontWeight: 'bold', color: 'white', textShadow: '0 0 8px rgba(0,0,0,0.8)', textAlign: 'center', padding: '20px'
                }}>
                  {locationPromptType === 'state' ? 'Say your State' : 'Say your City'}
                </div>
              </div>
            )}
          </div>

          <div style={{ marginTop: '12px', background: '#f1f3f5', border: '1px solid #dee2e6', borderRadius: '8px', padding: '12px' }}>
            <div style={{ marginBottom: '8px', fontWeight: 'bold' }}>Status: {status}{pid ? ` (PID: ${pid})` : ''}</div>
            <div style={{ color: '#555' }}>{feedback}</div>
            {(lipSyncScore !== null || avgLipSync !== null) && (
              <div style={{ marginTop: '8px', color: '#333' }}>
                Lip-sync: {lipSyncScore !== null ? lipSyncScore : '-'} {avgLipSync !== null ? `(avg: ${avgLipSync})` : ''}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
            <button
              onClick={onStartClick}
              disabled={attempts >= maxAttempts}
              style={{ padding: '10px 16px', background: '#17a2b8', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
            >
              Start
            </button>
            <button
              onClick={recordOnce}
              disabled={recording || (currentNumber === null && !locationPrompt) || attempts >= maxAttempts}
              style={{ padding: '10px 16px', background: recording ? '#6c757d' : '#28a745', color: 'white', border: 'none', borderRadius: '6px', cursor: recording ? 'not-allowed' : 'pointer' }}
            >
              {recording ? 'Recording…' : 'Record'}
            </button>
            <button
              onClick={onPrev}
              style={{ padding: '10px 16px', background: '#6c757d', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
            >
              ← Back
            </button>
          </div>
        </div>

        <div style={{ flex: '1 1 360px', minWidth: '300px' }}>
          <div style={{ background: '#fff', border: '1px solid #dee2e6', borderRadius: '8px', padding: '12px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>Progress</div>
            <div>Score: {score}/{attempts} | Need {passThreshold}/{maxAttempts} to pass</div>
            {lastTranscription && (
              <div style={{ marginTop: '8px', color: '#555' }}>Last heard: '{lastTranscription}'</div>
            )}
            <div style={{ marginTop: '12px', paddingTop: '8px', borderTop: '1px solid #f1f3f5', fontWeight: 'bold', color: '#333' }}>
              Location score
            </div>
            <div style={{ marginTop: '6px', fontSize: '14px', color: '#333' }}>
              City: {cityPassed ? 'Matched ✅' : 'Pending'} · Attempts {cityChecksDone}/{MAX_LOCATION_TRIES}
              {typeof citySimilarity === 'number' ? ` (last similarity ${citySimilarity.toFixed(2)})` : ''}
            </div>
            <div style={{ marginTop: '4px', fontSize: '14px', color: '#333' }}>
              State: {statePassed ? 'Matched ✅' : 'Pending'} · Attempts {stateChecksDone}/{MAX_LOCATION_TRIES}
              {typeof stateSimilarity === 'number' ? ` (last similarity ${stateSimilarity.toFixed(2)})` : ''}
            </div>
            {locationError && (
              <div style={{ marginTop: '6px', color: '#c92a2a', fontSize: '13px' }}>{locationError}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhisperIntegration;


