import axios from 'axios';

// API Configuration
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5002/api';

// Create axios instance with enhanced configuration
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    if (process.env.NODE_ENV === 'development') {
      console.log(`🚀 API Request: ${config.method?.toUpperCase()} ${config.url}`, {
        baseURL: config.baseURL,
        fullURL: `${config.baseURL}${config.url}`,
        params: config.params,
        data: config.data ? 'Data included' : 'No data'
      });
    }

    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    console.error('❌ Request interceptor error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    if (process.env.NODE_ENV === 'development') {
      console.log(`✅ API Response: ${response.config.method?.toUpperCase()} ${response.config.url}`, {
        status: response.status,
        data: response.data,
        success: response.data?.success
      });
    }
    return response;
  },
  (error) => {
    console.error(`❌ API Error: ${error.config?.method?.toUpperCase()} ${error.config?.url}`, {
      status: error.response?.status,
      statusText: error.response?.statusText,
      message: error.response?.data?.message || error.message,
      responseData: error.response?.data,
      fullError: error
    });

    if (error.response?.status === 401) {
      localStorage.removeItem('authToken');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

// ============ ATTENDANCE API CALLS ============

export const captureAttendance = async (data) => {
  try {
    console.log('📸 Capturing attendance:', { classId: data.classId, hasImage: !!data.imageData });

    const response = await api.post('/attendance/capture', data, {
      timeout: 45000 // 45 seconds for camera processing
    });

    console.log('✅ Attendance captured successfully:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Capture attendance error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to process camera capture'
    };
  }
};

export const uploadPhotosForAttendance = async (data) => {
  try {
    // Validate input data
    if (!data.images || !Array.isArray(data.images) || data.images.length === 0) {
      throw Object.assign(new Error('No images provided for upload'), { success: false, message: 'No images provided for upload' });
    }

    if (!data.classId) {
      throw Object.assign(new Error('Class ID is required'), { success: false, message: 'Class ID is required' });
    }

    console.log('📤 Uploading photos for attendance:', {
      imagesCount: data.images.length,
      classId: data.classId,
      uploadType: data.uploadType
    });

    const response = await api.post('/attendance/upload', data, {
      timeout: 120000, // 2 minutes for batch processing
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          console.log(`📊 Upload Progress: ${percentCompleted}%`);
        }
      }
    });

    console.log('✅ Upload successful:', {
      success: response.data.success,
      recognizedCount: response.data.results?.recognizedStudents?.length || 0
    });

    return response.data;
  } catch (error) {
    console.error('❌ Upload photos error:', error);

    // Enhanced error handling
    if (error.code === 'ECONNABORTED') {
      throw Object.assign(new Error('Upload timeout - please try with fewer images or check your connection'), {
        success: false,
        message: 'Upload timeout - please try with fewer images or check your connection'
      });
    }

    if (error.response?.status === 413) {
      throw Object.assign(new Error('Files too large - please reduce image sizes or upload fewer images'), {
        success: false,
        message: 'Files too large - please reduce image sizes or upload fewer images'
      });
    }

    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to upload photos'
    };
  }
};

export const uploadPhotosMultipart = async (formData) => {
  try {
    console.log('📤 Uploading photos via multipart');

    const response = await api.post('/attendance/upload-files', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 120000,
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          console.log(`📊 File Upload Progress: ${percentCompleted}%`);
        }
      }
    });

    console.log('✅ Multipart upload successful:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Multipart upload error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to upload files'
    };
  }
};

export const getAttendanceData = async (classId, date) => {
  try {
    if (!classId) {
      throw Object.assign(new Error('Class ID is required'), { success: false, message: 'Class ID is required' });
    }

    const params = date ? { date } : {};
    console.log('🔄 Getting live attendance data:', { classId, date });

    const response = await api.get(`/attendance/live/${classId}`, { params });

    console.log('✅ Live attendance data retrieved:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Get attendance data error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to fetch attendance data'
    };
  }
};

export const getAttendanceStats = async (classId, options = {}) => {
  try {
    if (!classId) {
      throw Object.assign(new Error('Class ID is required'), { success: false, message: 'Class ID is required' });
    }

    console.log('📊 Getting attendance stats:', { classId, options });

    const response = await api.get(`/attendance/stats/${classId}`, {
      params: options
    });

    console.log('✅ Attendance stats retrieved:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Get attendance stats error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to fetch attendance statistics'
    };
  }
};

export const markManualAttendance = async (data) => {
  try {
    console.log('✏️ Marking manual attendance:', data);

    const response = await api.post('/attendance/manual', data);

    console.log('✅ Manual attendance marked:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Mark manual attendance error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to mark manual attendance'
    };
  }
};

export const updateAttendanceRecord = async (attendanceId, data) => {
  try {
    console.log('🔄 Updating attendance record:', attendanceId);

    const response = await api.put(`/attendance/${attendanceId}`, data);

    console.log('✅ Attendance record updated:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Update attendance record error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to update attendance record'
    };
  }
};

export const deleteAttendanceRecord = async (attendanceId) => {
  try {
    console.log('🗑️ Deleting attendance record:', attendanceId);

    const response = await api.delete(`/attendance/${attendanceId}`);

    console.log('✅ Attendance record deleted:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Delete attendance record error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to delete attendance record'
    };
  }
};

// ============ STUDENTS API CALLS ============

export const registerStudent = async (studentData) => {
  try {
    // Validate required fields
    if (!studentData.studentId || !studentData.name) {
      throw Object.assign(new Error('Student ID and name are required'), { success: false, message: 'Student ID and name are required' });
    }

    console.log('👤 Registering student:', {
      studentId: studentData.studentId,
      name: studentData.name,
      hasFaceImages: !!studentData.faceImages
    });

    const response = await api.post('/students/register', studentData, {
      timeout: 90000 // 90 seconds for face encoding
    });

    console.log('✅ Student registered successfully:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Register student error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to register student'
    };
  }
};

export const getStudents = async (classId) => {
  try {
    console.log(`🔄 Getting students for class: ${classId}`);

    // Try multiple possible endpoints
    const endpoints = [
      `/students/class/${classId}`,
      `/students?classId=${classId}`,
      `/students/${classId}`,
      '/students'
    ];

    let response = null;
    let lastError = null;

    for (const endpoint of endpoints) {
      try {
        console.log(`🔍 Trying endpoint: ${endpoint}`);
        response = await api.get(endpoint);

        if (response.data) {
          console.log(`✅ Successfully got data from: ${endpoint}`, response.data);
          break;
        }
      } catch (err) {
        console.log(`⚠️ Endpoint ${endpoint} failed:`, err.response?.status, err.response?.data);
        lastError = err;
        continue;
      }
    }

    if (!response) {
      throw lastError || new Error('All student endpoints failed');
    }

    // Handle different response formats
    let students = [];
    const data = response.data;

    if (Array.isArray(data)) {
      students = data;
    } else if (data.students && Array.isArray(data.students)) {
      students = data.students;
    } else if (data.data && Array.isArray(data.data)) {
      students = data.data;
    } else if (data.success && data.students) {
      students = data.students;
    }

    console.log(`📊 Processed students data:`, {
      originalFormat: typeof data,
      studentsFound: students.length,
      sampleStudent: students[0] || null
    });

    return {
      success: true,
      students: students,
      message: `Found ${students.length} students`
    };

  } catch (error) {
    console.error('❌ Get students error:', error);
    return {
      success: false,
      students: [],
      message: error.response?.data?.message || error.message || 'Failed to fetch students',
      error: error.response?.data || error.message
    };
  }
};

export const getStudentById = async (studentId) => {
  try {
    console.log('👤 Getting student by ID:', studentId);

    const response = await api.get(`/students/${studentId}`);

    console.log('✅ Student retrieved:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Get student by ID error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to fetch student details'
    };
  }
};

export const updateStudent = async (studentId, studentData) => {
  try {
    console.log('🔄 Updating student:', studentId);

    const response = await api.put(`/students/${studentId}`, studentData);

    console.log('✅ Student updated:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Update student error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to update student'
    };
  }
};

export const deleteStudent = async (studentId) => {
  try {
    console.log('🗑️ Deleting student:', studentId);

    const response = await api.delete(`/students/${studentId}`);

    console.log('✅ Student deleted:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Delete student error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to delete student'
    };
  }
};

export const bulkImportStudents = async (csvData) => {
  try {
    console.log('📥 Bulk importing students');

    const response = await api.post('/students/bulk-import', csvData, {
      timeout: 120000 // 2 minutes for bulk processing
    });

    console.log('✅ Bulk import completed:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Bulk import students error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to import students'
    };
  }
};

// ============ ATTENDANCE DATA API CALLS ============

export const getMonthlyAttendance = async (classId, month, year) => {
  try {
    console.log(`🔄 Getting monthly attendance:`, { classId, month, year });

    const endpoints = [
      `/attendance/monthly?classId=${classId}&month=${month}&year=${year}`,
      `/attendance/monthly/${classId}?month=${month}&year=${year}`,
      `/attendance/monthly/${classId}/${month}/${year}`,
      `/attendance?classId=${classId}&month=${month}&year=${year}&type=monthly`
    ];

    let response = null;
    let lastError = null;

    for (const endpoint of endpoints) {
      try {
        console.log(`🔍 Trying attendance endpoint: ${endpoint}`);
        response = await api.get(endpoint);

        if (response.data) {
          console.log(`✅ Successfully got attendance from: ${endpoint}`, response.data);
          break;
        }
      } catch (err) {
        console.log(`⚠️ Attendance endpoint ${endpoint} failed:`, err.response?.status);
        lastError = err;
        continue;
      }
    }

    if (!response) {
      throw lastError || new Error('All attendance endpoints failed');
    }

    // Handle different response formats
    const data = response.data;
    let attendance = [];
    let students = [];
    let statistics = {};

    if (Array.isArray(data)) {
      attendance = data;
    } else if (data.attendance) {
      attendance = data.attendance;
      students = data.students || [];
      statistics = data.statistics || {};
    } else if (data.data) {
      attendance = data.data;
    }

    return {
      success: true,
      attendance: attendance,
      students: students,
      statistics: statistics
    };

  } catch (error) {
    console.error('❌ Get monthly attendance error:', error);
    return {
      success: false,
      attendance: [],
      students: [],
      statistics: {},
      message: error.response?.data?.message || error.message || 'Failed to fetch monthly attendance'
    };
  }
};

export const getDailyAttendance = async (classId, date) => {
  try {
    console.log(`🔄 Getting daily attendance:`, { classId, date });

    const endpoints = [
      `/attendance/daily?classId=${classId}&date=${date}`,
      `/attendance/daily/${classId}?date=${date}`,
      `/attendance/daily/${classId}/${date}`,
      `/attendance?classId=${classId}&date=${date}&type=daily`
    ];

    let response = null;
    let lastError = null;

    for (const endpoint of endpoints) {
      try {
        console.log(`🔍 Trying daily attendance endpoint: ${endpoint}`);
        response = await api.get(endpoint);

        if (response.data) {
          console.log(`✅ Successfully got daily attendance from: ${endpoint}`, response.data);
          break;
        }
      } catch (err) {
        console.log(`⚠️ Daily attendance endpoint ${endpoint} failed:`, err.response?.status);
        lastError = err;
        continue;
      }
    }

    if (!response) {
      throw lastError || new Error('All daily attendance endpoints failed');
    }

    const data = response.data;
    let attendance = [];
    let students = [];
    let statistics = {};

    if (Array.isArray(data)) {
      attendance = data;
    } else if (data.attendance) {
      attendance = data.attendance;
      students = data.students || [];
      statistics = data.statistics || {};
    }

    return {
      success: true,
      attendance: attendance,
      students: students,
      statistics: statistics
    };

  } catch (error) {
    console.error('❌ Get daily attendance error:', error);
    return {
      success: false,
      attendance: [],
      students: [],
      statistics: {},
      message: error.response?.data?.message || error.message || 'Failed to fetch daily attendance'
    };
  }
};

// ============ REPORTS/EXCEL API CALLS ============

export const generateDailySheet = async (data) => {
  try {
    if (!data.classId) {
      throw Object.assign(new Error('Class ID is required for daily sheet'), { success: false, message: 'Class ID is required for daily sheet' });
    }

    console.log('📄 Generating daily sheet:', data);

    const response = await api.post('/reports/generate-daily-sheet', data, {
      timeout: 60000 // 60 seconds for Excel generation
    });

    console.log('✅ Daily sheet generated:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Generate daily sheet error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to generate daily sheet'
    };
  }
};

export const generateMonthlyReport = async (data) => {
  try {
    if (!data.classId) {
      throw Object.assign(new Error('Class ID is required for monthly report'), { success: false, message: 'Class ID is required for monthly report' });
    }

    console.log('📈 Generating monthly report:', data);

    const response = await api.post('/reports/generate-monthly', data, {
      timeout: 120000 // 2 minutes for comprehensive reports
    });

    console.log('✅ Monthly report generated:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Generate monthly report error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to generate monthly report'
    };
  }
};

export const getReportsList = async (classId) => {
  try {
    console.log('📋 Getting reports list for:', classId);

    const response = await api.get(`/reports/list/${classId}`);

    console.log('✅ Reports list retrieved:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Get reports list error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to fetch reports list'
    };
  }
};

export const downloadReport = async (type, filename) => {
  try {
    console.log('📥 Downloading report:', { type, filename });

    const response = await api.get(`/reports/download/${type}/${filename}`, {
      responseType: 'blob'
    });

    // Create download link
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);

    console.log('✅ Report downloaded successfully');
    return { success: true, message: 'File downloaded successfully' };
  } catch (error) {
    console.error('❌ Download report error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to download report'
    };
  }
};

// ============ UPLOAD API CALLS ============

export const uploadImage = async (imageFile) => {
  try {
    console.log('🖼️ Uploading single image');

    const formData = new FormData();
    formData.append('image', imageFile);

    const response = await api.post('/upload/image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 30000
    });

    console.log('✅ Image uploaded:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Upload image error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to upload image'
    };
  }
};

export const uploadFaceImages = async (studentId, faceFiles) => {
  try {
    console.log('👤 Uploading face images for student:', studentId);

    const formData = new FormData();
    faceFiles.forEach((file, index) => {
      formData.append('faces', file);
    });

    const response = await api.post(`/upload/faces/${studentId}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 60000
    });

    console.log('✅ Face images uploaded:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Upload face images error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to upload face images'
    };
  }
};

export const uploadCSV = async (csvFile) => {
  try {
    console.log('📄 Uploading CSV file');

    const formData = new FormData();
    formData.append('csvFile', csvFile);

    const response = await api.post('/upload/students-csv', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 60000
    });

    console.log('✅ CSV uploaded:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Upload CSV error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to upload CSV file'
    };
  }
};

// ============ UTILITY FUNCTIONS ============

export const checkApiHealth = async () => {
  try {
    console.log('🏥 Checking API health');

    const response = await api.get('/health');

    console.log('✅ API health check:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ API health check error:', error);
    return {
      status: 'ERROR',
      message: 'API server is not responding'
    };
  }
};

export const getApiDocs = async () => {
  try {
    console.log('📚 Getting API documentation');

    const response = await api.get('/docs');

    console.log('✅ API docs retrieved:', response.data);
    return response.data;
  } catch (error) {
    console.error('❌ Get API docs error:', error);
    throw error.response?.data || {
      success: false,
      message: error.message || 'Failed to fetch API documentation'
    };
  }
};

// Export commonly used functions for easy import
export const attendanceAPI = {
  capture: captureAttendance,
  upload: uploadPhotosForAttendance,
  uploadFiles: uploadPhotosMultipart,
  getLive: getAttendanceData,
  getStats: getAttendanceStats,
  markManual: markManualAttendance,
  update: updateAttendanceRecord,
  delete: deleteAttendanceRecord
};

export const studentAPI = {
  register: registerStudent,
  getAll: getStudents,
  getById: getStudentById,
  update: updateStudent,
  delete: deleteStudent,
  bulkImport: bulkImportStudents
};

export const reportsAPI = {
  generateDaily: generateDailySheet,
  generateMonthly: generateMonthlyReport,
  getList: getReportsList,
  download: downloadReport
};

export const uploadAPI = {
  image: uploadImage,
  faces: uploadFaceImages,
  csv: uploadCSV
};

// Default export with all functions
const apiService = {
  // Attendance
  captureAttendance,
  uploadPhotosForAttendance,
  uploadPhotosMultipart,
  getAttendanceData,
  getAttendanceStats,
  markManualAttendance,
  updateAttendanceRecord,
  deleteAttendanceRecord,

  // Students
  registerStudent,
  getStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
  bulkImportStudents,

  // Attendance Data
  getMonthlyAttendance,
  getDailyAttendance,

  // Reports
  generateDailySheet,
  generateMonthlyReport,
  getReportsList,
  downloadReport,

  // Upload
  uploadImage,
  uploadFaceImages,
  uploadCSV,

  // Utilities
  checkApiHealth,
  getApiDocs,

  // Grouped APIs
  attendanceAPI,
  studentAPI,
  reportsAPI,
  uploadAPI,

  // Axios instance for custom calls
  api
};

export default apiService;
