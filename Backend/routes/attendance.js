const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();

// Import services and models
const faceRecognitionService = require('../services/faceRecognition');
const attendanceService = require('../services/attendanceService');
const excelService = require('../services/excelService');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/temp');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: fileFilter
});

// ============ OPTIMIZED CAMERA CAPTURE WITH IMMEDIATE RESPONSE ============
async function matchClassRoster(classId, matches = []) {
  if (!matches.length) return [];
  const ids = matches.map(student => student.studentId || student.student_id);
  const enrolled = new Set(await Student.distinct('studentId', {
    class: classId, isActive: true, studentId: { $in: ids }
  }));
  return matches.filter(student => enrolled.has(student.studentId || student.student_id));
}

router.post('/capture', async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { imageData, classId, timestamp } = req.body;
    
    console.log('📸 CAMERA CAPTURE - Processing request:', {
      hasImageData: !!imageData,
      imageDataLength: imageData ? imageData.length : 0,
      classId,
      timestamp: new Date().toISOString()
    });
    
    if (!imageData || !classId) {
      return res.status(400).json({
        success: false,
        error: 'Image data and class ID are required'
      });
    }

    try {
      // Process image for face recognition
      console.log('🤖 Starting face recognition processing...');
      const recognitionResult = await faceRecognitionService.processImageForAttendance(imageData);
      
      console.log('🤖 Face recognition result:', {
        success: recognitionResult.success,
        faces_detected: recognitionResult.faces_detected,
        recognized_count: recognitionResult.recognizedStudents?.length || 0,
        recognizedStudents: recognitionResult.recognizedStudents || []
      });
      
      const classMatches = await matchClassRoster(classId, recognitionResult.recognizedStudents);
      if (recognitionResult.success && classMatches.length) {
        const currentDate = new Date();
        const dateString = currentDate.toISOString().split('T')[0];
        const timeString = currentDate.toLocaleTimeString('en-IN');
        
        console.log('✅ Face recognition successful, processing attendance...');
        console.log('📅 Date/time info:', {
          currentDate: currentDate.toISOString(),
          dateString: dateString,
          timeString: timeString
        });
        
        const markedAttendance = [];
        const alreadyPresent = [];
        
        // Process recognized students in parallel for faster response
        const attendancePromises = classMatches.map(async (student) => {
          try {
            const studentId = student.studentId || student.student_id;
            const studentName = student.name || student.studentName;
            
            console.log(`🔄 Processing attendance for student: ${studentId} - ${studentName}`);
            
            // Check for existing attendance
            const existingAttendance = await Attendance.findOne({
              studentId: studentId,
              classId: classId,
              date: dateString
            });
            
            console.log(`🔍 Existing attendance check for ${studentId}:`, !!existingAttendance);
            
            if (existingAttendance) {
              console.log(`⚠️ Attendance already marked for ${studentName} today`);
              return {
                type: 'existing',
                data: {
                  studentId: studentId,
                  name: studentName,
                  timeIn: existingAttendance.timeIn || new Date(existingAttendance.timestamp).toLocaleTimeString('en-IN'),
                  status: existingAttendance.status,
                  existingTimestamp: existingAttendance.timestamp
                }
              };
            } else {
              console.log(`✅ Creating new attendance record for ${studentName}`);
              
              // SCHEMA COMPATIBLE: Create attendance record with proper schema fields
              const attendanceData = {
                studentId: studentId,
                studentName: studentName,
                classId: classId,
                date: dateString,
                timestamp: currentDate,
                timeIn: timeString,
                status: 'Present',
                method: 'camera_capture', // Valid enum value
                confidence: student.confidence || 0,
                verificationStatus: {
                  isVerified: true,
                  verified: true, // Both fields for compatibility
                  verificationMethod: 'face_recognition', // Valid enum value
                  verificationNotes: `Face recognition with ${Math.round((student.confidence || 0) * 100)}% confidence`,
                  verifiedAt: currentDate
                },
                deviceInfo: {
                  userAgent: req.get('User-Agent') || 'Unknown',
                  ipAddress: req.ip || 'Unknown'
                },
                location: {
                  capturedAt: 'Camera Capture',
                  coordinates: [0, 0] // Default coordinates
                },
                metadata: {
                  recognitionConfidence: student.confidence,
                  faceDetectionMethod: 'ML_SERVICE',
                  imageProcessed: true,
                  captureSource: 'web_camera',
                  processingTimestamp: currentDate,
                  originalImageData: imageData.substring(0, 100) + '...' // Store partial for debugging
                }
              };
              
              console.log('💾 Attendance data to save:', {
                studentId: attendanceData.studentId,
                studentName: attendanceData.studentName,
                classId: attendanceData.classId,
                date: attendanceData.date,
                method: attendanceData.method,
                status: attendanceData.status
              });
              
              const attendanceRecord = new Attendance(attendanceData);
              
              console.log('💾 Attempting to save attendance record...');
              const savedRecord = await attendanceRecord.save();
              
              console.log(`✅ Attendance SUCCESSFULLY SAVED for ${studentName}:`, {
                _id: savedRecord._id,
                studentId: savedRecord.studentId,
                studentName: savedRecord.studentName,
                classId: savedRecord.classId,
                date: savedRecord.date,
                timeIn: savedRecord.timeIn,
                status: savedRecord.status,
                timestamp: savedRecord.timestamp,
                method: savedRecord.method
              });
              
              // CRITICAL: Verify the record was actually saved
              const verifyRecord = await Attendance.findById(savedRecord._id);
              if (verifyRecord) {
                console.log('✅ VERIFICATION SUCCESSFUL: Record exists in database');
                
                return {
                  type: 'new',
                  data: {
                    _id: savedRecord._id,
                    studentId: studentId,
                    name: studentName,
                    timeIn: timeString,
                    status: 'Present',
                    confidence: student.confidence,
                    timestamp: currentDate.toISOString(),
                    date: dateString,
                    method: 'camera_capture'
                  }
                };
              } else {
                console.error('❌ VERIFICATION FAILED: Record not found after save!');
                throw new Error('Database save verification failed');
              }
            }
          } catch (saveError) {
            console.error(`❌ CRITICAL ERROR saving attendance for ${student.name}:`, {
              error: saveError.message,
              stack: saveError.stack,
              studentData: student,
              classId: classId,
              dateString: dateString
            });
            
            return {
              type: 'error',
              data: { studentId: student.studentId, name: student.name, error: saveError.message }
            };
          }
        });
        
        // Wait for all attendance operations to complete
        const results = await Promise.all(attendancePromises);
        
        // Separate results
        results.forEach(result => {
          if (result.type === 'new') {
            markedAttendance.push(result.data);
          } else if (result.type === 'existing') {
            alreadyPresent.push(result.data);
          }
        });
        
        console.log('📊 FINAL Attendance marking summary:', {
          totalRecognized: classMatches.length,
          newlyMarked: markedAttendance.length,
          alreadyPresent: alreadyPresent.length,
          classId: classId,
          date: dateString,
          markedStudents: markedAttendance.map(m => m.name)
        });
        
        // CRITICAL: Double-check what's actually in the database now
        console.log('🔍 POST-SAVE DATABASE CHECK...');
        const todayRecords = await Attendance.find({
          classId: classId,
          date: dateString
        });
        console.log(`📊 Total records now in database for ${classId} on ${dateString}:`, todayRecords.length);
        
        const processingTime = Date.now() - startTime;
        
        const response = {
          success: true,
          message: `✅ Attendance processed successfully! Marked: ${markedAttendance.length}, Already present: ${alreadyPresent.length}`,
          recognizedStudents: classMatches,
          attendanceMarked: markedAttendance,
          alreadyPresent: alreadyPresent,
          statistics: {
            totalRecognized: classMatches.length,
            newAttendance: markedAttendance.length,
            duplicates: alreadyPresent.length
          },
          timestamp: currentDate.toISOString(),
          date: dateString,
          classId: classId,
          debug: {
            facesDetected: recognitionResult.faces_detected,
            recognitionSuccessful: true,
            databaseOperationsCompleted: true,
            recordsSaved: markedAttendance.length,
            duplicatesFound: alreadyPresent.length,
            totalDbRecordsAfterSave: todayRecords.length,
            verificationPassed: markedAttendance.length > 0,
            processingTimeMs: processingTime
          }
        };
        
        console.log('📤 SENDING CAMERA CAPTURE RESPONSE:', {
          success: response.success,
          newAttendance: response.attendanceMarked.length,
          alreadyPresent: response.alreadyPresent.length,
          totalDbRecords: response.debug.totalDbRecordsAfterSave,
          processingTime: `${processingTime}ms`,
          message: response.message
        });
        
        res.json(response);
        
      } else {
        console.log('⚠️ No students recognized in camera capture');
        res.json({
          success: false,
          message: 'No students recognized in the image. Please ensure proper lighting and face positioning.',
          facesDetected: recognitionResult.faces_detected || 0,
          unregisteredFaces: recognitionResult.unregistered_faces || 0,
          timestamp: new Date().toISOString(),
          processingTimeMs: Date.now() - startTime
        });
      }
      
    } catch (mlError) {
      console.error('❌ ML service error:', mlError);
      res.json({
        success: false,
        message: 'Face recognition service is not available. Please ensure the ML service is running.',
        error: mlError.message,
        timestamp: new Date().toISOString(),
        processingTimeMs: Date.now() - startTime
      });
    }
    
  } catch (error) {
    console.error('❌ Camera capture error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to process camera capture',
      message: error.message,
      timestamp: new Date().toISOString(),
      processingTimeMs: Date.now() - startTime
    });
  }
});

// ============ OPTIMIZED DAILY ATTENDANCE ENDPOINT ============
router.get('/daily', async (req, res) => {
  try {
    const { classId, date } = req.query;
    
    console.log('📅 DAILY ATTENDANCE REQUEST:', {
      classId,
      date,
      timestamp: new Date().toISOString()
    });
    
    if (!classId || !date) {
      console.log('❌ Missing required parameters');
      return res.status(400).json({
        success: false,
        message: 'ClassId and date are required',
        received: { classId, date }
      });
    }

    // Multiple comprehensive query strategies for maximum compatibility
    console.log('🔍 Starting comprehensive database queries...');
    
    const targetDate = new Date(date);
    const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0);
    const endOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59);
    
    // Strategy 1: Direct date string match
    console.log('📅 Strategy 1: Direct date match');
    const query1 = { classId: classId, date: date };
    const results1 = await Attendance.find(query1);
    console.log('Results 1:', results1.length, 'records');
    
    // Strategy 2: Timestamp range
    console.log('📅 Strategy 2: Timestamp range');
    const query2 = {
      classId: classId,
      timestamp: { $gte: startOfDay, $lte: endOfDay }
    };
    const results2 = await Attendance.find(query2);
    console.log('Results 2:', results2.length, 'records');
    
    // Strategy 3: CreatedAt range (fallback)
    console.log('📅 Strategy 3: CreatedAt range');
    const query3 = {
      classId: classId,
      createdAt: { $gte: startOfDay, $lte: endOfDay }
    };
    const results3 = await Attendance.find(query3);
    console.log('Results 3:', results3.length, 'records');
    
    // Strategy 4: Combined OR query (most comprehensive)
    console.log('📅 Strategy 4: Combined OR query');
    const query4 = {
      classId: classId,
      $or: [
        { date: date },
        { timestamp: { $gte: startOfDay, $lte: endOfDay } },
        { createdAt: { $gte: startOfDay, $lte: endOfDay } }
      ]
    };
    const results4 = await Attendance.find(query4);
    console.log('Results 4:', results4.length, 'records');
    
    // Strategy 5: Show ALL records for this class (debugging)
    console.log('📅 Strategy 5: ALL class records');
    const allClassRecords = await Attendance.find({ classId: classId });
    console.log('All class records:', allClassRecords.length);
    
    if (allClassRecords.length > 0) {
      console.log('📋 Sample class records:');
      allClassRecords.slice(0, 5).forEach((record, index) => {
        console.log(`${index + 1}.`, {
          _id: record._id,
          studentId: record.studentId,
          studentName: record.studentName,
          date: record.date,
          timestamp: record.timestamp?.toISOString(),
          status: record.status,
          method: record.method,
          createdAt: record.createdAt?.toISOString()
        });
      });
      
      // Check if any records match today's date
      const todayMatches = allClassRecords.filter(record => {
        return record.date === date || 
               (record.timestamp >= startOfDay && record.timestamp <= endOfDay) ||
               (record.createdAt >= startOfDay && record.createdAt <= endOfDay);
      });
      console.log(`📊 Records that should match today (${date}):`, todayMatches.length);
    }
    
    // Choose the best result set
    let attendance = [];
    let queryUsed = 'none';
    
    if (results4.length > 0) {
      attendance = results4;
      queryUsed = 'combined_or';
      console.log('✅ Using combined OR query results');
    } else if (results1.length > 0) {
      attendance = results1;
      queryUsed = 'direct_date';
      console.log('✅ Using direct date results');
    } else if (results2.length > 0) {
      attendance = results2;
      queryUsed = 'timestamp_range';
      console.log('✅ Using timestamp range results');
    } else if (results3.length > 0) {
      attendance = results3;
      queryUsed = 'createdat_range';
      console.log('✅ Using createdAt range results');
    } else {
      console.log('⚠️ No attendance records found with any query strategy');
      
      // DIAGNOSTIC: If no records found but class has records, show mismatch details
      if (allClassRecords.length > 0) {
        console.log('🔍 DIAGNOSTIC: Class has records but none match today');
        console.log('Target date:', date);
        console.log('Date range:', { startOfDay: startOfDay.toISOString(), endOfDay: endOfDay.toISOString() });
        
        const sampleRecord = allClassRecords[0];
        console.log('Sample record date formats:', {
          date: sampleRecord.date,
          timestamp: sampleRecord.timestamp?.toISOString(),
          createdAt: sampleRecord.createdAt?.toISOString()
        });
      }
    }
    
    console.log('📊 Final attendance data selected:', {
      count: attendance.length,
      queryUsed: queryUsed,
      records: attendance.map(att => ({
        _id: att._id,
        studentId: att.studentId,
        studentName: att.studentName,
        status: att.status,
        timeIn: att.timeIn || (att.timestamp ? new Date(att.timestamp).toLocaleTimeString('en-IN') : 'N/A'),
        method: att.method,
        date: att.date,
        timestamp: att.timestamp?.toISOString()
      }))
    });
    
    // Get students with flexible queries
    console.log('👥 Fetching students...');
    const studentQueries = [
      { class: classId, isActive: { $ne: false } },
      { classId: classId, isActive: { $ne: false } },
      { className: classId, isActive: { $ne: false } },
      { class: classId },
      { classId: classId },
      { className: classId }
    ];
    
    let students = [];
    let studentQueryUsed = 'none';
    
    for (let i = 0; i < studentQueries.length; i++) {
      console.log(`Student query ${i + 1}:`, studentQueries[i]);
      const queryResults = await Student.find(studentQueries[i]).sort({ studentId: 1 });
      console.log(`Results: ${queryResults.length} students found`);
      
      if (queryResults.length > 0) {
        students = queryResults;
        studentQueryUsed = `query_${i + 1}`;
        console.log('✅ Using student query', i + 1);
        break;
      }
    }
    
    console.log('👥 Final students data:', {
      count: students.length,
      queryUsed: studentQueryUsed
    });
    
    // Calculate statistics
    const totalPresent = attendance.filter(a => a.status === 'Present').length;
    const totalLate = attendance.filter(a => a.status === 'Late').length;
    const totalExcused = attendance.filter(a => a.status === 'Excused').length;
    const totalStudents = students.length;
    
    const statistics = {
      totalPresent,
      totalLate,
      totalExcused,
      totalAbsent: totalStudents - totalPresent - totalLate - totalExcused,
      totalStudents,
      attendancePercentage: totalStudents > 0 ? 
        ((totalPresent / totalStudents) * 100).toFixed(2) : '0.00'
    };
    
    console.log('📊 Calculated statistics:', statistics);
    
    const response = {
      success: true,
      attendance: attendance,
      students: students,
      statistics: statistics,
      date: date,
      classId: classId,
      debug: {
        queryExecuted: true,
        attendanceQueryUsed: queryUsed,
        studentQueryUsed: studentQueryUsed,
        results1: results1.length,
        results2: results2.length,
        results3: results3.length,
        results4: results4.length,
        allClassRecords: allClassRecords.length,
        finalAttendanceCount: attendance.length,
        studentsFound: students.length,
        dateInfo: {
          requestedDate: date,
          startOfDay: startOfDay.toISOString(),
          endOfDay: endOfDay.toISOString()
        },
        queries: {
          directDate: query1,
          timestampRange: query2,
          createdAtRange: query3,
          combined: query4
        }
      },
      message: `Found ${attendance.length} attendance records for ${totalStudents} students on ${date}`
    };
    
    console.log('📤 Sending daily attendance response:', {
      success: response.success,
      attendanceCount: response.attendance.length,
      studentsCount: response.students.length,
      message: response.message,
      debugQueryUsed: response.debug.attendanceQueryUsed
    });
    
    res.json(response);
    
  } catch (error) {
    console.error('❌ Daily attendance error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get daily attendance',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      attendance: [],
      students: [],
      statistics: {
        totalPresent: 0,
        totalAbsent: 0,
        totalLate: 0,
        totalExcused: 0,
        totalStudents: 0,
        attendancePercentage: '0.00'
      },
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// ============ MONTHLY ATTENDANCE ENDPOINT ============
router.get('/monthly', async (req, res) => {
  try {
    const { classId, month, year } = req.query;
    
    console.log('📅 MONTHLY ATTENDANCE DEBUG:', { classId, month, year });
    
    if (!classId || !month || !year) {
      return res.status(400).json({
        success: false,
        message: 'ClassId, month, and year are required'
      });
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);
    
    const queries = [
      {
        classId: classId,
        date: {
          $gte: startDate.toISOString().split('T')[0],
          $lte: endDate.toISOString().split('T')[0]
        }
      },
      {
        classId: classId,
        timestamp: { $gte: startDate, $lte: endDate }
      },
      {
        classId: classId,
        $or: [
          { date: { $gte: startDate.toISOString().split('T')[0], $lte: endDate.toISOString().split('T')[0] } },
          { timestamp: { $gte: startDate, $lte: endDate } },
          { createdAt: { $gte: startDate, $lte: endDate } }
        ]
      }
    ];

    let attendance = [];
    for (let i = 0; i < queries.length; i++) {
      console.log(`Monthly query ${i + 1}:`, JSON.stringify(queries[i], null, 2));
      const results = await Attendance.find(queries[i]).sort({ date: 1, timestamp: 1 });
      console.log(`Results: ${results.length} records`);
      
      if (results.length > 0) {
        attendance = results;
        console.log(`✅ Using monthly query ${i + 1}`);
        break;
      }
    }

    const students = await Student.find({ 
      $or: [{ class: classId }, { classId: classId }],
      isActive: { $ne: false } 
    }).sort({ studentId: 1 });

    const totalPresent = attendance.filter(a => a.status === 'Present').length;
    const totalLate = attendance.filter(a => a.status === 'Late').length;
    const totalExcused = attendance.filter(a => a.status === 'Excused').length;
    const totalStudents = students.length;
    const daysInMonth = new Date(year, month, 0).getDate();
    const workingDays = Math.max(1, daysInMonth - Math.floor(daysInMonth / 7) * 2);

    const statistics = {
      totalPresent,
      totalLate,
      totalExcused,
      totalAbsent: Math.max(0, (totalStudents * workingDays) - totalPresent - totalLate - totalExcused),
      totalStudents,
      workingDays,
      daysInMonth,
      attendancePercentage: totalStudents > 0 && workingDays > 0 ? 
        ((totalPresent / (totalStudents * workingDays)) * 100).toFixed(2) : '0.00'
    };

    res.json({
      success: true,
      attendance: attendance,
      students: students,
      statistics: statistics,
      month: parseInt(month),
      year: parseInt(year),
      classId: classId,
      message: `Found ${attendance.length} attendance records for ${students.length} students in ${month}/${year}`
    });
    
  } catch (error) {
    console.error('❌ Monthly attendance error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get monthly attendance',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
      attendance: [],
      students: [],
      statistics: { totalPresent: 0, totalAbsent: 0, totalStudents: 0, attendancePercentage: '0.00' }
    });
  }
});

// ============ DEBUG SAMPLE CREATION ============
router.post('/debug/create-sample', async (req, res) => {
  try {
    const { classId } = req.body;
    
    console.log('🧪 Creating sample attendance for:', classId);
    
    const students = await Student.find({ 
      $or: [{ class: classId }, { classId: classId }]
    });
    
    if (students.length === 0) {
      return res.json({
        success: false,
        message: 'No students found for this class'
      });
    }
    
    const student = students[0];
    const currentDate = new Date();
    const dateString = currentDate.toISOString().split('T')[0];
    
    // Check if sample already exists
    const existing = await Attendance.findOne({
      studentId: student.studentId,
      classId: classId,
      date: dateString
    });
    
    if (existing) {
      return res.json({
        success: true,
        message: 'Sample attendance already exists',
        attendance: existing,
        student: student
      });
    }
    
    // Create sample attendance with schema-compatible fields
    const sampleAttendance = new Attendance({
      studentId: student.studentId,
      studentName: student.name,
      classId: classId,
      date: dateString,
      timestamp: currentDate,
      timeIn: currentDate.toLocaleTimeString('en-IN'),
      status: 'Present',
      method: 'debug_sample', // Valid enum value now
      confidence: 0.95,
      verificationStatus: {
        isVerified: true,
        verified: true,
        verificationMethod: 'debug_creation', // Valid enum value now
        verificationNotes: 'Sample data created for debugging purposes',
        verifiedAt: currentDate
      },
      metadata: {
        sampleData: true,
        entryReason: 'Testing and debugging',
        processingTimestamp: currentDate
      }
    });
    
    const saved = await sampleAttendance.save();
    
    console.log('✅ Sample created:', saved._id);
    
    res.json({
      success: true,
      message: 'Sample attendance created successfully',
      attendance: saved,
      student: student
    });
    
  } catch (error) {
    console.error('❌ Create sample error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create sample',
      error: error.message
    });
  }
});

// ============ DEBUG LAST CAPTURE ENDPOINT ============
router.get('/debug/last-capture/:classId', async (req, res) => {
  try {
    const { classId } = req.params;
    
    // Get the last few minutes of records
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    
    const recentAttendance = await Attendance.find({
      classId: classId,
      timestamp: { $gte: fiveMinutesAgo }
    }).sort({ timestamp: -1 });
    
    const allClassAttendance = await Attendance.find({ classId: classId }).sort({ timestamp: -1 });
    
    const todayString = new Date().toISOString().split('T')[0];
    const todayAttendance = await Attendance.find({
      classId: classId,
      $or: [
        { date: todayString },
        { 
          timestamp: {
            $gte: new Date(todayString + 'T00:00:00.000Z'),
            $lte: new Date(todayString + 'T23:59:59.999Z')
          }
        }
      ]
    });
    
    res.json({
      success: true,
      debug: {
        classId: classId,
        currentTime: new Date().toISOString(),
        todayString: todayString,
        recentAttendance: recentAttendance.length,
        allClassAttendance: allClassAttendance.length,
        todayAttendance: todayAttendance.length,
        recentRecords: recentAttendance.map(r => ({
          _id: r._id,
          studentId: r.studentId,
          studentName: r.studentName,
          date: r.date,
          timestamp: r.timestamp,
          status: r.status,
          method: r.method
        })),
        allClassRecords: allClassAttendance.slice(0, 10).map(r => ({
          _id: r._id,
          studentId: r.studentId,
          date: r.date,
          timestamp: r.timestamp,
          status: r.status
        })),
        todayRecords: todayAttendance.map(r => ({
          _id: r._id,
          studentId: r.studentId,
          date: r.date,
          timestamp: r.timestamp,
          status: r.status
        }))
      }
    });
    
  } catch (error) {
    console.error('❌ Debug last capture error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      debug: { errorOccurred: true }
    });
  }
});

// ============ DEBUG CHECK ENDPOINT ============
router.get('/debug/check/:classId', async (req, res) => {
  try {
    const { classId } = req.params;
    
    const allStudents = await Student.find({});
    const classStudents = await Student.find({ 
      $or: [{ class: classId }, { classId: classId }]
    });
    
    const allAttendance = await Attendance.find({});
    const classAttendance = await Attendance.find({ classId: classId });
    
    const today = new Date().toISOString().split('T')[0];
    const todayAttendance = await Attendance.find({ 
      classId: classId,
      $or: [
        { date: today },
        { timestamp: { 
          $gte: new Date(today + 'T00:00:00.000Z'),
          $lte: new Date(today + 'T23:59:59.999Z')
        }}
      ]
    });
    
    res.json({
      success: true,
      debug: {
        database: {
          totalStudents: allStudents.length,
          totalAttendance: allAttendance.length
        },
        class: {
          classId: classId,
          students: classStudents.length,
          attendance: classAttendance.length,
          todayAttendance: todayAttendance.length
        },
        samples: {
          students: classStudents.slice(0, 3),
          attendance: classAttendance.slice(0, 3),
          todayAttendance: todayAttendance
        },
        recommendations: {
          studentsFound: classStudents.length > 0,
          attendanceFound: classAttendance.length > 0,
          todayAttendanceFound: todayAttendance.length > 0,
          suggestions: [
            classStudents.length === 0 ? 'No students found - check class field names' : null,
            classAttendance.length === 0 ? 'No attendance records found - check if attendance is being saved' : null,
            todayAttendance.length === 0 ? 'No today attendance - check date formats or create sample data' : null
          ].filter(Boolean)
        }
      }
    });
    
  } catch (error) {
    console.error('❌ Debug check error:', error);
    res.status(500).json({
      success: false,
      message: 'Debug check failed',
      error: error.message
    });
  }
});

// ============ ENHANCED PHOTO UPLOAD (BATCH PROCESSING) ============
router.post('/upload', async (req, res) => {
  try {
    console.log('📥 Photo upload request received');
    
    const { images, classId, uploadType, timestamp } = req.body;
    
    if (!classId) {
      return res.status(400).json({
        success: false,
        message: 'Class ID is required'
      });
    }
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No valid images provided'
      });
    }

    const validImages = images.filter(img => 
      typeof img === 'string' && img.startsWith('data:image/')
    );

    if (validImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid base64 images found'
      });
    }

    try {
      // Process multiple images for batch face recognition
      const batchResults = await faceRecognitionService.processBatchImages(validImages);
      
      console.log('🤖 Batch processing result:', {
        success: batchResults.success,
        total_faces_detected: batchResults.total_faces_detected,
        recognized_count: batchResults.recognized_students?.length || 0
      });
      
      const classMatches = await matchClassRoster(classId, batchResults.recognized_students);
      if (batchResults.success && classMatches.length) {
        const currentDate = new Date();
        const dateString = currentDate.toISOString().split('T')[0];
        const timeString = currentDate.toLocaleTimeString('en-IN');
        
        const markedAttendance = [];
        const alreadyPresent = [];
        
        // Process each recognized student
        const uniqueStudents = new Map();
        classMatches.forEach(student => {
          const studentId = student.studentId || student.student_id;
          if (!uniqueStudents.has(studentId) || 
              uniqueStudents.get(studentId).confidence < student.confidence) {
            uniqueStudents.set(studentId, student);
          }
        });
        
        for (const student of uniqueStudents.values()) {
          try {
            const studentId = student.studentId || student.student_id;
            const studentName = student.name || student.studentName;
            
            // Check for existing attendance
            const existingAttendance = await Attendance.findOne({
              studentId: studentId,
              classId: classId,
              date: dateString
            });
            
            if (existingAttendance) {
              alreadyPresent.push({
                studentId: studentId,
                name: studentName,
                timeIn: existingAttendance.timeIn,
                status: existingAttendance.status
              });
            } else {
              // Create new attendance record
              const attendanceRecord = new Attendance({
                studentId: studentId,
                studentName: studentName,
                classId: classId,
                date: dateString,
                timestamp: currentDate,
                timeIn: timeString,
                status: 'Present',
                method: 'photo_upload',
                confidence: student.confidence || 0,
                verificationStatus: {
                  verified: true,
                  verificationMethod: 'face_recognition_batch',
                  verificationNotes: `Batch photo upload with ${Math.round((student.confidence || 0) * 100)}% confidence`
                }
              });
              
              const savedRecord = await attendanceRecord.save();
              
              markedAttendance.push({
                _id: savedRecord._id,
                studentId: studentId,
                name: studentName,
                timeIn: timeString,
                status: 'Present',
                confidence: student.confidence,
                timestamp: currentDate.toISOString(),
                date: dateString,
                method: 'photo_upload'
              });
            }
          } catch (saveError) {
            console.error(`❌ Error saving batch attendance for ${student.name}:`, saveError);
          }
        }
        
        res.json({
          success: true,
          message: `✅ Batch processing completed! Processed ${validImages.length} photos, marked ${markedAttendance.length} new attendance records.`,
          results: {
            totalPhotosProcessed: validImages.length,
            totalFacesDetected: batchResults.total_faces_detected || 0,
            recognizedStudents: Array.from(uniqueStudents.values()),
            markedAttendance: markedAttendance,
            alreadyPresent: alreadyPresent
          }
        });
        
      } else {
        res.json({
          success: false,
          message: 'No students recognized in uploaded photos',
          results: {
            totalPhotosProcessed: validImages.length,
            totalFacesDetected: batchResults.total_faces_detected || 0,
            recognizedStudents: [],
            markedAttendance: [],
            alreadyPresent: []
          }
        });
      }
      
    } catch (mlError) {
      console.error('❌ ML service error:', mlError);
      res.json({
        success: false,
        message: 'Face recognition service is not available',
        error: mlError.message
      });
    }
    
  } catch (error) {
    console.error('❌ Photo upload error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to process photo upload',
      message: error.message
    });
  }
});

// ============ MANUAL ATTENDANCE MARKING ============
router.post('/manual', async (req, res) => {
  try {
    const { studentId, classId, status, timestamp, reason } = req.body;
    
    if (!studentId || !classId || !status) {
      return res.status(400).json({
        success: false,
        error: 'Student ID, class ID, and status are required'
      });
    }
    
    // Find student
    const student = await Student.findOne({ 
      studentId, 
      $or: [{ class: classId }, { classId: classId }],
      isActive: { $ne: false } 
    });
    
    if (!student) {
      return res.status(404).json({
        success: false,
        error: 'Student not found or not active'
      });
    }
    
    const currentDate = new Date(timestamp || Date.now());
    const dateString = currentDate.toISOString().split('T')[0];
    
    // Check if attendance already exists
    const existingAttendance = await Attendance.findOne({
      studentId: student.studentId,
      classId: classId,
      date: dateString
    });
    
    if (existingAttendance) {
      // Update existing attendance
      existingAttendance.status = status;
      existingAttendance.method = 'manual';
      existingAttendance.timeIn = currentDate.toLocaleTimeString('en-IN');
      existingAttendance.verificationStatus = {
        verified: true,
        verificationMethod: 'manual_entry',
        verificationNotes: reason || 'Manual entry by admin/teacher'
      };
      
      const updated = await existingAttendance.save();
      
      res.json({
        success: true,
        message: 'Attendance updated successfully',
        attendance: updated
      });
    } else {
      // Create new manual attendance record
      const attendanceRecord = new Attendance({
        studentId: student.studentId,
        studentName: student.name,
        classId,
        date: dateString,
        timestamp: currentDate,
        timeIn: currentDate.toLocaleTimeString('en-IN'),
        status,
        method: 'manual',
        verificationStatus: {
          verified: true,
          verificationMethod: 'manual_entry',
          verificationNotes: reason || 'Manual entry by admin/teacher'
        }
      });
      
      const saved = await attendanceRecord.save();
      
      res.json({
        success: true,
        message: 'Manual attendance marked successfully',
        attendance: saved
      });
    }
    
  } catch (error) {
    console.error('❌ Manual attendance error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to mark manual attendance',
      message: error.message
    });
  }
});

module.exports = router;
