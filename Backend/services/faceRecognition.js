const axios = require('axios');

class FaceRecognitionService {
  constructor() {
    this.mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:5001';
    this.timeout = 60000; // 60 seconds timeout
    this.retryAttempts = 3;
  }

  // Check if ML service is running
  async checkMLServiceHealth() {
    try {
      const response = await axios.get(`${this.mlServiceUrl}/health`, {
        timeout: 5000
      });
      console.log('🤖 ML Service health check:', response.data);
      return response.data.status === 'OK';
    } catch (error) {
      console.error('❌ ML service health check failed:', error.message);
      return false;
    }
  }

  // Process single image for face recognition
  async processImageForAttendance(imageData, confidenceThreshold = 0.6) {
    try {
      console.log('🔍 Processing single image for face recognition...');
      
      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        throw new Error('Face recognition service is unavailable');
      }

      const response = await axios.post(`${this.mlServiceUrl}/process_single_image`, {
        imageData: imageData,
        confidence_threshold: confidenceThreshold
      }, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('🤖 Single image processing result:', {
        success: response.data.success,
        faces_detected: response.data.faces_detected,
        recognized_count: response.data.recognized_students?.length || 0
      });

      return {
        success: response.data.success,
        recognizedStudents: response.data.recognized_students || [],
        faces_detected: response.data.faces_detected || 0,
        unregistered_faces: response.data.unregistered_faces || 0,
        processing_time: response.data.processing_time || 0
      };

    } catch (error) {
      console.error('❌ Face recognition error:', error.message);
      
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          error: 'Face recognition service is not running',
          recognizedStudents: [],
          faces_detected: 0,
          unregistered_faces: 0
        };
      }

      if (error.code === 'ETIMEDOUT') {
        return {
          success: false,
          error: 'Face recognition service timeout',
          recognizedStudents: [],
          faces_detected: 0,
          unregistered_faces: 0
        };
      }

      return {
        success: false,
        error: error.response?.data?.error || error.message || 'Face recognition failed',
        recognizedStudents: [],
        faces_detected: 0,
        unregistered_faces: 0
      };
    }
  }

  // Process multiple images for batch recognition
  async processBatchImages(images, confidenceThreshold = 0.6) {
    try {
      console.log(`🔍 Processing batch of ${images.length} images for face recognition...`);
      
      if (!images || images.length === 0) {
        return {
          success: false,
          error: 'No images provided',
          total_faces_detected: 0,
          recognized_students: [],
          unregistered_faces: 0
        };
      }

      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        throw new Error('Face recognition service is unavailable');
      }

      const response = await axios.post(`${this.mlServiceUrl}/process_batch_images`, {
        images: images,
        confidence_threshold: confidenceThreshold
      }, {
        timeout: this.timeout * 2, // Double timeout for batch processing
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('🤖 Batch processing result:', {
        success: response.data.success,
        total_faces_detected: response.data.total_faces_detected,
        recognized_count: response.data.recognized_students?.length || 0,
        images_processed: response.data.images_processed
      });

      return {
        success: response.data.success,
        total_faces_detected: response.data.total_faces_detected || 0,
        recognized_students: response.data.recognized_students || [],
        unregistered_faces: response.data.unregistered_faces || 0,
        images_processed: response.data.images_processed || images.length,
        processing_time: response.data.processing_time
      };

    } catch (error) {
      console.error('❌ Batch face recognition error:', error.message);
      
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          error: 'Face recognition service is not running',
          total_faces_detected: 0,
          recognized_students: [],
          unregistered_faces: 0
        };
      }

      return {
        success: false,
        error: error.response?.data?.error || error.message || 'Batch face recognition failed',
        total_faces_detected: 0,
        recognized_students: [],
        unregistered_faces: 0
      };
    }
  }

  // Register new student with face encodings
  async registerStudent({ studentId, name, faceImages }) {
    try {
      console.log(`👤 Registering student: ${studentId} (${name}) with ${faceImages.length} face images`);
      
      if (!faceImages || faceImages.length === 0) {
        return {
          success: false,
          message: 'No face images provided'
        };
      }

      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        throw new Error('Face recognition service is unavailable');
      }

      const response = await axios.post(`${this.mlServiceUrl}/register_student`, {
        student_id: studentId,
        name: name,
        face_images: faceImages
      }, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('✅ Student registration result:', response.data);

      return {
        success: response.data.success,
        message: response.data.message,
        encodings_count: response.data.encodings_count || 0
      };

    } catch (error) {
      console.error('❌ Student registration error:', error.message);
      
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Face registration failed'
      };
    }
  }

  // Delete student from face recognition system
  async deleteStudent(studentId) {
    try {
      console.log(`🗑️ Deleting student: ${studentId}`);
      
      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        throw new Error('Face recognition service is unavailable');
      }

      const response = await axios.post(`${this.mlServiceUrl}/delete_student`, {
        student_id: studentId
      }, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('✅ Student deletion result:', response.data);

      return {
        success: response.data.success,
        message: response.data.message
      };

    } catch (error) {
      console.error('❌ Delete student error:', error.message);
      
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to delete student'
      };
    }
  }

  // Get list of registered students from ML service
  async getRegisteredStudents() {
    try {
      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        throw new Error('Face recognition service is unavailable');
      }

      const response = await axios.get(`${this.mlServiceUrl}/get_registered_students`, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      return {
        success: response.data.success,
        students: response.data.students || [],
        total_count: response.data.total_count || 0
      };

    } catch (error) {
      console.error('❌ Get registered students error:', error.message);
      
      return {
        success: false,
        students: [],
        total_count: 0,
        error: error.response?.data?.error || error.message || 'Failed to get registered students'
      };
    }
  }

  // Get face recognition system statistics
  async getSystemStats() {
    try {
      // Check if ML service is available
      const isHealthy = await this.checkMLServiceHealth();
      if (!isHealthy) {
        return {
          success: false,
          stats: {},
          error: 'Face recognition service is unavailable'
        };
      }

      const response = await axios.get(`${this.mlServiceUrl}/system_stats`, {
        timeout: this.timeout,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      return {
        success: true,
        stats: response.data.stats || {}
      };

    } catch (error) {
      console.error('❌ Get system stats error:', error.message);
      
      return {
        success: false,
        stats: {},
        error: error.response?.data?.error || error.message || 'Failed to get system stats'
      };
    }
  }

  // Test ML service connection
  async testConnection() {
    try {
      const startTime = Date.now();
      const response = await axios.get(`${this.mlServiceUrl}/health`, {
        timeout: 5000
      });
      const responseTime = Date.now() - startTime;

      return {
        success: true,
        status: response.data.status,
        responseTime: `${responseTime}ms`,
        registered_students: response.data.registered_students,
        face_encodings: response.data.face_encodings,
        serviceUrl: this.mlServiceUrl
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        serviceUrl: this.mlServiceUrl
      };
    }
  }
}

module.exports = new FaceRecognitionService();
