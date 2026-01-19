import React, { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';

const SignaturePadPage = ({ onPrev, onNext, sessionInfo }) => {
  const canvasRef = useRef(null);
  const [isSigned, setIsSigned] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const hasReferenceSignatures = sessionInfo?.signaturePaths && sessionInfo.signaturePaths.length > 0;

  const handleClear = () => {
    canvasRef.current?.clear();
    setIsSigned(false);
    setResult(null);
    setError('');
  };

  const handleCompare = async () => {
    if (!sessionInfo?.sessionId) {
      setError('Session missing. Please restart the verification process.');
      return;
    }
    if (!hasReferenceSignatures) {
      setError('No PAN signature captured earlier. Please recapture PAN card.');
      return;
    }
    if (!canvasRef.current || canvasRef.current.isEmpty()) {
      setError('Please provide your digital signature first.');
      return;
    }

    try {
      setIsProcessing(true);
      setError('');
      setResult(null);

      const body = {
        sessionId: sessionInfo?.sessionId || null,
        image: canvasRef.current.toDataURL('image/png'),
      };

      const resp = await fetch('http://localhost:5002/api/face-recognition/verify-signature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await resp.json();
      if (!resp.ok || !data.success) {
        throw new Error(data.error || 'Signature comparison failed');
      }

      setResult({
        match: data.matched,
        score: data.score,
        decision: data.decision,
      });
      if (data.matched) {
        setTimeout(() => {
          if (onNext) {
            onNext();
          }
        }, 1200);
      }
    } catch (err) {
      setError(err.message || 'Failed to compare signatures.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBegin = () => {
    setIsSigned(true);
    setResult(null);
    setError('');
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ textAlign: 'center', marginBottom: '12px' }}>Digital Signature Verification</h2>
      <div style={{ marginBottom: '12px', textAlign: 'center', color: '#555' }}>
        Sign below to compare with the PAN signature captured earlier.
      </div>

      {sessionInfo?.signaturePaths?.length ? (
        <div style={{ marginBottom: '12px', fontSize: '14px', textAlign: 'center', color: '#666' }}>
          PAN signature file: {sessionInfo.signaturePaths[0]}
        </div>
      ) : (
        <div style={{ marginBottom: '12px', background: '#fff3cd', border: '1px solid #ffeeba', borderRadius: '6px', padding: '10px', color: '#856404' }}>
          ⚠️ No PAN signature was detected earlier. Please re-run the PAN capture step if needed.
        </div>
      )}

      <div style={{
        border: '1px solid #dee2e6',
        borderRadius: '8px',
        padding: '16px',
        background: '#f8f9fa',
        display: 'flex',
        justifyContent: 'center'
      }}>
        <SignatureCanvas
          ref={canvasRef}
          onBegin={handleBegin}
          penColor="#000000"
          canvasProps={{
            width: 650,
            height: 250,
            className: 'digital-signature-canvas',
            style: { background: '#fff', borderRadius: '4px' },
          }}
        />
      </div>

      <div style={{ marginTop: '12px', textAlign: 'center', fontWeight: 'bold', color: isSigned ? '#28a745' : '#dc3545' }}>
        {isSigned ? 'Signature captured' : 'Canvas empty'}
      </div>

      {result && (
        <div style={{
          marginTop: '12px',
          padding: '12px',
          borderRadius: '8px',
          border: `1px solid ${result.match ? '#c3e6cb' : '#f5c6cb'}`,
          background: result.match ? '#d4edda' : '#f8d7da',
          color: result.match ? '#155724' : '#721c24'
        }}>
          <div><strong>{result.match ? 'Signature Match' : 'Signature Not Matching'}</strong></div>
          {result.score !== null && (
            <div>Score: {result.score.toFixed(4)}</div>
          )}
          {result.decision && (
            <div>Decision: {result.decision}</div>
          )}
        </div>
      )}

      {error && (
        <div style={{
          marginTop: '12px',
          padding: '12px',
          borderRadius: '8px',
          border: '1px solid #f5c6cb',
          background: '#f8d7da',
          color: '#721c24'
        }}>
          {error}
        </div>
      )}

      <div style={{ marginTop: '16px', display: 'flex', gap: '12px', justifyContent: 'center' }}>
        <button
          onClick={handleClear}
          style={{ padding: '10px 18px', background: '#6c757d', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
        >
          Clear
        </button>
        <button
          onClick={handleCompare}
          disabled={isProcessing || !hasReferenceSignatures}
          style={{ padding: '10px 18px', background: (isProcessing || !hasReferenceSignatures) ? '#6c757d' : '#007bff', color: '#fff', border: 'none', borderRadius: '6px', cursor: (isProcessing || !hasReferenceSignatures) ? 'not-allowed' : 'pointer' }}
        >
          {isProcessing ? 'Comparing...' : 'Compare & Save'}
        </button>
        <button
          onClick={onPrev}
          style={{ padding: '10px 18px', background: '#6c757d', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
        >
          ← Back
        </button>
        <button
          onClick={onNext}
          disabled={!result || !result.match}
          style={{ padding: '10px 18px', background: result && result.match ? '#28a745' : '#6c757d', color: '#fff', border: 'none', borderRadius: '6px', cursor: result && result.match ? 'pointer' : 'not-allowed' }}
        >
          Finish →
        </button>
      </div>
    </div>
  );
};

export default SignaturePadPage;
