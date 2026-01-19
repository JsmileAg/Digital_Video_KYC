import React from 'react';

const CompletionPage = () => {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f4f7fb',
      fontFamily: 'Arial, sans-serif',
      padding: '20px'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '10px',
        padding: '40px',
        maxWidth: '520px',
        width: '100%',
        textAlign: 'center',
        boxShadow: '0 20px 60px rgba(15, 23, 42, 0.15)'
      }}>
        <div style={{ fontSize: '60px', marginBottom: '20px' }}>✅</div>
        <h1 style={{ marginBottom: '12px', color: '#0f172a' }}>Thank you!</h1>
        <p style={{ fontSize: '16px', color: '#475569', lineHeight: 1.6 }}>
          Your Video KYC has been completed successfully. Our team is reviewing your submission.
          We’ll update you with the next steps shortly.
        </p>
        <div style={{
          marginTop: '24px',
          padding: '16px',
          borderRadius: '8px',
          background: '#eef2ff',
          color: '#4338ca',
          fontSize: '15px'
        }}>
          KYC Status: <strong>In Review</strong>
        </div>
      </div>
    </div>
  );
};

export default CompletionPage;

