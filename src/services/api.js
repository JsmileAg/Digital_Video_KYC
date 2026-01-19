// API service for KYC backend communication

const API_BASE_URL = 'http://localhost:5001/api';

// API utility functions
const apiRequest = async (endpoint, options = {}) => {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, config);
    
    // Check if response is ok before trying to parse JSON
    let data;
    try {
      data = await response.json();
    } catch (jsonError) {
      // If JSON parsing fails, throw a more descriptive error
      throw new Error(`Server returned invalid response (Status: ${response.status})`);
    }

    if (!response.ok) {
      const errorMessage = data.message || data.error || `API request failed with status ${response.status}`;
      throw new Error(errorMessage);
    }

    return data;
  } catch (error) {
    console.error('API Error:', error);
    // If it's a network error (fetch failed completely)
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error('Cannot connect to server. Please ensure the backend is running on port 5001.');
    }
    // Re-throw the error with its message
    throw error;
  }
};

// KYC API functions
export const kycAPI = {
  // Create new KYC submission
  create: async (kycData) => {
    return apiRequest('/kyc', {
      method: 'POST',
      body: JSON.stringify(kycData),
    });
  },

  // Get KYC by ID
  getById: async (id) => {
    return apiRequest(`/kyc/${id}`);
  },

  // Get all KYC submissions
  getAll: async (page = 1, limit = 10) => {
    return apiRequest(`/kyc?page=${page}&limit=${limit}`);
  },

  // Delete KYC by ID
  deleteById: async (id) => {
    return apiRequest(`/kyc/${id}`, {
      method: 'DELETE',
    });
  },

  // Delete all KYC submissions
  deleteAll: async () => {
    return apiRequest('/kyc', {
      method: 'DELETE',
    });
  },

  // Send OTP to phone number
  sendOTP: async (phoneNumber) => {
    return apiRequest('/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    });
  },

  // Verify OTP
  verifyOTP: async (phoneNumber, otp) => {
    return apiRequest('/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, otp }),
    });
  },

  // Health check
  healthCheck: async () => {
    return apiRequest('/health');
  },
};

export const whisperAPI = {
  start: async () => {
    return apiRequest('/whisper/start', { method: 'POST' });
  },
  stop: async () => {
    return apiRequest('/whisper/stop', { method: 'POST' });
  },
  status: async () => {
    return apiRequest('/whisper/status');
  },
  logs: async (limit = 200) => {
    return apiRequest(`/whisper/logs?limit=${limit}`);
  },
  transcribe: async (base64Wav) => {
    try {
      const response = await apiRequest('/whisper/transcribe', {
        method: 'POST',
        body: JSON.stringify({ audio: base64Wav }),
      });
      // Ensure response has success field
      if (response && response.text !== undefined) {
        return { success: true, text: response.text };
      }
      return response;
    } catch (error) {
      console.error('Whisper transcription error:', error);
      throw new Error(error.message || 'Transcription failed');
    }
  },
};

export const locationAPI = {
  reverseGeocode: async (latitude, longitude) => {
    return apiRequest('/location/reverse-geocode', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    });
  },
  match: async (spokenText, gpsLocation, gpsComponents) => {
    return apiRequest('/location/match', {
      method: 'POST',
      body: JSON.stringify({ spokenText, gpsLocation, gpsComponents }),
    });
  },
};

export const auditAPI = {
  logEvent: async (payload = {}) => {
    try {
      const response = await fetch(`${API_BASE_URL}/kyc/log-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        console.error('Audit log API error:', data);
        return null;
      }
      console.log('Audit log saved:', payload.step, payload.status);
      return data;
    } catch (error) {
      console.error('Audit log network error:', error);
      return null;
    }
  },
  getBySession: async (sessionId) => {
    if (!sessionId) return null;
    try {
      return apiRequest(`/kyc/log-event/${sessionId}`);
    } catch (error) {
      console.error('Audit fetch error:', error);
      return null;
    }
  },
};

export default kycAPI;
