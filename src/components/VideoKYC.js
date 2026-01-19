import React, { useState, useRef, useEffect, useCallback } from 'react';
import { auditAPI } from '../services/api';

const VideoKYC = ({ onNext, onPrev, phoneNumber, userDetails = {}, onSessionData }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [sessionId, setSessionId] = useState(null);
  const [step, setStep] = useState('init'); // init, pan_capture, reference, verification, complete
  const [isProcessing, setIsProcessing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [matchCount, setMatchCount] = useState(0);
  const [totalChecks, setTotalChecks] = useState(0);
  const [verificationComplete, setVerificationComplete] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [panData, setPanData] = useState(null);
  const verificationIntervalRef = useRef(null);

  const API_BASE_URL = 'http://localhost:5002/api/face-recognition';

  // Initialize camera
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraReady(true);
        setError('');
      }
    } catch (err) {
      setError('Failed to access camera. Please grant camera permissions.');
      console.error('Camera error:', err);
    }
  }, []);

  // Stop camera
  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setCameraReady(false);
    }
  }, []);

  // Capture image from video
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

  const logEvent = async (stepName, status, details = {}) => {
    try {
      // Try multiple sources for phoneNumber
      const phone = phoneNumber || userDetails?.phoneNumber || details?.phoneNumber || 'unknown';
      const payload = {
        step: stepName,
        status,
        sessionId: sessionId || details.sessionId || null,
        phoneNumber: phone,
        details,
      };
      console.log('VideoKYC logging event:', stepName, status, 'phoneNumber:', phone, payload);
      const result = await auditAPI.logEvent(payload);
      if (result && result.success) {
        console.log('✅ Event logged successfully:', stepName);
      } else {
        console.warn('⚠️ Event log returned:', result);
      }
    } catch (err) {
      console.error('❌ VideoKYC log error:', err);
    }
  };

  // Start verification session
  const startSession = async () => {
    try {
      setIsProcessing(true);
      setError('');
      
      const response = await fetch(`${API_BASE_URL}/start-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          phoneNumber,
          userName: userDetails.name,
          userDob: userDetails.dob,
          userPan: userDetails.panCard
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setSessionId(data.sessionId);
        if (typeof onSessionData === 'function') {
          onSessionData(prev => ({
            ...prev,
            sessionId: data.sessionId || prev.sessionId
          }));
        }
        setStep('pan_capture');
        setMessage('Position your PAN card clearly in front of the camera');
      } else {
        setError(data.error || 'Failed to start session');
      }
    } catch (err) {
      setError('Failed to connect to face recognition server');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Capture PAN card
  const capturePAN = async () => {
    try {
      setIsProcessing(true);
      setError('');
      setMessage('Processing PAN card...');
      
      const imageData = captureImage();
      if (!imageData) {
        setError('Failed to capture image');
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}/capture-pan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, image: imageData })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setPanData(data);
        if (typeof onSessionData === 'function') {
          onSessionData(prev => ({
            ...prev,
            sessionId: sessionId || prev.sessionId,
            signaturePaths: data.signaturePaths || prev.signaturePaths || []
          }));
        }
        setStep('reference');
        setMessage('PAN verified! Now position your face in the center');
        logEvent('PAN Details Match', 'success', {
          panNumber: data.panNumber,
          name: data.name,
          dob: data.dob,
        });
      } else {
        const message = data.error || 'Failed to process PAN card';
        setError(message);
        logEvent('PAN Details Match', 'failure', { error: message });
      }
    } catch (err) {
      const message = 'Failed to process PAN card';
      setError(message);
      console.error(err);
      logEvent('PAN Details Match', 'failure', { error: err.message || message });
    } finally {
      setIsProcessing(false);
    }
  };

  // Capture reference image
  const captureReference = async () => {
    try {
      setIsProcessing(true);
      setError('');
      setMessage('Processing reference image...');
      
      const imageData = captureImage();
      if (!imageData) {
        setError('Failed to capture image');
        return;
      }
      
      const response = await fetch(`${API_BASE_URL}/capture-reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, image: imageData })
      });
      
      const data = await response.json();
      
      if (data.success && data.faceDetected) {
        setStep('verification');
        setMessage('Reference captured! Starting live verification...');
        startContinuousVerification();
      } else {
        setError(data.error || 'No face detected. Please try again.');
      }
    } catch (err) {
      setError('Failed to capture reference image');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Start continuous verification
  const startContinuousVerification = () => {
    let checkCount = 0;
    const maxChecks = 10;
    
    verificationIntervalRef.current = setInterval(async () => {
      if (checkCount >= maxChecks) {
        stopContinuousVerification();
        completeVerification();
        return;
      }
      
      checkCount++;
      await performVerification();
    }, 2000);
  };

  // Stop continuous verification
  const stopContinuousVerification = () => {
    if (verificationIntervalRef.current) {
      clearInterval(verificationIntervalRef.current);
      verificationIntervalRef.current = null;
    }
  };

  // Perform single verification
  const performVerification = async () => {
    try {
      const imageData = captureImage();
      if (!imageData) return;
      
      const response = await fetch(`${API_BASE_URL}/verify-face`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, image: imageData })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setMatchCount(data.matchCount);
        setTotalChecks(data.totalChecks);
        
        if (data.matched) {
          setMessage(`✓ Face matched with PAN photo! (${data.matchCount}/${data.totalChecks})`);
        } else {
          setMessage(`Verifying against PAN... (${data.matchCount}/${data.totalChecks})`);
        }
        
        if (data.verificationComplete) {
          stopContinuousVerification();
          completeVerification();
        }
      }
    } catch (err) {
      console.error('Verification error:', err);
    }
  };

  // Complete verification
  const completeVerification = async () => {
    try {
      stopContinuousVerification();
      setIsProcessing(true);
      
      const response = await fetch(`${API_BASE_URL}/complete-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setVerificationComplete(true);
        setStep('complete');
        
        if (data.verificationPassed) {
          setMessage(`✓ Verification Successful! Face matches with PAN card photo. (${data.matchCount}/${data.totalChecks} matches, ${data.successRate}% success rate)`);
          logEvent('Face Match', 'success', {
            matchCount: data.matchCount,
            totalChecks: data.totalChecks,
            successRate: data.successRate,
          });
        } else {
          setMessage(`✗ Verification Failed. (${data.matchCount}/${data.totalChecks} matches, ${data.successRate}% success rate)`);
          setError('Face does not match PAN card photo. Please try again or contact support.');
          logEvent('Face Match', 'failure', {
            matchCount: data.matchCount,
            totalChecks: data.totalChecks,
            successRate: data.successRate,
          });
        }
      }
    } catch (err) {
      setError('Failed to complete verification');
      console.error(err);
      logEvent('Face Match', 'failure', { error: err.message || 'Failed to complete verification' });
    } finally {
      setIsProcessing(false);
    }
  };

  // Initialize on mount
  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      stopContinuousVerification();
    };
  }, [startCamera, stopCamera]);

  return (
    <div style={{
      padding: '30px',
      maxWidth: '800px',
      margin: '0 auto',
      fontFamily: 'Arial, sans-serif'
    }}>
      <h2 style={{ textAlign: 'center', marginBottom: '30px', color: '#333' }}>
        Video KYC - PAN Verification with Face Recognition
      </h2>

      {/* Status Bar */}
      <div style={{
        backgroundColor: step === 'complete' ? '#d4edda' : '#e7f3ff',
        padding: '15px',
        borderRadius: '8px',
        marginBottom: '20px',
        border: `1px solid ${step === 'complete' ? '#c3e6cb' : '#b3d9ff'}`
      }}>
        <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>
          Status: {step === 'init' && 'Initializing'}
          {step === 'pan_capture' && 'Capture PAN Card'}
          {step === 'reference' && 'Capture Your Face'}
          {step === 'verification' && 'Verifying Against PAN Photo'}
          {step === 'complete' && 'Verification Complete'}
        </div>
        {panData && (
          <div style={{ fontSize: '14px', color: '#666', marginTop: '10px' }}>
            <div>✓ PAN: {panData.panNumber}</div>
            {panData.name && <div>✓ Name: {panData.name}</div>}
            {panData.dob && <div>✓ DOB: {panData.dob}</div>}
          </div>
        )}
        {matchCount > 0 && (
          <div style={{ fontSize: '14px', color: '#666', marginTop: '10px' }}>
            Face Matches: {matchCount} / {totalChecks} checks
          </div>
        )}
      </div>

      {/* Video Container */}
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
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover'
          }}
        />
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        
        {/* Overlay Guide */}
        {step !== 'complete' && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: step === 'pan_capture' ? '400px' : '250px',
            height: step === 'pan_capture' ? '250px' : '330px',
            border: '3px solid rgba(255, 255, 255, 0.8)',
            borderRadius: step === 'pan_capture' ? '10px' : '50%',
            pointerEvents: 'none'
          }} />
        )}
        
        {/* Live indicator */}
        {cameraReady && step !== 'complete' && (
          <div style={{
            position: 'absolute',
            top: '10px',
            left: '10px',
            backgroundColor: 'rgba(220, 53, 69, 0.9)',
            color: 'white',
            padding: '5px 10px',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold'
          }}>
            ● LIVE
          </div>
        )}
        
        {/* Step indicator */}
        {step !== 'init' && step !== 'complete' && (
          <div style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            color: 'white',
            padding: '8px 12px',
            borderRadius: '4px',
            fontSize: '14px'
          }}>
            {step === 'pan_capture' && '📄 PAN Card'}
            {step === 'reference' && '👤 Your Face'}
            {step === 'verification' && '🔄 Verifying'}
          </div>
        )}
      </div>

      {/* Messages */}
      {message && (
        <div style={{
          padding: '12px',
          backgroundColor: '#d1ecf1',
          color: '#0c5460',
          borderRadius: '5px',
          marginBottom: '15px',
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

      {/* Instructions */}
      {step === 'init' && (
        <div style={{
          backgroundColor: '#fff3cd',
          padding: '15px',
          borderRadius: '8px',
          marginBottom: '20px',
          border: '1px solid #ffeaa7'
        }}>
          <strong>Instructions:</strong>
          <ul style={{ margin: '10px 0', paddingLeft: '20px' }}>
            <li>Have your physical PAN card ready</li>
            <li>Ensure you are in a well-lit area</li>
            <li>Position your face within the circle guide</li>
            <li>Remove any face coverings (masks, sunglasses)</li>
          </ul>
        </div>
      )}

      {step === 'pan_capture' && (
        <div style={{
          backgroundColor: '#d4edda',
          padding: '15px',
          borderRadius: '8px',
          marginBottom: '20px',
          border: '1px solid #c3e6cb'
        }}>
          <strong>📄 PAN Card Capture:</strong>
          <ul style={{ margin: '10px 0', paddingLeft: '20px' }}>
            <li>Hold your PAN card horizontally</li>
            <li>Ensure all text is clearly visible</li>
            <li>Avoid glare and shadows</li>
            <li>Keep the card within the rectangular guide</li>
          </ul>
        </div>
      )}

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
        {step !== 'complete' && (
          <button
            onClick={onPrev}
            style={{
              padding: '12px 25px',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            ← Back
          </button>
        )}

        {step === 'init' && cameraReady && (
          <button
            onClick={startSession}
            disabled={isProcessing}
            style={{
              padding: '12px 25px',
              backgroundColor: isProcessing ? '#6c757d' : '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: isProcessing ? 'not-allowed' : 'pointer',
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            {isProcessing ? 'Starting...' : 'Start Verification'}
          </button>
        )}

        {step === 'pan_capture' && !isProcessing && (
          <button
            onClick={capturePAN}
            style={{
              padding: '12px 25px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            📄 Capture PAN Card
          </button>
        )}

        {step === 'reference' && !isProcessing && (
          <button
            onClick={captureReference}
            style={{
              padding: '12px 25px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            📸 Capture My Face
          </button>
        )}

        {step === 'complete' && verificationComplete && (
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
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            Complete KYC →
          </button>
        )}
      </div>
    </div>
  );
};

export default VideoKYC;

