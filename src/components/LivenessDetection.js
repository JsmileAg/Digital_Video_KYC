import React, { useState, useRef, useEffect, useCallback } from 'react';
import { whisperAPI, auditAPI } from '../services/api';

const LivenessDetection = ({ onNext, onPrev, phoneNumber }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [sessionId, setSessionId] = useState(null);
  const sessionIdRef = useRef(null);  // Add ref to track sessionId
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const checkIntervalRef = useRef(null);

  const API_BASE_URL = 'http://localhost:5003/api/liveness';

  const logLivenessEvent = async (status, details = {}) => {
    try {
      const phone = phoneNumber || details?.phoneNumber || 'unknown';
      const payload = {
        step: 'Liveness Detection',
        status,
        sessionId: sessionIdRef.current || sessionId || details?.sessionId || null,
        phoneNumber: phone,
        details,
      };
      console.log('Liveness logging event:', status, 'phoneNumber:', phone, payload);
      const result = await auditAPI.logEvent(payload);
      if (result && result.success) {
        console.log('✅ Liveness event logged successfully');
      } else {
        console.warn('⚠️ Liveness event log returned:', result);
      }
    } catch (err) {
      console.error('❌ Liveness log error:', err);
    }
  };

  // Initialize camera
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraReady(true);
      }
    } catch (err) {
      setError('Failed to access camera');
      console.error(err);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  }, []);

  const captureImage = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    
    if (!canvas || !video) return null;
    
    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    return canvas.toDataURL('image/jpeg', 0.9);
  }, []);

  const startLiveness = async () => {
    try {
      setIsProcessing(true);
      
      const response = await fetch(`${API_BASE_URL}/start-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setSessionId(data.sessionId);
        sessionIdRef.current = data.sessionId;  // Also store in ref
        console.log('Session ID saved:', data.sessionId);
        setCurrentQuestion(data.question);
        setMessage(data.message);
        startChecking();
      } else {
        setError(data.error || 'Failed to start liveness check');
      }
    } catch (err) {
      setError('Failed to connect to liveness server');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const startChecking = () => {
    console.log('Starting liveness check interval, sessionId:', sessionId);
    checkIntervalRef.current = setInterval(async () => {
      await checkLiveness();
    }, 250); // Reduced from 1000ms to 250ms for better blink detection
  };

  const stopChecking = () => {
    if (checkIntervalRef.current) {
      clearInterval(checkIntervalRef.current);
      checkIntervalRef.current = null;
    }
  };

  const checkLiveness = async () => {
    try {
      const currentSessionId = sessionIdRef.current;  // Use ref instead of state
      console.log('checkLiveness called with sessionId:', currentSessionId);
      const imageData = captureImage();
      if (!imageData) return;
      
      const response = await fetch(`${API_BASE_URL}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: currentSessionId, image: imageData })
      });
      
      const data = await response.json();
      
      if (data.success) {
        if (data.completed) {
          stopChecking();
          setIsCompleted(true);
          
          if (data.passed) {
            setMessage('✅ Liveness check passed!');
            // Navigate to next page without auto-starting external Whisper process
            setTimeout(() => {
              stopCamera();
              if (typeof onNext === 'function') {
                onNext();
              }
            }, 300);
            logLivenessEvent('success', { question: currentQuestion, sessionId: currentSessionId });
          } else {
            setMessage('❌ Liveness check failed');
            setError('Please try again');
            logLivenessEvent('failure', { question: currentQuestion, sessionId: currentSessionId });
          }
        } else if (data.passed) {
          setMessage(data.message);
          if (data.question) {
            setCurrentQuestion(data.question);
          }
        } else {
          setMessage(data.message);
        }
      }
    } catch (err) {
      console.error('Liveness check error:', err);
      logLivenessEvent('failure', { error: err.message || 'Liveness check error' });
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      stopChecking();
    };
  }, [startCamera, stopCamera]);

  return (
    <div style={{
      padding: '30px',
      maxWidth: '800px',
      margin: '0 auto',
      fontFamily: 'Arial, sans-serif'
    }}>

      <div style={{
        backgroundColor: '#fff3cd',
        padding: '20px',
        borderRadius: '8px',
        marginBottom: '20px',
        border: '1px solid #ffeaa7'
      }}>
        {currentQuestion && (
          <div style={{ fontWeight: 'bold', fontSize: '20px', marginBottom: '10px', color: '#856404' }}>
            {`Please ${currentQuestion}`}
          </div>
        )}
        <div style={{ fontSize: '14px', color: '#856404' }}>
          Follow the instruction shown below
        </div>
      </div>

      <div style={{
        position: 'relative',
        backgroundColor: '#000',
        borderRadius: '8px',
        overflow: 'hidden',
        marginBottom: '20px',
        aspectRatio: '4/3'
      }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </div>

      {message && (
        <div style={{
          padding: '12px',
          backgroundColor: '#d1ecf1',
          color: '#0c5460',
          borderRadius: '5px',
          marginBottom: '15px',
          textAlign: 'center',
          border: '1px solid #bee5eb'
        }}>
          {message}
        </div>
      )}

      {error && (
        <div style={{
          padding: '12px',
          backgroundColor: '#f8d7da',
          color: '#721c24',
          borderRadius: '5px',
          marginBottom: '15px',
          border: '1px solid #f5c6cb'
        }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
        <button
          onClick={onPrev}
          style={{
            padding: '12px 25px',
            backgroundColor: '#6c757d',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            fontSize: '16px'
          }}
        >
          ← Back
        </button>

        {!sessionId && (
          <button
            onClick={startLiveness}
            disabled={isProcessing}
            style={{
              padding: '12px 25px',
              backgroundColor: isProcessing ? '#6c757d' : '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              fontSize: '16px'
            }}
          >
            {isProcessing ? 'Starting...' : 'Start Verification'}
          </button>
        )}

        {isCompleted && !error && (
          <button
            onClick={() => {
              stopCamera();
              onNext();
            }}
            style={{
              padding: '12px 25px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px'
            }}
          >
            Continue →
          </button>
        )}
      </div>
    </div>
  );
};

export default LivenessDetection;

