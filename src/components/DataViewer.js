import React, { useState, useEffect } from 'react';
import { kycAPI } from '../services/api';

const DataViewer = () => {
  const [submissions, setSubmissions] = useState([]);
  const [searchId, setSearchId] = useState('');
  const [foundSubmission, setFoundSubmission] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Load all submissions on component mount
  useEffect(() => {
    loadSubmissions();
  }, []);

  const loadSubmissions = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await kycAPI.getAll(1, 100); // Get first 100 records
      setSubmissions(response.data || []);
    } catch (error) {
      console.error('Error loading submissions:', error);
      setError('Failed to load submissions. Please check if the backend server is running.');
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  };

  const searchById = async () => {
    if (!searchId.trim()) {
      alert('Please enter a submission ID');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await kycAPI.getById(searchId.trim());
      setFoundSubmission(response.data);
    } catch (error) {
      console.error('Error searching by ID:', error);
      setFoundSubmission(null);
      if (error.message.includes('not found')) {
        setError(`No submission found with ID: ${searchId}`);
      } else {
        setError('Failed to search. Please check if the backend server is running.');
      }
    } finally {
      setLoading(false);
    }
  };

  const clearAllData = async () => {
    if (window.confirm('Are you sure you want to delete all KYC submissions from the database?')) {
      setLoading(true);
      try {
        const response = await kycAPI.deleteAll();
        setSubmissions([]);
        setFoundSubmission(null);
        alert(`All data cleared! Deleted ${response.deletedCount} records.`);
      } catch (error) {
        console.error('Error clearing data:', error);
        alert('Failed to clear data. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  const deleteSubmission = async (id) => {
    if (window.confirm('Are you sure you want to delete this submission?')) {
      setLoading(true);
      try {
        await kycAPI.deleteById(id);
        await loadSubmissions(); // Reload the list
        setFoundSubmission(null);
        alert('Submission deleted successfully!');
      } catch (error) {
        console.error('Error deleting submission:', error);
        alert('Failed to delete submission. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <h2>KYC Data Management</h2>
      
      {/* Loading Indicator */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '20px', color: '#007bff' }}>
          Loading...
        </div>
      )}
      
      {/* Error Display */}
      {error && (
        <div style={{ 
          backgroundColor: '#f8d7da', 
          color: '#721c24', 
          padding: '10px', 
          borderRadius: '4px', 
          marginBottom: '20px',
          border: '1px solid #f5c6cb'
        }}>
          {error}
        </div>
      )}
      
      {/* Search by ID */}
      <div style={{ marginBottom: '30px', padding: '20px', border: '1px solid #ddd', borderRadius: '5px' }}>
        <h3>Search by ID</h3>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
          <input
            type="text"
            placeholder="Enter submission ID (e.g., KYC_1697123456789_abc123def)"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            style={{
              flex: 1,
              padding: '10px',
              border: '1px solid #ccc',
              borderRadius: '4px'
            }}
          />
          <button
            onClick={searchById}
            style={{
              padding: '10px 20px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Search
          </button>
        </div>
        
        {foundSubmission && (
          <div style={{ backgroundColor: '#f8f9fa', padding: '15px', borderRadius: '4px' }}>
            <h4>Found Submission:</h4>
            <p><strong>ID:</strong> {foundSubmission.id}</p>
            <p><strong>Name:</strong> {foundSubmission.name}</p>
            <p><strong>Date of Birth:</strong> {foundSubmission.dob}</p>
            <p><strong>PAN Card:</strong> {foundSubmission.panCard}</p>
            <p><strong>Phone Number:</strong> {foundSubmission.phoneNumber}</p>
            <p><strong>Submitted At:</strong> {new Date(foundSubmission.submittedAt).toLocaleString()}</p>
            <p><strong>Status:</strong> {foundSubmission.status}</p>
            <button
              onClick={() => deleteSubmission(foundSubmission.id)}
              style={{
                padding: '5px 15px',
                backgroundColor: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                marginTop: '10px'
              }}
            >
              Delete This Submission
            </button>
          </div>
        )}
        
        {searchId && !foundSubmission && !loading && !error && (
          <p style={{ color: 'red' }}>No submission found with ID: {searchId}</p>
        )}
      </div>

      {/* All Submissions */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>All Submissions ({submissions.length})</h3>
          <div>
            <button
              onClick={loadSubmissions}
              style={{
                padding: '8px 16px',
                backgroundColor: '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                marginRight: '10px'
              }}
            >
              Refresh
            </button>
            <button
              onClick={clearAllData}
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Clear All Data
            </button>
          </div>
        </div>
        
        {submissions.length === 0 ? (
          <p>No submissions found.</p>
        ) : (
          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {submissions.map((submission, index) => (
              <div
                key={submission.id}
                style={{
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  padding: '15px',
                  marginBottom: '10px',
                  backgroundColor: '#f8f9fa'
                }}
              >
                <h4>Submission #{index + 1}</h4>
                <p><strong>ID:</strong> {submission.id}</p>
                <p><strong>Name:</strong> {submission.name}</p>
                <p><strong>DOB:</strong> {submission.dob}</p>
                <p><strong>PAN:</strong> {submission.panCard}</p>
                <p><strong>Phone:</strong> {submission.phoneNumber}</p>
                <p><strong>Submitted:</strong> {new Date(submission.submittedAt).toLocaleString()}</p>
                <button
                  onClick={() => deleteSubmission(submission.id)}
                  style={{
                    padding: '5px 15px',
                    backgroundColor: '#dc3545',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer'
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DataViewer;
