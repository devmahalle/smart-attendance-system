import React, { useState, useRef, useEffect } from 'react';
import { registerStudent } from '../services/apiService';

const StudentRegistration = () => {
  // Color palette constants
  const colors = {
    primaryBlue: '#2563eb',
    secondaryBlue: '#3b82f6',
    lightBlue: '#dbeafe',
    extraLightBlue: '#f0f9ff',
    accentBlue: '#1d4ed8',
    white: '#ffffff',
    lightGray: '#f8fafc',
    mediumGray: '#e2e8f0',
    darkGray: '#64748b',
    textDark: '#1e293b',
    textMedium: '#475569',
    successGreen: '#10b981',
    errorRed: '#ef4444'
  };

  const [studentData, setStudentData] = useState({
    studentId: '',
    name: '',
    email: '',
    department: 'Computer Science & Engineering',
    class: 'LY14-CC2',
    semester: 1
  });
  
  const [capturedImages, setCapturedImages] = useState([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [stream, setStream] = useState(null);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // Inline styles
  const styles = {
    container: {
      maxWidth: '1200px',
      margin: '0 auto',
      padding: '2rem',
      background: `linear-gradient(135deg, ${colors.extraLightBlue} 0%, ${colors.white} 100%)`,
      minHeight: '100vh',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    },
    header: {
      textAlign: 'center',
      marginBottom: '3rem',
      padding: '2rem',
      background: colors.white,
      borderRadius: '12px',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
      border: `1px solid ${colors.lightBlue}`
    },
    headerTitle: {
      color: colors.primaryBlue,
      fontSize: '2.5rem',
      fontWeight: '700',
      marginBottom: '1rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '0.5rem'
    },
    headerSubtitle: {
      color: colors.textMedium,
      fontSize: '1.1rem',
      margin: '0'
    },
    content: {
      display: 'grid',
      gap: '2rem',
      gridTemplateColumns: 'repeat(auto-fit, minmax(500px, 1fr))'
    },
    section: {
      background: colors.white,
      padding: '2rem',
      borderRadius: '12px',
      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)',
      border: `1px solid ${colors.lightBlue}`,
      transition: 'transform 0.3s ease, box-shadow 0.3s ease'
    },
    sectionTitle: {
      color: colors.primaryBlue,
      fontSize: '1.5rem',
      fontWeight: '600',
      marginBottom: '1.5rem',
      borderBottom: `2px solid ${colors.lightBlue}`,
      paddingBottom: '0.5rem'
    },
    formGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
      gap: '1.5rem'
    },
    formGroup: {
      marginBottom: '1rem'
    },
    label: {
      display: 'block',
      color: colors.textDark,
      fontSize: '0.9rem',
      fontWeight: '600',
      marginBottom: '0.5rem'
    },
    input: {
      width: '100%',
      padding: '0.75rem 1rem',
      border: `2px solid ${colors.mediumGray}`,
      borderRadius: '8px',
      fontSize: '1rem',
      transition: 'all 0.3s ease',
      background: colors.white,
      color: colors.textDark,
      boxSizing: 'border-box'
    },
    inputFocus: {
      borderColor: colors.primaryBlue,
      outline: 'none',
      boxShadow: `0 0 0 3px ${colors.lightBlue}`
    },
    select: {
      width: '100%',
      padding: '0.75rem 1rem',
      border: `2px solid ${colors.mediumGray}`,
      borderRadius: '8px',
      fontSize: '1rem',
      background: colors.white,
      color: colors.textDark,
      cursor: 'pointer',
      boxSizing: 'border-box'
    },
    cameraContainer: {
      marginTop: '1rem'
    },
    cameraError: {
      background: '#fef2f2',
      border: '1px solid #fecaca',
      padding: '1rem',
      borderRadius: '8px',
      marginBottom: '1rem'
    },
    errorText: {
      color: colors.errorRed,
      marginBottom: '1rem'
    },
    cameraPlaceholder: {
      background: colors.lightGray,
      padding: '3rem',
      textAlign: 'center',
      borderRadius: '12px',
      marginBottom: '1rem',
      border: `2px dashed ${colors.mediumGray}`
    },
    cameraIcon: {
      fontSize: '4rem',
      marginBottom: '1rem',
      color: colors.darkGray
    },
    video: {
      width: '100%',
      maxWidth: '640px',
      height: 'auto',
      borderRadius: '12px',
      border: `3px solid ${colors.primaryBlue}`,
      boxShadow: '0 8px 25px -8px rgba(37, 99, 235, 0.3)'
    },
    cameraControls: {
      display: 'flex',
      gap: '1rem',
      marginTop: '1rem',
      justifyContent: 'center',
      flexWrap: 'wrap'
    },
    button: {
      padding: '0.75rem 1.5rem',
      borderRadius: '8px',
      fontSize: '1rem',
      fontWeight: '600',
      border: 'none',
      cursor: 'pointer',
      transition: 'all 0.3s ease',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.5rem'
    },
    primaryButton: {
      background: colors.primaryBlue,
      color: colors.white,
      boxShadow: '0 2px 4px rgba(37, 99, 235, 0.3)'
    },
    primaryButtonHover: {
      background: colors.accentBlue,
      transform: 'translateY(-2px)',
      boxShadow: '0 4px 8px rgba(37, 99, 235, 0.4)'
    },
    successButton: {
      background: colors.successGreen,
      color: colors.white,
      boxShadow: '0 2px 4px rgba(16, 185, 129, 0.3)'
    },
    dangerButton: {
      background: colors.errorRed,
      color: colors.white,
      boxShadow: '0 2px 4px rgba(239, 68, 68, 0.3)'
    },
    disabledButton: {
      background: colors.mediumGray,
      color: colors.darkGray,
      cursor: 'not-allowed'
    },
    capturedImages: {
      marginTop: '2rem'
    },
    imagesGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
      gap: '1rem',
      marginTop: '1rem'
    },
    imageCard: {
      border: `2px solid ${colors.lightBlue}`,
      borderRadius: '8px',
      overflow: 'hidden',
      background: colors.white,
      boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
    },
    capturedImage: {
      width: '100%',
      height: 'auto',
      display: 'block'
    },
    imageInfo: {
      padding: '0.5rem',
      fontSize: '0.8rem',
      color: colors.textMedium,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center'
    },
    removeButton: {
      background: colors.errorRed,
      color: colors.white,
      border: 'none',
      borderRadius: '50%',
      width: '24px',
      height: '24px',
      cursor: 'pointer',
      fontSize: '16px',
      fontWeight: 'bold'
    },
    requirements: {
      background: colors.extraLightBlue,
      padding: '1.5rem',
      borderRadius: '8px',
      border: `1px solid ${colors.lightBlue}`,
      marginBottom: '2rem'
    },
    requirementsTitle: {
      color: colors.primaryBlue,
      fontSize: '1.1rem',
      fontWeight: '600',
      marginBottom: '1rem'
    },
    requirementsList: {
      listStyle: 'none',
      padding: '0',
      margin: '0'
    },
    requirementItem: {
      color: colors.textMedium,
      marginBottom: '0.5rem',
      paddingLeft: '1.5rem',
      position: 'relative'
    },
    submitButton: {
      width: '100%',
      padding: '1.25rem 2rem',
      fontSize: '1.1rem',
      fontWeight: '700',
      borderRadius: '12px',
      border: 'none',
      cursor: 'pointer',
      transition: 'all 0.3s ease',
      textTransform: 'uppercase',
      letterSpacing: '0.5px'
    }
  };

  // Component logic remains the same...
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.onloadedmetadata = () => {
        setCameraActive(true);
      };
    }
  }, [stream]);

  const startCamera = async () => {
    try {
      setCameraError(null);
      setCameraActive(false);
      
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 640 }, 
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      
      setStream(mediaStream);
      
    } catch (error) {
      console.error('Camera access error:', error);
      setCameraError(error.message);
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setCameraActive(false);
  };

  const captureImage = async () => {
    if (!cameraActive || !videoRef.current || !canvasRef.current || capturedImages.length >= 5) {
      return;
    }
    
    setIsCapturing(true);
    
    try {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const video = videoRef.current;
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      ctx.drawImage(video, 0, 0);
      const imageData = canvas.toDataURL('image/jpeg', 0.9);
      
      setCapturedImages(prev => [...prev, {
        id: Date.now(),
        data: imageData,
        timestamp: new Date().toLocaleString()
      }]);
      
      // Success feedback with blue theme
      const feedback = document.createElement('div');
      feedback.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${colors.successGreen};
        color: white;
        padding: 12px 24px;
        border-radius: 8px;
        z-index: 1000;
        font-weight: 600;
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
      `;
      feedback.textContent = `📸 Image ${capturedImages.length + 1}/5 captured!`;
      document.body.appendChild(feedback);
      setTimeout(() => feedback.remove(), 2000);
      
    } catch (error) {
      console.error('Image capture error:', error);
      alert('Failed to capture image');
    } finally {
      setIsCapturing(false);
    }
  };

  const removeImage = (imageId) => {
    setCapturedImages(prev => prev.filter(img => img.id !== imageId));
  };

  const registerStudentWithFaces = async () => {
    if (!studentData.studentId || !studentData.name) {
      alert('Please fill in Student ID and Name');
      return;
    }

    if (capturedImages.length < 3) {
      alert('Please capture at least 3 face images for better recognition');
      return;
    }

    setIsRegistering(true);

    try {
      const faceImages = capturedImages.map(img => img.data);
      
      const response = await registerStudent({
        ...studentData,
        faceImages
      });

      if (response.success) {
        alert(response.faceRegistered
          ? `Student ${studentData.name} registered successfully!`
          : `Student ${studentData.name} was saved, but face registration failed. Check the ML service before taking attendance.`);
        
        setStudentData({
          studentId: '',
          name: '',
          email: '',
          department: 'Computer Science & Engineering',
          class: 'LY14-CC2',
          semester: 1
        });
        setCapturedImages([]);
        stopCamera();
      } else {
        alert('Registration failed: ' + response.message);
      }

    } catch (error) {
      console.error('Registration error:', error);
      alert('Registration failed: ' + error.message);
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.headerTitle}>➕ Student Registration</h2>
        <p style={styles.headerSubtitle}>Register students with face recognition for automatic attendance</p>
      </div>

      <div style={styles.content}>
        {/* Student Information Form */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>👤 Student Information</h3>
          <div style={styles.formGrid}>
            <div style={styles.formGroup}>
              <label style={styles.label}>Student ID *</label>
              <input
                style={styles.input}
                type="text"
                placeholder="e.g., STU2026001"
                value={studentData.studentId}
                onChange={(e) => setStudentData({...studentData, studentId: e.target.value})}
                onFocus={(e) => e.target.style.borderColor = colors.primaryBlue}
                onBlur={(e) => e.target.style.borderColor = colors.mediumGray}
                required
              />
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>Full Name *</label>
              <input
                style={styles.input}
                type="text"
                placeholder="Enter full name"
                value={studentData.name}
                onChange={(e) => setStudentData({...studentData, name: e.target.value})}
                onFocus={(e) => e.target.style.borderColor = colors.primaryBlue}
                onBlur={(e) => e.target.style.borderColor = colors.mediumGray}
                required
              />
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>Email</label>
              <input
                style={styles.input}
                type="email"
                placeholder="student@example.com"
                value={studentData.email}
                onChange={(e) => setStudentData({...studentData, email: e.target.value})}
                onFocus={(e) => e.target.style.borderColor = colors.primaryBlue}
                onBlur={(e) => e.target.style.borderColor = colors.mediumGray}
              />
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>Department</label>
              <select
                style={styles.select}
                value={studentData.department}
                onChange={(e) => setStudentData({...studentData, department: e.target.value})}
              >
                <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Electronics Engineering">Electronics Engineering</option>
              </select>
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label}>Class</label>
              <select
                style={styles.select}
                value={studentData.class}
                onChange={(e) => setStudentData({...studentData, class: e.target.value})}
              >
                <option value="LY14-CC2">LY14-CC2</option>
                <option value="LY14-CC1">LY14-CC1</option>
                <option value="SY15-CS1">SY15-CS1</option>
                <option value="TY16-CS1">TY16-CS1</option>
              </select>
            </div>
          </div>
        </div>

        {/* Face Capture Section */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>📸 Face Recognition Setup</h3>
          <p style={{color: colors.textMedium, marginBottom: '1.5rem'}}>Capture 3-5 clear face images from different angles</p>

          <div style={styles.cameraContainer}>
            {cameraError && (
              <div style={styles.cameraError}>
                <p style={styles.errorText}>❌ Camera Error: {cameraError}</p>
                <button 
                  onClick={startCamera} 
                  style={{...styles.button, ...styles.primaryButton}}
                >
                  🔄 Retry Camera
                </button>
              </div>
            )}

            {!stream && !cameraError && (
              <div style={styles.cameraPlaceholder}>
                <div style={styles.cameraIcon}>📷</div>
                <p style={{color: colors.textMedium, marginBottom: '1rem'}}>Camera not active</p>
                <button 
                  onClick={startCamera} 
                  style={{...styles.button, ...styles.successButton}}
                >
                  📹 Start Camera
                </button>
              </div>
            )}

            {stream && (
              <>
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline
                  muted
                  style={styles.video}
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                
                <div style={styles.cameraControls}>
                  <button
                    onClick={captureImage}
                    disabled={isCapturing || !cameraActive || capturedImages.length >= 5}
                    style={{
                      ...styles.button,
                      ...(isCapturing || !cameraActive || capturedImages.length >= 5 
                        ? styles.disabledButton 
                        : styles.primaryButton)
                    }}
                  >
                    {isCapturing ? '⏳ Capturing...' : `📸 Capture (${capturedImages.length}/5)`}
                  </button>
                  
                  <button 
                    onClick={stopCamera}
                    style={{...styles.button, ...styles.dangerButton}}
                  >
                    ⏹️ Stop Camera
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Captured Images Display */}
          {capturedImages.length > 0 && (
            <div style={styles.capturedImages}>
              <h4 style={{color: colors.primaryBlue, marginBottom: '1rem'}}>
                📷 Captured Images ({capturedImages.length})
              </h4>
              <div style={styles.imagesGrid}>
                {capturedImages.map((image) => (
                  <div key={image.id} style={styles.imageCard}>
                    <img 
                      src={image.data} 
                      alt="Captured face"
                      style={styles.capturedImage}
                    />
                    <div style={styles.imageInfo}>
                      <span>{image.timestamp}</span>
                      <button 
                        onClick={() => removeImage(image.id)}
                        style={styles.removeButton}
                        title="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Registration Actions */}
        <div style={{...styles.section, gridColumn: '1 / -1'}}>
          <div style={styles.requirements}>
            <h4 style={styles.requirementsTitle}>📋 Requirements</h4>
            <ul style={styles.requirementsList}>
              <li style={styles.requirementItem}>✅ Student ID and Name are required</li>
              <li style={styles.requirementItem}>✅ At least 3 face images needed</li>
              <li style={styles.requirementItem}>✅ Clear, well-lit face images work best</li>
              <li style={styles.requirementItem}>✅ Look directly at camera for each capture</li>
            </ul>
          </div>

          <button
            onClick={registerStudentWithFaces}
            disabled={isRegistering || !studentData.studentId || !studentData.name || capturedImages.length < 3}
            style={{
              ...styles.submitButton,
              ...(isRegistering || !studentData.studentId || !studentData.name || capturedImages.length < 3
                ? styles.disabledButton
                : styles.successButton)
            }}
          >
            {isRegistering ? '⏳ Registering Student...' : '✅ Register Student'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default StudentRegistration;
