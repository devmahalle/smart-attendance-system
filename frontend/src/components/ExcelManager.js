import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  getReportsList,
  getMonthlyAttendance,
  getDailyAttendance,
  getAllStudents
} from '../services/excelAPI';

const ExcelManager = ({ classId }) => {
  const [viewMode, setViewMode] = useState('excel');
  const [attendanceMode, setAttendanceMode] = useState('daily');
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [attendanceData, setAttendanceData] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [, setStats] = useState({});
  const [, setReports] = useState({ daily: [], monthly: [] });
  const [debugInfo, setDebugInfo] = useState('');
  const [, setLastRefresh] = useState(Date.now());

  // Enhanced refs for optimization
  const initialLoadCompleted = useRef(false);
  const loadingRef = useRef(false);
  const lastAttendanceParams = useRef('');
  const refreshTimeoutRef = useRef(null);
  const pollIntervalRef = useRef(null);
  const isComponentMounted = useRef(true);

  const monthNames = useMemo(() => [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ], []);

  const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5002/api';

  // ============ OPTIMIZED DATA LOADING ============
  const loadInitialData = useCallback(async () => {
    if (loadingRef.current || !classId || !isComponentMounted.current) {
      console.log('⏭️ ExcelManager: Skipping loadInitialData');
      return;
    }

    loadingRef.current = true;
    setLoading(true);
    setError(null);
    setDebugInfo('🔄 Loading initial data...');

    try {
      console.log('🔄 ExcelManager: Loading initial data for class:', classId);

      const studentsResponse = await getAllStudents(classId);

      if (!isComponentMounted.current) return;

      console.log('📊 ExcelManager: Students response received:', {
        success: studentsResponse?.success,
        studentsCount: studentsResponse?.students?.length || 0
      });

      if (studentsResponse && studentsResponse.success && studentsResponse.students) {
        setStudents(studentsResponse.students);
        setDebugInfo(`✅ Loaded ${studentsResponse.students.length} students`);
        console.log('✅ ExcelManager: Students loaded successfully');
        initialLoadCompleted.current = true;
      } else {
        throw new Error(`Failed to load students: ${studentsResponse?.message || 'Unknown error'}`);
      }

      try {
        const reportsResponse = await getReportsList(classId);
        if (reportsResponse && reportsResponse.success && isComponentMounted.current) {
          setReports(reportsResponse.reports || { daily: [], monthly: [] });
        }
      } catch (reportsError) {
        console.warn('⚠️ Could not load reports list:', reportsError.message);
      }

    } catch (error) {
      if (!isComponentMounted.current) return;

      const errorMsg = `Failed to load data: ${error.message}`;
      console.error('❌ ExcelManager: Initial data loading failed:', error);
      setError(errorMsg);
      setDebugInfo(errorMsg);
    } finally {
      if (isComponentMounted.current) {
        setLoading(false);
      }
      loadingRef.current = false;
    }
  }, [classId]);

  // ============ IMMEDIATE ATTENDANCE REFRESH ============
  const forceRefreshAttendance = useCallback(async () => {
    if (!initialLoadCompleted.current || students.length === 0 || loadingRef.current || !isComponentMounted.current) {
      console.log('⏭️ ForceRefresh: Conditions not met');
      return;
    }

    console.log('🚀 FORCE REFRESH: Immediate attendance update');

    // Clear any pending timeouts
    if (refreshTimeoutRef.current) {
      clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }

    loadingRef.current = true;
    setDebugInfo('🔄 Force refreshing attendance...');

    try {
      let response;

      if (attendanceMode === 'monthly') {
        response = await getMonthlyAttendance({
          classId,
          month: selectedMonth,
          year: selectedYear
        });
      } else {
        response = await getDailyAttendance({
          classId,
          date: selectedDate
        });
      }

      if (!isComponentMounted.current) return;

      console.log('📊 Force refresh response:', {
        success: response?.success,
        attendanceCount: response?.attendance?.length || 0
      });

      if (response) {
        // Update state immediately
        setAttendanceData(response.attendance || []);
        setStats(response.statistics || {});
        setLastRefresh(Date.now());

        const attendanceCount = response.attendance?.length || 0;
        setDebugInfo(`✅ Force refresh: ${attendanceCount} records loaded`);

        console.log('✅ Force refresh completed successfully');
      }
    } catch (error) {
      if (!isComponentMounted.current) return;

      console.error('❌ Force refresh failed:', error);
      setError(`Force refresh failed: ${error.message}`);
    } finally {
      loadingRef.current = false;
    }
  }, [classId, selectedMonth, selectedYear, selectedDate, attendanceMode, students.length]);

  // ============ REAL-TIME TODAY'S ATTENDANCE SYNC ============
  const refreshTodaysAttendance = useCallback(async () => {
    if (loadingRef.current || !classId || !isComponentMounted.current) return;

    try {
      const response = await getDailyAttendance({
        classId,
        date: selectedDate
      });

      if (!isComponentMounted.current) return;

      if (response?.success && response.attendance) {
        const currentCount = attendanceData.length;
        const newCount = response.attendance.length;

        // Only update if there's a change
        if (newCount !== currentCount) {
          console.log('📊 Real-time update detected:', { currentCount, newCount });
          setAttendanceData(response.attendance);
          setStats(response.statistics || {});
          setLastRefresh(Date.now());
          setDebugInfo(`📊 Live update: ${newCount} records`);
        }
      }
    } catch (error) {
      console.warn('⚠️ Real-time refresh failed:', error.message);
    }
  }, [classId, selectedDate, attendanceData.length]);

  // ============ STANDARD ATTENDANCE DATA LOADING ============
  const loadAttendanceData = useCallback(async () => {
    if (!initialLoadCompleted.current || students.length === 0 || !isComponentMounted.current) {
      console.log('⏳ Waiting for initial data before loading attendance');
      return;
    }

    const currentParams = `${attendanceMode}-${selectedMonth}-${selectedYear}-${selectedDate}`;
    if (lastAttendanceParams.current === currentParams && attendanceData.length > 0) {
      console.log('⏭️ Skipping duplicate attendance load');
      return;
    }

    if (loadingRef.current) {
      console.log('⏭️ Already loading attendance data');
      return;
    }

    loadingRef.current = true;
    lastAttendanceParams.current = currentParams;
    setLoading(true);
    setError(null);
    setDebugInfo('📡 Loading attendance data...');

    try {
      let response;

      if (attendanceMode === 'monthly') {
        response = await getMonthlyAttendance({
          classId,
          month: selectedMonth,
          year: selectedYear
        });
      } else {
        response = await getDailyAttendance({
          classId,
          date: selectedDate
        });
      }

      if (!isComponentMounted.current) return;

      if (response) {
        setAttendanceData(response.attendance || []);
        setStats(response.statistics || {});
        setLastRefresh(Date.now());

        const attendanceCount = response.attendance?.length || 0;
        setDebugInfo(`📊 Loaded ${attendanceCount} attendance records`);

        console.log('✅ Attendance data loaded successfully');
      }
    } catch (error) {
      if (!isComponentMounted.current) return;

      const errorMsg = `Error loading attendance: ${error.message}`;
      console.error('❌ Attendance loading failed:', error);
      setError(errorMsg);
      setDebugInfo(errorMsg);
    } finally {
      if (isComponentMounted.current) {
        setLoading(false);
      }
      loadingRef.current = false;
    }
  }, [classId, selectedMonth, selectedYear, selectedDate, attendanceMode, students.length, attendanceData.length]);

  // ============ ENHANCED DEBUGGING FUNCTIONS ============
  const debugAttendanceSystem = useCallback(async () => {
    try {
      console.log('🔍 FRONTEND DEBUG: Starting comprehensive system debug');
      setDebugInfo('🧪 Running system diagnostics...');

      const [healthResponse, sampleResponse, dailyResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/attendance/debug/check/${classId}`),
        fetch(`${API_BASE_URL}/attendance/debug/create-sample`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ classId })
        }),
        fetch(`${API_BASE_URL}/attendance/daily?classId=${classId}&date=${selectedDate}`)
      ]);

      const [, sampleData, dailyData] = await Promise.all([
        healthResponse.json(),
        sampleResponse.json(),
        dailyResponse.json()
      ]);

      const results = {
        apiConnectivity: healthResponse.ok,
        sampleCreation: sampleData?.success,
        attendanceCount: dailyData?.attendance?.length || 0,
        studentsCount: dailyData?.students?.length || 0
      };

      console.log('🎯 COMPREHENSIVE DEBUG RESULTS:', results);

      const alertMessage = `🔍 Debug Results:\n\n` +
        `API: ${results.apiConnectivity ? '✅' : '❌'}\n` +
        `Sample: ${results.sampleCreation ? '✅' : '❌'}\n` +
        `Students: ${results.studentsCount}\n` +
        `Attendance: ${results.attendanceCount}\n\n` +
        `Check console for detailed logs.`;

      alert(alertMessage);

      // Force refresh after debug
      if (results.attendanceCount > 0 || results.sampleCreation) {
        setTimeout(() => forceRefreshAttendance(), 500);
      }

    } catch (error) {
      console.error('❌ Debug system error:', error);
      alert(`❌ Debug Error: ${error.message}`);
    }
  }, [classId, selectedDate, API_BASE_URL, forceRefreshAttendance]);

  // ============ CREATE SAMPLE ATTENDANCE ============
  const createSampleAttendance = useCallback(async () => {
    try {
      setDebugInfo('🧪 Creating sample attendance...');

      const response = await fetch(`${API_BASE_URL}/attendance/debug/create-sample`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classId })
      });

      const result = await response.json();

      if (result.success) {
        alert(`✅ Sample created!\nStudent: ${result.student.name}\nID: ${result.student.studentId}`);

        // Immediate refresh after creating sample
        setTimeout(() => forceRefreshAttendance(), 300);
      } else {
        alert(`⚠️ ${result.message}`);
      }

    } catch (error) {
      console.error('❌ Create sample error:', error);
      alert(`❌ Error: ${error.message}`);
    }
  }, [classId, API_BASE_URL, forceRefreshAttendance]);

  // ============ CHECK LAST CAPTURE ============
  const checkLastCapture = useCallback(async () => {
    try {
      setDebugInfo('🔍 Checking last capture...');

      const response = await fetch(`${API_BASE_URL}/attendance/debug/last-capture/${classId}`);
      const data = await response.json();

      console.log('🔍 Last Capture Debug:', data);

      const { debug } = data;

      const alertMessage = `🔍 Last Capture:\n\n` +
        `Recent: ${debug.recentAttendance}\n` +
        `Today: ${debug.todayAttendance}\n` +
        `Total: ${debug.allClassAttendance}\n\n` +
        `Check console for details.`;

      alert(alertMessage);

      setDebugInfo(`🔍 Recent:${debug.recentAttendance} | Today:${debug.todayAttendance}`);

      // Auto refresh if we found recent records
      if (debug.recentAttendance > 0 || debug.todayAttendance > 0) {
        setTimeout(() => forceRefreshAttendance(), 500);
      }

    } catch (error) {
      console.error('❌ Check last capture error:', error);
      alert(`❌ Error: ${error.message}`);
    }
  }, [classId, API_BASE_URL, forceRefreshAttendance]);

  // ============ MANUAL DATA REFRESH ============
  const debugRefreshData = useCallback(() => {
    console.log('🔄 MANUAL REFRESH: Forcing complete data reload');

    // Force complete reset
    initialLoadCompleted.current = false;
    lastAttendanceParams.current = '';
    setError(null);
    setAttendanceData([]);
    setStats({});
    setDebugInfo('🔄 Manual refresh initiated...');

    // Reload data
    loadInitialData().then(() => {
      setTimeout(() => {
        loadAttendanceData();
      }, 500);
    });
  }, [loadInitialData, loadAttendanceData]);

  // ============ REAL-TIME SYNC SYSTEM ============
  useEffect(() => {
    console.log('🔄 Setting up real-time sync for classId:', classId);
    isComponentMounted.current = true;

    // Clear any existing intervals
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    // Global refresh function for attendance capture
    window.refreshExcelData = () => {
      console.log('🔄 Global refresh triggered from attendance capture');
      if (isComponentMounted.current) {
        forceRefreshAttendance();
      }
    };

    // Real-time polling for today's attendance (every 2 seconds)
    const pollForUpdates = async () => {
      if (!isComponentMounted.current) return;

      const today = new Date().toISOString().split('T')[0];
      if (selectedDate === today && !loading && initialLoadCompleted.current) {
        try {
          await refreshTodaysAttendance();
        } catch (error) {
          console.warn('⚠️ Polling update failed:', error.message);
        }
      }
    };

    // Start polling every 2 seconds for real-time updates
    if (classId) {
      pollIntervalRef.current = setInterval(pollForUpdates, 2000);
    }

    // Listen for attendance capture events
    const handleAttendanceEvent = (event) => {
      console.log('📡 Received attendance event:', event.detail);
      if (event.detail.success && event.detail.classId === classId && isComponentMounted.current) {
        console.log('✅ Auto-refreshing attendance data after capture...');
        // Immediate refresh without delay
        setTimeout(() => {
          if (isComponentMounted.current) {
            forceRefreshAttendance();
          }
        }, 100);
      }
    };

    // Custom event listeners
    window.addEventListener('attendanceCaptured', handleAttendanceEvent);

    // Listen for browser focus (user returns to tab)
    const handleFocus = () => {
      console.log('👁️ Window focused, checking for updates...');
      if (isComponentMounted.current) {
        setTimeout(() => forceRefreshAttendance(), 200);
      }
    };

    window.addEventListener('focus', handleFocus);

    return () => {
      isComponentMounted.current = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      delete window.refreshExcelData;
      window.removeEventListener('attendanceCaptured', handleAttendanceEvent);
      window.removeEventListener('focus', handleFocus);
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, [classId, selectedDate, loading, forceRefreshAttendance, refreshTodaysAttendance]);

  // ============ EFFECTS FOR DATA LOADING ============
  useEffect(() => {
    console.log('🔄 ExcelManager: Component mounted/classId changed:', classId);
    if (classId && isComponentMounted.current) {
      initialLoadCompleted.current = false;
      lastAttendanceParams.current = '';
      setAttendanceData([]);
      setStats({});
      setError(null);
      loadInitialData();
    }
  }, [classId, loadInitialData]);

  useEffect(() => {
    if (initialLoadCompleted.current && students.length > 0 && isComponentMounted.current) {
      const timeoutId = setTimeout(() => {
        loadAttendanceData();
      }, 200);

      return () => clearTimeout(timeoutId);
    }
  }, [selectedMonth, selectedYear, selectedDate, attendanceMode, loadAttendanceData, students.length]);

  // ============ HELPER FUNCTIONS ============
  const getDaysInMonth = useCallback((month, year) => {
    return new Date(year, month, 0).getDate();
  }, []);

  const getAttendanceStatus = useCallback((studentId, date) => {
    const record = attendanceData.find(att =>
      att.studentId === studentId && att.date === date
    );
    return record ? record.status : 'Absent';
  }, [attendanceData]);

  const getAttendancePercentage = useCallback((studentId) => {
    if (attendanceMode === 'daily') {
      const studentAttendance = attendanceData.find(att => att.studentId === studentId);
      return studentAttendance ? 100 : 0;
    }

    const studentAttendance = attendanceData.filter(att => att.studentId === studentId);
    const totalDays = getDaysInMonth(selectedMonth, selectedYear);
    const presentDays = studentAttendance.filter(att =>
      att.status === 'Present' || att.status === 'Late'
    ).length;

    return totalDays > 0 ? ((presentDays / totalDays) * 100).toFixed(1) : 0;
  }, [attendanceData, attendanceMode, selectedMonth, selectedYear, getDaysInMonth]);

  const getStatusColor = useCallback((status) => {
    switch (status) {
      case 'Present': return '#4CAF50';
      case 'Absent': return '#F44336';
      case 'Late': return '#FF9800';
      case 'Excused': return '#2196F3';
      default: return '#9E9E9E';
    }
  }, []);

  const getStatusSymbol = useCallback((status) => {
    switch (status) {
      case 'Present': return '✓';
      case 'Absent': return '✗';
      case 'Late': return '⏰';
      case 'Excused': return '📋';
      default: return '-';
    }
  }, []);

  // ============ ENHANCED EXPORT FUNCTION ============
  const exportToExcel = useCallback(() => {
    if (students.length === 0) {
      alert('❌ Cannot export: No students data available');
      return;
    }

    const data = [];

    if (attendanceMode === 'monthly') {
      // Monthly export
      const headers = ['Student ID', 'Student Name'];
      const daysInMonth = getDaysInMonth(selectedMonth, selectedYear);

      for (let day = 1; day <= daysInMonth; day++) {
        headers.push(`Day ${day}`);
      }
      headers.push('Total Present', 'Total Absent', 'Attendance %', 'Class ID');
      data.push(headers);

      students.forEach(student => {
        const row = [student.studentId, student.name];
        let presentCount = 0;
        let totalDays = 0;

        for (let day = 1; day <= daysInMonth; day++) {
          const date = `${selectedYear}-${selectedMonth.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
          const status = getAttendanceStatus(student.studentId, date);
          const symbol = getStatusSymbol(status);

          row.push(symbol);
          totalDays++;

          if (status === 'Present' || status === 'Late') {
            presentCount++;
          }
        }

        const absentCount = totalDays - presentCount;
        const attendancePercentage = totalDays > 0 ?
          ((presentCount / totalDays) * 100).toFixed(1) : '0.0';

        row.push(presentCount, absentCount, `${attendancePercentage}%`, classId);
        data.push(row);
      });

    } else {
      // Daily export
      const headers = [
        'Student ID', 'Student Name', 'Status', 'Date',
        'Time In', 'Method', 'Confidence', 'Timestamp', 'Class ID'
      ];
      data.push(headers);

      const selectedDateObj = new Date(selectedDate);

      students.forEach(student => {
        const attendance = attendanceData.find(att => att.studentId === student.studentId);

        const shortDate = selectedDateObj.toLocaleDateString('en-GB');
        const shortTimeIn = attendance && attendance.timeIn ?
          (attendance.timeIn.length > 8 ? attendance.timeIn.substring(0, 5) : attendance.timeIn) :
          (attendance && attendance.timestamp ?
            new Date(attendance.timestamp).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit'
            }) : 'N/A');

        const fullTimestamp = attendance && attendance.timestamp ?
          new Date(attendance.timestamp).toLocaleString('en-GB') : 'N/A';

        const row = [
          student.studentId,
          student.name,
          attendance ? attendance.status : 'Absent',
          shortDate,
          shortTimeIn,
          attendance ? (attendance.method || 'Manual') : 'N/A',
          attendance && attendance.confidence ? `${(attendance.confidence * 100).toFixed(1)}%` : 'N/A',
          fullTimestamp,
          classId
        ];
        data.push(row);
      });
    }

    // Create CSV content
    const csvContent = data.map(row =>
      row.map(cell => {
        const cellStr = String(cell || '');
        if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(',')
    ).join('\n');

    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const modeStr = attendanceMode === 'monthly' ?
      `Monthly_${monthNames[selectedMonth - 1]}_${selectedYear}` :
      `Daily_${selectedDate}`;
    const filename = `Attendance_${classId}_${modeStr}_${timestamp}.csv`;

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    console.log('✅ CSV exported successfully');
    alert(`✅ Export Complete!\nFile: ${filename}\nRecords: ${data.length - 1}`);

  }, [students, attendanceMode, selectedMonth, selectedYear, selectedDate, classId, getDaysInMonth, getAttendanceStatus, getStatusSymbol, attendanceData, monthNames]);

  // ============ UI COMPONENTS ============
  const DailyTable = useMemo(() => {
    if (students.length === 0) {
      return (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>
          <p>❌ No students data available.</p>
          <p>🔍 Students: {students.length} | Attendance: {attendanceData.length}</p>
          <div style={{ marginTop: '1rem' }}>
            <button onClick={forceRefreshAttendance} style={{
              padding: '0.5rem 1rem',
              background: '#2196F3',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginRight: '1rem'
            }}>
              🔄 Force Refresh
            </button>
            <button onClick={createSampleAttendance} style={{
              padding: '0.5rem 1rem',
              background: '#FF9800',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginRight: '1rem'
            }}>
              🧪 Create Sample
            </button>
            <button onClick={debugAttendanceSystem} style={{
              padding: '0.5rem 1rem',
              background: '#9c27b0',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}>
              🧪 Debug System
            </button>
          </div>
        </div>
      );
    }

    return (
      <div style={{ background: 'white', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead>
            <tr>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Student ID</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Student Name</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Status</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Time In</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Method</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Confidence</th>
              <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600' }}>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {students.map(student => {
              const attendance = attendanceData.find(att => att.studentId === student.studentId);
              const status = attendance ? attendance.status : 'Absent';

              return (
                <tr key={student.studentId} style={{
                  transition: 'background-color 0.3s',
                  backgroundColor: attendance ? '#f8fff8' : '#fff8f8'
                }}>
                  <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>{student.studentId}</td>
                  <td style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e0e0e0' }}>{student.name}</td>
                  <td style={{
                    padding: '0.5rem',
                    textAlign: 'center',
                    borderBottom: '1px solid #e0e0e0',
                    backgroundColor: getStatusColor(status) + '20',
                    color: getStatusColor(status),
                    fontWeight: 'bold'
                  }}>
                    {status}
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
                    {attendance ? (attendance.timeIn || 'N/A') : 'N/A'}
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
                    {attendance ? (attendance.method || 'Manual') : 'N/A'}
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0' }}>
                    {attendance && attendance.confidence ?
                      `${(attendance.confidence * 100).toFixed(1)}%` : 'N/A'}
                  </td>
                  <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0', fontSize: '0.8rem' }}>
                    {attendance && attendance.timestamp ?
                      new Date(attendance.timestamp).toLocaleString('en-IN') : 'N/A'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }, [students, attendanceData, getStatusColor, forceRefreshAttendance, createSampleAttendance, debugAttendanceSystem]);

  // ============ MONTHLY TABLE ============
  const MonthlyTable = useMemo(() => {
    if (students.length === 0) {
      return (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>
          <p>❌ No students data available.</p>
          <p>🔍 Students: {students.length} | Attendance: {attendanceData.length}</p>
          <div style={{ marginTop: '1rem' }}>
            <button onClick={debugRefreshData} style={{
              padding: '0.5rem 1rem',
              background: '#2196F3',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              marginRight: '1rem'
            }}>
              🔄 Refresh Data
            </button>
            <button onClick={createSampleAttendance} style={{
              padding: '0.5rem 1rem',
              background: '#FF9800',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}>
              🧪 Create Sample
            </button>
          </div>
        </div>
      );
    }

    const daysInMonth = getDaysInMonth(selectedMonth, selectedYear);
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    return (
      <div style={{ background: 'white', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr>
                <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600', position: 'sticky', left: 0, zIndex: 11, minWidth: '120px' }}>Student ID</th>
                <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600', position: 'sticky', left: '120px', zIndex: 11, minWidth: '200px' }}>Student Name</th>
                {days.map(day => (
                  <th key={day} style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600', minWidth: '35px', fontSize: '0.8rem' }}>{day}</th>
                ))}
                <th style={{ background: '#1976d2', color: 'white', padding: '0.75rem 0.5rem', textAlign: 'center', fontWeight: '600', minWidth: '70px' }}>%</th>
              </tr>
            </thead>
            <tbody>
              {students.map(student => {
                const percentage = getAttendancePercentage(student.studentId);
                return (
                  <tr key={student.studentId}>
                    <td style={{ padding: '0.5rem', textAlign: 'center', borderBottom: '1px solid #e0e0e0', background: '#f8f9fa', position: 'sticky', left: 0, fontWeight: '500' }}>{student.studentId}</td>
                    <td style={{ padding: '0.5rem', textAlign: 'left', borderBottom: '1px solid #e0e0e0', background: '#f8f9fa', position: 'sticky', left: '120px', fontWeight: '500', paddingLeft: '1rem' }}>{student.name}</td>
                    {days.map(day => {
                      const date = `${selectedYear}-${selectedMonth.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
                      const status = getAttendanceStatus(student.studentId, date);
                      return (
                        <td
                          key={day}
                          style={{
                            padding: '0.5rem',
                            textAlign: 'center',
                            borderBottom: '1px solid #e0e0e0',
                            backgroundColor: status !== 'Absent' ? getStatusColor(status) + '20' : '#ffebee',
                            color: getStatusColor(status),
                            fontWeight: 'bold',
                            minWidth: '30px',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                          }}
                          title={`${student.name} - ${date}: ${status}`}
                        >
                          {getStatusSymbol(status)}
                        </td>
                      );
                    })}
                    <td
                      style={{
                        padding: '0.5rem',
                        textAlign: 'center',
                        borderBottom: '1px solid #e0e0e0',
                        backgroundColor: percentage >= 75 ? '#e8f5e8' : percentage >= 50 ? '#fff3e0' : '#ffebee',
                        color: percentage >= 75 ? '#2e7d32' : percentage >= 50 ? '#f57c00' : '#c62828',
                        fontWeight: 'bold',
                        minWidth: '60px'
                      }}
                    >
                      {percentage}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }, [students, selectedMonth, selectedYear, getDaysInMonth, getAttendancePercentage, getAttendanceStatus, getStatusColor, getStatusSymbol, attendanceData.length, debugRefreshData, createSampleAttendance]);

  // ============ MAIN RENDER ============
  return (
    <div style={{ padding: '1rem', background: '#f5f5f5', minHeight: '100vh', fontFamily: '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif' }}>
      <div style={{ background: 'white', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)', marginBottom: '1rem', overflow: 'hidden' }}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid #e0e0e0' }}>
          <h1 style={{ margin: '0 0 1rem 0', color: '#1976d2', fontSize: '1.5rem' }}>📊 Attendance Management - {classId}</h1>

          <div style={{ display: 'flex', marginBottom: '1rem' }}>
            <button
              style={{
                padding: '0.5rem 1rem',
                border: 'none',
                background: viewMode === 'excel' ? '#1976d2' : '#f5f5f5',
                color: viewMode === 'excel' ? 'white' : 'black',
                cursor: 'pointer',
                borderRadius: '4px 4px 0 0',
                marginRight: '2px',
                fontWeight: '500'
              }}
              onClick={() => setViewMode('excel')}
            >
              📊 Excel View
            </button>
            {/* <button
              style={{
                padding: '0.5rem 1rem',
                border: 'none',
                background: viewMode === 'reports' ? '#1976d2' : '#f5f5f5',
                color: viewMode === 'reports' ? 'white' : 'black',
                cursor: 'pointer',
                borderRadius: '4px 4px 0 0',
                marginRight: '2px',
                fontWeight: '500'
              }}
              onClick={() => setViewMode('reports')}
            >
              📄 Reports Manager
            </button> */}
          </div>

          {viewMode === 'excel' && (
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', background: '#f5f5f5', borderRadius: '6px', overflow: 'hidden' }}>
                <button
                  style={{
                    padding: '0.5rem 1rem',
                    border: 'none',
                    background: attendanceMode === 'monthly' ? '#1976d2' : 'transparent',
                    color: attendanceMode === 'monthly' ? 'white' : 'black',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    fontWeight: '500'
                  }}
                  onClick={() => setAttendanceMode('monthly')}
                >
                  📅 Monthly View
                </button>
                <button
                  style={{
                    padding: '0.5rem 1rem',
                    border: 'none',
                    background: attendanceMode === 'daily' ? '#1976d2' : 'transparent',
                    color: attendanceMode === 'daily' ? 'white' : 'black',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    fontWeight: '500'
                  }}
                  onClick={() => setAttendanceMode('daily')}
                >
                  📄 Daily View
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {attendanceMode === 'monthly' ? (
                  <>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                      style={{ padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
                    >
                      {monthNames.map((month, index) => (
                        <option key={index} value={index + 1}>{month}</option>
                      ))}
                    </select>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                      style={{ padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
                    >
                      {[2023, 2024, 2025, 2026].map(year => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </>
                ) : (
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    style={{ padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px', fontSize: '0.9rem' }}
                  />
                )}
              </div>

              <button onClick={exportToExcel} style={{
                padding: '0.5rem 1rem',
                background: '#4caf50',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '0.9rem'
              }}>
                📥 Export CSV
              </button>

              <button onClick={forceRefreshAttendance} style={{
                padding: '0.5rem 1rem',
                background: '#2196F3',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '0.9rem'
              }}>
                🔄 Refresh
              </button>

              <button onClick={debugAttendanceSystem} style={{
                padding: '0.5rem 1rem',
                background: '#9c27b0',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '0.9rem'
              }}>
                🧪 Debug
              </button>

              <button onClick={checkLastCapture} style={{
                padding: '0.5rem 1rem',
                background: '#e91e63',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '500',
                fontSize: '0.9rem'
              }}>
                🔍 Last Capture
              </button>
            </div>
          )}
        </div>

        {/* <div style={{ 
          background: '#f8f9fa', 
          padding: '0.5rem 1rem', 
          fontSize: '0.8rem', 
          color: '#666', 
          fontFamily: 'monospace' 
        }}>
          🔍 Debug: {debugInfo} | Students: {students.length} | Attendance: {attendanceData.length} | Loading: {loading ? 'Yes' : 'No'} | Last Refresh: {new Date(lastRefresh).toLocaleTimeString()} | Real-time: {pollIntervalRef.current ? 'Active' : 'Inactive'}
        </div> */}

        {/* {stats && Object.keys(stats).length > 0 && (
          <div style={{ display: 'flex', gap: '2rem', padding: '1rem 1.5rem', background: '#f8f9fa', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.25rem' }}>Total Students:</span>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#333' }}>{students.length}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.25rem' }}>Present:</span>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#4caf50' }}>{stats.totalPresent || 0}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.25rem' }}>Absent:</span>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#f44336' }}>{stats.totalAbsent || 0}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.25rem' }}>Attendance Rate:</span>
              <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#333' }}>{stats.attendancePercentage || 0}%</span>
            </div>
          </div>
        )} */}
      </div>

      {loading && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          background: 'white',
          borderRadius: '8px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: '40px',
              height: '40px',
              border: '4px solid #f3f3f3',
              borderTop: '4px solid #1976d2',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
              margin: '0 auto 1rem'
            }}></div>
            <p>Loading attendance data...</p>
            <p style={{ fontSize: '0.8rem', color: '#666' }}>{debugInfo}</p>
          </div>
        </div>
      )}

      {error && (
        <div style={{
          background: 'white',
          borderRadius: '8px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          padding: '2rem',
          textAlign: 'center',
          color: '#f44336'
        }}>
          <span style={{ fontSize: '2rem', marginBottom: '1rem', display: 'block' }}>⚠️</span>
          <p>{error}</p>
          <div style={{ marginTop: '1rem' }}>
            <button onClick={forceRefreshAttendance} style={{
              padding: '0.75rem 1.5rem',
              background: '#f44336',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '500',
              marginRight: '1rem'
            }}>
              🔄 Force Reload
            </button>
            <button onClick={debugAttendanceSystem} style={{
              padding: '0.75rem 1.5rem',
              background: '#9c27b0',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: '500'
            }}>
              🧪 Debug System
            </button>
          </div>
        </div>
      )}

      {!loading && !error && viewMode === 'excel' && (
        <div style={{ marginTop: '1rem' }}>
          {attendanceMode === 'daily' ? DailyTable : MonthlyTable}
        </div>
      )}

      {/* {viewMode === 'reports' && (
        <div style={{ background: 'white', borderRadius: '8px', padding: '2rem', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
          <h3>📄 Reports Manager</h3>
          <p>Reports functionality coming soon...</p>
        </div>
      )} */}

      <style>
        {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}
      </style>
    </div>
  );
};

export default ExcelManager;