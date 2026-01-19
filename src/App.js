import React, { useState } from "react";
import AccessBankPortal from "./components/AccessBankPortal";
import BasicDetails from "./components/BasicDetails";
import OTPVerification from "./components/OTPVerification";
import ConsentPage from "./components/ConsentPage";
import VideoKYC from "./components/VideoKYC";
import LivenessDetection from "./components/LivenessDetection";
import DataViewer from "./components/DataViewer";
import WhisperIntegration from "./components/WhisperIntegration";
import CompletionPage from "./components/CompletionPage";
import ErrorBoundary from "./components/ErrorBoundary";

function App() {
  const [currentPage, setCurrentPage] = useState(0);
  const [showDataViewer, setShowDataViewer] = useState(false);
  const [userPhoneNumber, setUserPhoneNumber] = useState('');
  const [userDetails, setUserDetails] = useState({ name: '', dob: '', panCard: '' });
  const [sessionInfo, setSessionInfo] = useState({ sessionId: null, signaturePaths: [] });

  const pages = [
    AccessBankPortal,
    BasicDetails,
    OTPVerification,
    ConsentPage,
    VideoKYC,
    LivenessDetection,
    WhisperIntegration,
    CompletionPage
  ];

  const CurrentPageComponent = pages[currentPage];

  const goToNextPage = (phoneNumber = null, details = null) => {
    if (phoneNumber) {
      setUserPhoneNumber(phoneNumber);
    }
    if (details) {
      setUserDetails(details);
    }
    if (currentPage < pages.length - 1) {
      setCurrentPage(currentPage + 1);
    }
  };

  const goToPrevPage = () => {
    if (currentPage > 0) {
      setCurrentPage(currentPage - 1);
    }
  };

  if (showDataViewer) {
    return (
      <div style={{ 
        minHeight: '100vh', 
        backgroundColor: '#f8f9fa',
        fontFamily: 'Arial, sans-serif'
      }}>
        <div style={{ padding: '20px', textAlign: 'center' }}>
          <button
            onClick={() => setShowDataViewer(false)}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginBottom: '20px'
            }}
          >
            ← Back to KYC Form
          </button>
        </div>
        <DataViewer />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div style={{ 
        minHeight: '100vh', 
        backgroundColor: '#f8f9fa',
        fontFamily: 'Arial, sans-serif'
      }}>
        <CurrentPageComponent 
          onNext={goToNextPage}
          onPrev={goToPrevPage}
          phoneNumber={userPhoneNumber}
          userDetails={userDetails}
          onSessionData={setSessionInfo}
          sessionInfo={sessionInfo}
        />
      </div>
    </ErrorBoundary>
  );
}

export default App;
