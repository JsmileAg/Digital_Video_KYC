import React from "react";

const AccessBankPortal = ({ onNext }) => (
  <div style={{ textAlign: 'center', padding: '50px' }}>
    <h1>Welcome to Our Bank</h1>
    <p>Start your banking journey with us</p>
    <button 
      onClick={onNext}
      style={{
        backgroundColor: '#007bff',
        color: 'white',
        padding: '15px 30px',
        fontSize: '18px',
        border: 'none',
        borderRadius: '5px',
        cursor: 'pointer'
      }}
    >
      Open Account
    </button>
  </div>
);

export default AccessBankPortal;

