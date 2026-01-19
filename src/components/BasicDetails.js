import React, { useState } from "react";
import { kycAPI } from "../services/api";

const BasicDetails = ({ onNext, onPrev }) => {
  const [form, setForm] = useState({
    name: "",
    dob: "",
    panCard: "",
    phoneNumber: ""
  });
  const [panValidationMessage, setPanValidationMessage] = useState("Enter valid PAN");
  const [dobError, setDobError] = useState("");

  const validatePan = (panNumber) => {
    const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    return panPattern.test(panNumber);
  };

  const validateDob = (dateString) => {
    if (!dateString) {
      return "Date of birth is required";
    }
    const selectedDate = new Date(dateString);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (selectedDate > today) {
      return "Date of birth cannot be in the future";
    }
    return "";
  };

  const handleDobChange = (e) => {
    const value = e.target.value;
    setForm({ ...form, dob: value });
    setDobError(validateDob(value));
  };

  const handlePanChange = (e) => {
    const panValue = e.target.value.toUpperCase();
    setForm({ ...form, panCard: panValue });

    if (panValue === "") {
      setPanValidationMessage("Enter valid PAN");
    } else if (validatePan(panValue)) {
      setPanValidationMessage("");
    } else {
      setPanValidationMessage("Enter valid PAN");
    }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const dobValidationMessage = validateDob(form.dob);
    setDobError(dobValidationMessage);

    if (
      !form.name ||
      !form.dob ||
      dobValidationMessage ||
      !validatePan(form.panCard) ||
      !form.phoneNumber
    ) {
      alert("Please fill all fields with valid information");
      return;
    }

    setIsSubmitting(true);

    try {
      // Submit to MongoDB via API
      const response = await kycAPI.create({
        name: form.name,
        dob: form.dob,
        panCard: form.panCard,
        phoneNumber: form.phoneNumber
      });

      console.log("Form submitted successfully:", response);
      alert("Form submitted successfully!");

      // Pass phone number and user details to next step
      onNext(form.phoneNumber, {
        name: form.name,
        dob: form.dob,
        panCard: form.panCard
      });
    } catch (error) {
      console.error("Submission error:", error);
      console.error("Error details:", {
        message: error.message,
        name: error.name,
        stack: error.stack
      });

      // Handle specific error messages
      if (error.message.includes('PAN already registered')) {
        alert("This PAN card is already registered in our system.");
      } else if (error.message.includes('Invalid PAN format')) {
        alert("Please enter a valid PAN card number (format: ABCDE1234F).");
      } else if (error.message.includes('Invalid phone number') || error.message.includes('Phone number should be')) {
        alert("Please enter a valid 10-digit phone number.");
      } else if (error.message.includes('Cannot connect to server') || error.message.includes('fetch')) {
        alert("Cannot connect to backend server. Please ensure the server is running on port 5001.\n\nError: " + error.message);
      } else if (error.message.includes('Missing required fields')) {
        alert("Please fill all required fields: Name, Date of Birth, PAN Card, and Phone Number.");
      } else {
        // Show the actual error message instead of generic one
        alert("Failed to submit form.\n\nError: " + error.message + "\n\nPlease check the browser console for more details.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ padding: '30px', maxWidth: '400px', margin: '0 auto' }}>
      <h2>Enter Your Details</h2>
      <form onSubmit={handleSubmit}>

        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px' }}>Full Name:</label>
          <input
            type="text"
            placeholder="Enter your full name"
            required
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid #ccc',
              borderRadius: '4px'
            }}
          />
        </div>

        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px' }}>Date of Birth:</label>
          <input
            type="date"
            required
            value={form.dob}
            onChange={handleDobChange}
            style={{
              width: '100%',
              padding: '10px',
              border: `1px solid ${dobError ? '#dc3545' : '#ccc'}`,
              borderRadius: '4px'
            }}
          />
          {dobError && (
            <div style={{
              color: '#dc3545',
              fontSize: '14px',
              marginTop: '5px',
              textAlign: 'left'
            }}>
              {dobError}
            </div>
          )}
        </div>

        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px' }}>PAN Card Number:</label>
          <input
            type="text"
            placeholder="ABCDE1234F"
            required
            value={form.panCard}
            onChange={handlePanChange}
            maxLength={10}
            style={{
              width: '100%',
              padding: '10px',
              border: `1px solid ${panValidationMessage && form.panCard ? '#dc3545' : '#ccc'}`,
              borderRadius: '4px'
            }}
          />
          {panValidationMessage && (
            <div style={{
              color: '#dc3545',
              fontSize: '14px',
              marginTop: '5px',
              textAlign: 'left'
            }}>
              {panValidationMessage}
            </div>
          )}
        </div>

        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '5px' }}>Phone Number:</label>
          <input
            type="tel"
            placeholder="9876543210"
            required
            value={form.phoneNumber}
            onChange={e => setForm({ ...form, phoneNumber: e.target.value })}
            maxLength={10}
            style={{
              width: '100%',
              padding: '10px',
              border: '1px solid #ccc',
              borderRadius: '4px'
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={onPrev}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Back
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              padding: '10px 20px',
              backgroundColor: isSubmitting ? '#6c757d' : '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              opacity: isSubmitting ? 0.7 : 1
            }}
          >
            {isSubmitting ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default BasicDetails;