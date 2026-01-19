import React, { useState } from "react";

const ConsentPage = ({ onNext, onPrev }) => {
  const [consentGiven, setConsentGiven] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!consentGiven) {
      alert("Please provide your consent to proceed with the video KYC process.");
      return;
    }

    setIsSubmitting(true);
    
    // Simulate processing time
    setTimeout(() => {
      setIsSubmitting(false);
      onNext();
    }, 1000);
  };

  return (
    <div style={{ padding: '30px', maxWidth: '600px', margin: '0 auto' }}>
      <h2 style={{ textAlign: 'center', marginBottom: '30px', color: '#333' }}>
        Video KYC Consent & Instructions
      </h2>
      
      {/* Consent Section */}
      <div style={{ 
        backgroundColor: '#f8f9fa', 
        padding: '20px', 
        borderRadius: '8px', 
        marginBottom: '30px',
        border: '1px solid #dee2e6'
      }}>
        <h3 style={{ color: '#495057', marginBottom: '15px' }}>
          Digital Consent Required
        </h3>
        
        <div style={{ 
          backgroundColor: 'white', 
          padding: '15px', 
          borderRadius: '5px',
          marginBottom: '15px',
          border: '1px solid #e9ecef'
        }}>
          <p style={{ margin: '0 0 10px 0', lineHeight: '1.6' }}>
            By checking the box below, I digitally agree to:
          </p>
          <ul style={{ margin: '10px 0', paddingLeft: '20px', lineHeight: '1.6' }}>
            <li>Allow recording of video during the KYC process</li>
            <li>Use of my documents for identity verification purposes</li>
            <li>Legal verification of my identity through this digital process</li>
            <li>Storage and processing of my personal information as per privacy policy</li>
            <li>Allow live GPS location</li>
          </ul>
        </div>

        <label style={{ 
          display: 'flex', 
          alignItems: 'center', 
          cursor: 'pointer',
          fontSize: '16px',
          fontWeight: '500'
        }}>
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            style={{
              marginRight: '10px',
              width: '18px',
              height: '18px',
              cursor: 'pointer'
            }}
          />
          I agree to the above terms and provide my digital consent
        </label>
      </div>

      {/* Pre-Video Instructions */}
      <div style={{ 
        backgroundColor: '#e7f3ff', 
        padding: '20px', 
        borderRadius: '8px', 
        marginBottom: '30px',
        border: '1px solid #b3d9ff'
      }}>
        <h3 style={{ color: '#0056b3', marginBottom: '15px' }}>
          Pre-Video Instructions
        </h3>
        
        <p style={{ 
          marginBottom: '15px', 
          fontWeight: '500', 
          color: '#333' 
        }}>
          Please ensure you have the following ready before proceeding:
        </p>
        
        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ color: '#0056b3', marginBottom: '10px' }}>
            📄 Documents Required:
          </h4>
          <ul style={{ margin: '0', paddingLeft: '20px', lineHeight: '1.6' }}>
            <li>Original PAN Card (physical copy)</li>
          </ul>
        </div>

        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ color: '#0056b3', marginBottom: '10px' }}>
            🎥 Environment Setup:
          </h4>
          <ul style={{ margin: '0', paddingLeft: '20px', lineHeight: '1.6' }}>
            <li>Sit in a well-lit area with good lighting on your face</li>
            <li>Ensure camera shows your face clearly</li>
            <li>Choose a quiet location with minimal background noise</li>
            <li>Have a stable internet connection</li>
            <li>Keep your phone/device steady during the video call</li>
          </ul>
        </div>

        <div style={{ 
          backgroundColor: '#fff3cd', 
          padding: '10px', 
          borderRadius: '5px',
          border: '1px solid #ffeaa7'
        }}>
          <p style={{ 
            margin: '0', 
            fontSize: '14px', 
            color: '#856404',
            fontWeight: '500'
          }}>
            ⚠️ Important: The video call may take 5-10 minutes. Please ensure you won't be interrupted.
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <form onSubmit={handleSubmit}>
        <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
          <button 
            type="button" 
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
          
          <button 
            type="submit"
            disabled={!consentGiven || isSubmitting}
            style={{
              padding: '12px 25px',
              backgroundColor: (!consentGiven || isSubmitting) ? '#6c757d' : '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: (!consentGiven || isSubmitting) ? 'not-allowed' : 'pointer',
              fontSize: '16px',
              fontWeight: '500',
              opacity: (!consentGiven || isSubmitting) ? 0.7 : 1
            }}
          >
            {isSubmitting ? 'Processing...' : 'Proceed to Video KYC →'}
          </button>
        </div>
      </form>

      {!consentGiven && (
        <p style={{ 
          textAlign: 'center', 
          marginTop: '15px', 
          color: '#dc3545', 
          fontSize: '14px' 
        }}>
          Please provide your consent to proceed
        </p>
      )}
    </div>
  );
};

export default ConsentPage;
