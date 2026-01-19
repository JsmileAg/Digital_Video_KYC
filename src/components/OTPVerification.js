import React, { useState, useEffect } from 'react';
import { kycAPI, auditAPI } from '../services/api';

const OTPVerification = ({ onNext, onPrev, phoneNumber }) => {
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes
  const [error, setError] = useState('');
  const [canResend, setCanResend] = useState(false);
  const [otpSentRef, setOtpSentRef] = useState(false); // Prevent double sending

  // Timer for OTP expiry
  useEffect(() => {
    if (otpSent && timeLeft > 0) {
      const timer = setTimeout(() => {
        setTimeLeft(timeLeft - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else if (timeLeft === 0) {
      setCanResend(true);
    }
  }, [otpSent, timeLeft]);

  // Format time display
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const logOtpEvent = async (status, details) => {
    try {
      await auditAPI.logEvent({
        step: 'OTP Verification',
        status,
        sessionId: phoneNumber,
        phoneNumber,
        details,
      });
    } catch (err) {
      console.error('Failed to log OTP event', err);
    }
  };

  // Send OTP
  const sendOTP = async () => {
    if (otpSentRef) return; // Prevent duplicate sends
    
    setIsLoading(true);
    setError('');
    setOtpSentRef(true); // Mark as sending
    
    try {
      const response = await kycAPI.sendOTP(phoneNumber);
      setOtpSent(true);
      setTimeLeft(300); // Reset timer
      setCanResend(false);
      
      // For demo purposes, show the OTP (remove in production)
      if (response.data && response.data.otp) {
        alert(`Your OTP is ${response.data.otp}`);
      }
      
    } catch (error) {
      const message = error.message || 'Failed to send OTP. Please try again.';
      setError(message);
      setOtpSentRef(false); // Reset on error to allow retry
      logOtpEvent('failure', message);
    } finally {
      setIsLoading(false);
    }
  };

  // Verify OTP
  const verifyOTP = async () => {
    if (!otp || otp.length !== 6) {
      setError('Please enter a valid 6-digit OTP');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await kycAPI.verifyOTP(phoneNumber, otp);
      logOtpEvent('success', 'OTP verified successfully');
      alert('OTP verified successfully!');
      onNext(); // Proceed to next step
    } catch (error) {
      const message = error.message || 'Invalid OTP. Please try again.';
      setError(message);
      logOtpEvent('failure', message);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle OTP input change
  const handleOtpChange = (e) => {
    const value = e.target.value.replace(/\D/g, ''); // Only digits
    if (value.length <= 6) {
      setOtp(value);
      setError('');
    }
  };

  // Auto-send OTP when component mounts (with duplicate prevention)
  useEffect(() => {
    if (phoneNumber && !otpSent && !otpSentRef) {
      sendOTP();
    }
  }, [phoneNumber]); // Only depend on phoneNumber

  return (
    <div style={{ padding: '30px', maxWidth: '400px', margin: '0 auto', textAlign: 'center' }}>
      <h2>Verify Your Phone Number</h2>
      
      <div style={{ marginBottom: '20px' }}>
        <p style={{ color: '#666', marginBottom: '10px' }}>
          We've sent a 6-digit OTP to
        </p>
        <p style={{ fontWeight: 'bold', fontSize: '18px', color: '#007bff' }}>
          +91 {phoneNumber}
        </p>
      </div>

      {!otpSent ? (
        <div>
          <p>Sending OTP...</p>
          <div style={{ 
            width: '30px', 
            height: '30px', 
            border: '3px solid #f3f3f3',
            borderTop: '3px solid #007bff',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '20px auto'
          }} />
        </div>
      ) : (
        <div>
          {/* OTP Input */}
          <div style={{ marginBottom: '20px' }}>
            <input
              type="text"
              value={otp}
              onChange={handleOtpChange}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              style={{
                width: '200px',
                padding: '15px',
                fontSize: '24px',
                textAlign: 'center',
                letterSpacing: '8px',
                border: `2px solid ${error ? '#dc3545' : '#ddd'}`,
                borderRadius: '8px',
                outline: 'none'
              }}
              disabled={isLoading}
            />
          </div>

          {/* Error Message */}
          {error && (
            <div style={{
              color: '#dc3545',
              backgroundColor: '#f8d7da',
              padding: '10px',
              borderRadius: '4px',
              marginBottom: '20px',
              border: '1px solid #f5c6cb'
            }}>
              {error}
            </div>
          )}

          {/* Timer */}
          <div style={{ marginBottom: '20px' }}>
            {timeLeft > 0 ? (
              <p style={{ color: '#666' }}>
                OTP expires in: <span style={{ color: '#dc3545', fontWeight: 'bold' }}>
                  {formatTime(timeLeft)}
                </span>
              </p>
            ) : (
              <p style={{ color: '#dc3545' }}>OTP has expired</p>
            )}
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginBottom: '20px' }}>
            <button
              onClick={onPrev}
              disabled={isLoading}
              style={{
                padding: '12px 24px',
                backgroundColor: '#6c757d',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                opacity: isLoading ? 0.7 : 1
              }}
            >
              Back
            </button>
            
            <button
              onClick={verifyOTP}
              disabled={isLoading || !otp || otp.length !== 6 || timeLeft === 0}
              style={{
                padding: '12px 24px',
                backgroundColor: isLoading || !otp || otp.length !== 6 || timeLeft === 0 ? '#6c757d' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: isLoading || !otp || otp.length !== 6 || timeLeft === 0 ? 'not-allowed' : 'pointer',
                opacity: isLoading || !otp || otp.length !== 6 || timeLeft === 0 ? 0.7 : 1
              }}
            >
              {isLoading ? 'Verifying...' : 'Verify OTP'}
            </button>
          </div>

          {/* Resend OTP */}
          <div>
            {canResend || timeLeft === 0 ? (
              <button
                onClick={() => {
                  setOtpSentRef(false); // Reset the flag for resend
                  sendOTP();
                }}
                disabled={isLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#007bff',
                  textDecoration: 'underline',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  fontSize: '14px'
                }}
              >
                {isLoading ? 'Sending...' : 'Resend OTP'}
              </button>
            ) : (
              <p style={{ fontSize: '14px', color: '#666' }}>
                Didn't receive OTP? You can resend in {formatTime(timeLeft)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* CSS for spinner animation */}
      <style jsx>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default OTPVerification;
