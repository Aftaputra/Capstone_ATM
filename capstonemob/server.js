const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
const { 
  insertUser, 
  getUserBySessionId,
  getActiveSession,
  completeSession,
  completeAllActiveSessions,
  getAllUsers,
  insertMeasurement,
  getMeasurementsBySessionId,
  getCompleteSessionData,
  createMeasurementTask,
  getPendingTask,
  startTask,
  completeTask,
  getTaskById
} = require('./server/database');

const { spawn } = require('child_process');
let pythonProcess = null;

const app = express();
const PORT = 3000;

// ============================================
// CONFIGURATION
// ============================================
const SENSOR_API_URL = "http://localhost:4000";

// ============================================
// MIDDLEWARE
// ============================================
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ============================================
// PAGE ROUTES
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/identity', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'identity.html'));
});

app.get('/control', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

app.get('/results', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'results.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/kendali', (req, res) => {
  res.redirect('/');
});

// ============================================
// API - SESSION MANAGEMENT
// ============================================

app.post('/api/session', (req, res) => {
  console.log('📥 Received session creation request:', req.body);
  
  const sessionData = req.body;
  const sessionId = generateSessionId();
  
  const userData = {
    sessionId,
    name: sessionData.name,
    age: sessionData.age,
    gender: sessionData.gender,
    email: sessionData.email
  };

  console.log('💾 Attempting to save user to database...');

  insertUser(userData, (err, result) => {
    if (err) {
      console.error('❌ Error saving user to database:', err);
      return res.status(500).json({ 
        success: false, 
        error: 'Failed to save user data',
        details: err.message
      });
    }

    console.log(`✅ Session saved successfully: ${sessionData.name} (${sessionId})`);
    
    res.json({ 
      success: true, 
      sessionId,
      message: 'Session created successfully'
    });
  });
});

app.get('/api/session/active', (req, res) => {
  getActiveSession((err, activeSession) => {
    if (err || !activeSession) {
      return res.status(404).json({
        success: false,
        error: 'No active session'
      });
    }

    getMeasurementsBySessionId(activeSession.session_id, (err, measurements) => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Failed to get measurements'
        });
      }

      res.json({
        success: true,
        session: {
          id: activeSession.session_id,
          name: activeSession.name,
          age: activeSession.age,
          gender: activeSession.gender,
          email: activeSession.email,
          status: activeSession.status,
          createdAt: activeSession.created_at,
          measurements
        }
      });
    });
  });
});

app.post('/api/session/:sessionId/complete', (req, res) => {
  const { sessionId } = req.params;

  completeSession(sessionId, (err, result) => {
    if (err) {
      console.error('❌ Error completing session:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to complete session'
      });
    }

    console.log(`✅ Session completed: ${sessionId}`);

    res.json({
      success: true,
      message: 'Session completed',
      sessionId
    });
  });
});

app.get('/api/session/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  
  console.log('📥 Get session request:', sessionId);
  
  getCompleteSessionData(sessionId, (err, data) => {
    if (err) {
      console.error('❌ Session not found:', sessionId);
      return res.status(404).json({ 
        success: false, 
        error: 'Session not found' 
      });
    }

    const measurements = {};
    data.measurements.forEach(m => {
      measurements[m.sensor_type] = {
        result: m.result,
        timestamp: m.measured_at
      };
    });

    res.json({ 
      success: true, 
      session: {
        id: data.user.session_id,
        name: data.user.name,
        age: data.user.age,
        gender: data.user.gender,
        email: data.user.email,
        status: data.user.status,
        createdAt: data.user.created_at,
        completedAt: data.user.completed_at,
        measurements,
      }
    });
  });
});

app.get('/api/sessions', (req, res) => {
  getAllUsers((err, users) => {
    if (err) {
      console.error('❌ Error getting all users:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to get sessions'
      });
    }

    console.log(`📋 Retrieved ${users.length} sessions`);

    res.json({
      success: true,
      sessions: users
    });
  });
});

// ============================================
// API - CAMERA CONTROL
// ============================================

if (!global.cameraState) {
  global.cameraState = {
    isActive: false,
    lastToggled: null
  };
}

app.post('/api/camera/toggle', (req, res) => {
  const { state } = req.body;

  global.cameraState.isActive = state;
  global.cameraState.lastToggled = Date.now();

  console.log(`📷 Camera ${state ? 'ON' : 'OFF'}`);

  // Sync camera state to Sensor API
  axios.post(`${SENSOR_API_URL}/camera/toggle`, { state })
    .catch(err => console.error('⚠️  Failed to sync camera to Sensor API:', err.message));

  res.json({
    success: true,
    camera: {
      isActive: global.cameraState.isActive
    }
  });
});

app.get('/api/camera/status', (req, res) => {
  res.json({
    success: true,
    camera: {
      isActive: global.cameraState.isActive,
      lastToggled: global.cameraState.lastToggled
    }
  });
});

// ============================================
// API - MEASUREMENT TASKS (with Sensor API Integration)
// ============================================

app.post('/api/measurement/start', (req, res) => {
  const { sensorType } = req.body;
  
  console.log('📥 Measurement request:', sensorType); // ✅ Tambah log
  
  if (!sensorType) {
    return res.status(400).json({
      success: false,
      error: 'sensorType is required'
    });
  }
  if (sensorType === 'cv-measurement') {
    console.log('📏 Starting CV measurement (running Python script)...');
    
    // Kill previous Python process if exists
    if (pythonProcess) {
      console.log('🛑 Killing previous Python process...');
      pythonProcess.kill();
      pythonProcess = null;
    }
    
    // ✅ Run Python script (path absolut ke D:\ELINS\)
    const pythonScriptPath = 'D:\\ELINS\\Wingspan_Height.py';
    
    console.log(`🐍 Running: python3 ${pythonScriptPath}`);
    
    pythonProcess = spawn('python3', [pythonScriptPath], {
      cwd: 'D:\\ELINS'  // Working directory
    });
    
    pythonProcess.stdout.on('data', (data) => {
      console.log(`[Python] ${data.toString().trim()}`);
    });
    
    pythonProcess.stderr.on('data', (data) => {
      console.error(`[Python Error] ${data.toString().trim()}`);
    });
    
    pythonProcess.on('close', (code) => {
      console.log(`[Python] Process exited with code ${code}`);
      pythonProcess = null;
    });
    
    // Set device state
    if (global.deviceState) {
      global.deviceState.currentMeasurement = {
        sensorType: 'cv-measurement',
        status: 'start',
        timestamp: Date.now()
      };
    }
    
    return res.json({
      success: true,
      task: {
        sensorType: 'cv-measurement',
        status: 'measuring',
        message: 'CV measurement in progress (Python script running)...'
      }
    });
  }

  // ✅ UPDATE: Cek apakah sensor memerlukan kamera
  const cvSensors = ['height', 'wingspan', 'cv-measurement']; // ✅ TAMBAHKAN cv-measurement
  if (cvSensors.includes(sensorType)) {
    if (!global.cameraState || !global.cameraState.isActive) {
      console.log('❌ Camera not active for CV measurement'); // ✅ Tambah log
      return res.status(400).json({
        success: false,
        error: 'Camera must be activated first for CV measurements'
      });
    }
  }

  getActiveSession((err, activeSession) => {
    if (err || !activeSession) {
      return res.status(404).json({
        success: false,
        error: 'No active session. Please input identity first.'
      });
    }

    const taskData = {
      sessionId: activeSession.session_id,
      sensorType
    };

    createMeasurementTask(taskData, (err, task) => {
      if (err) {
        console.error('❌ Error creating task:', err);
        return res.status(500).json({
          success: false,
          error: 'Failed to create measurement task'
        });
      }

      console.log(`📋 Task created: ${sensorType} for ${activeSession.name}`);

      // Notify device UI
      if (global.deviceState) {
        global.deviceState.currentMeasurement = {
          sensorType,
          status: 'start',
          timestamp: Date.now()
        };
      }

      // Forward request to Sensor API
      axios.post(`${SENSOR_API_URL}/measure/${sensorType}`, {}, { timeout: 30000 })
        .then(response => {
          const sensorData = response.data;
          
          if (sensorData.success) {
            const result = sensorData.formatted;
            
            console.log(`✅ Sensor result: ${sensorType} = ${result}`); // ✅ Tambah log
            
            // Complete task with result
            completeTask(task.id, result, (err) => {
              if (err) {
                console.error('❌ Error completing task:', err);
              }
              
              // Save to measurements table
              const measurementData = {
                sessionId: activeSession.session_id,
                sensorType,
                result
              };

              insertMeasurement(measurementData, (err) => {
                if (err) {
                  console.error('❌ Error saving measurement:', err);
                } else {
                  console.log(`✅ Measurement saved: ${sensorType} = ${result}`);
                }
              });
            });

            // Notify device UI - complete
            if (global.deviceState) {
              global.deviceState.currentMeasurement = {
                sensorType,
                status: 'complete',
                timestamp: Date.now()
              };
            }

            res.json({
              success: true,
              task: {
                id: task.id,
                sensorType,
                result,
                status: 'complete'
              },
              session: {
                id: activeSession.session_id,
                name: activeSession.name
              }
            });
          } else {
            console.error('❌ Sensor API error:', sensorData.error); // ✅ Tambah log
            res.status(500).json({
              success: false,
              error: sensorData.error || 'Sensor measurement failed'
            });
          }
        })
        .catch(error => {
          console.error('❌ Error calling Sensor API:', error.message);
          res.status(500).json({
            success: false,
            error: 'Failed to communicate with sensor: ' + error.message
          });
        });
    });
  });
});

app.get('/api/esp32/poll', (req, res) => {
  getPendingTask((err, task) => {
    if (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to get task'
      });
    }

    if (task) {
      startTask(task.id, (err) => {
        if (err) {
          return res.status(500).json({
            success: false,
            error: 'Failed to start task'
          });
        }

        res.json({
          success: true,
          task: {
            id: task.id,
            sessionId: task.session_id,
            userName: task.user_name,
            sensorType: task.sensor_type,
            status: 'measuring'
          }
        });
      });
    } else {
      res.json({
        success: true,
        task: null
      });
    }
  });
});

app.post('/api/esp32/result', (req, res) => {
  const { taskId, result } = req.body;

  if (!taskId || !result) {
    return res.status(400).json({
      success: false,
      error: 'taskId and result are required'
    });
  }

  getTaskById(taskId, (err, task) => {
    if (err || !task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      });
    }

    completeTask(taskId, result, (err) => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Failed to complete task'
        });
      }

      const measurementData = {
        sessionId: task.session_id,
        sensorType: task.sensor_type,
        result
      };

      insertMeasurement(measurementData, (err) => {
        if (err) {
          console.error('❌ Error saving measurement:', err);
        } else {
          console.log(`✅ Measurement saved: ${task.sensor_type} = ${result}`);
        }
      });

      if (global.deviceState) {
        global.deviceState.currentMeasurement = {
          sensorType: task.sensor_type,
          status: 'complete',
          timestamp: Date.now()
        };
      }

      res.json({
        success: true,
        message: 'Result saved successfully'
      });
    });
  });
});

app.get('/api/measurement/status/:taskId', (req, res) => {
  const { taskId } = req.params;

  getTaskById(taskId, (err, task) => {
    if (err || !task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found'
      });
    }

    res.json({
      success: true,
      task: {
        id: task.id,
        sensorType: task.sensor_type,
        status: task.status,
        result: task.result,
        createdAt: task.created_at,
        completedAt: task.completed_at
      }
    });
  });
});

// ============================================
// API - DEVICE UI
// ============================================

if (!global.deviceState) {
  global.deviceState = {
    currentMeasurement: null
  };
}

app.get('/api/device/current-measurement', (req, res) => {
  res.json({
    success: true,
    measurement: global.deviceState.currentMeasurement || null
  });
});

app.get('/api/stats', (req, res) => {
  getAllUsers((err, users) => {
    if (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to get stats'
      });
    }

    const total = users.filter(s => s.status === 'completed').length;
    
    const today = new Date().toISOString().split('T')[0];
    const todayCount = users.filter(s => {
      if (s.status !== 'completed' || !s.completed_at) return false;
      const sessionDate = new Date(s.completed_at).toISOString().split('T')[0];
      return sessionDate === today;
    }).length;

    res.json({
      success: true,
      stats: {
        total,
        today
      }
    });
  });
});

// ============================================
// HELPER FUNCTIONS
// ============================================

function generateSessionId() {
  return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
}

// ============================================
// START SERVER
// ============================================

// ============================================
// API - CV MEASUREMENT (Integration with Python)
// ============================================

// Endpoint: Receive CV measurement data from Python script
app.post('/api/cv/measurement', (req, res) => {
  const { filename, width_cm, adjusted_height_cm, adjustment_cm, prediction } = req.body;
  
  console.log('📥 CV Measurement received from Python:', req.body);
  
  getActiveSession((err, activeSession) => {
    if (err || !activeSession) {
      console.log('⚠️ No active session for CV measurement');
      return res.status(404).json({
        success: false,
        error: 'No active session'
      });
    }
    
    // Format result
    const heightValue = adjusted_height_cm ? `${adjusted_height_cm} cm` : '-';
    const wingspanValue = width_cm ? `${width_cm} cm` : '-';
    const result = `Height: ${heightValue} | Wingspan: ${wingspanValue}`;
    
    console.log(`✅ Formatted result: ${result}`);
    
    // Save to database (cv-measurement)
    const measurementData = {
      sessionId: activeSession.session_id,
      sensorType: 'cv-measurement',
      result: result
    };
    
    insertMeasurement(measurementData, (err) => {
      if (err) {
        console.error('❌ Error saving CV measurement:', err);
        return res.status(500).json({
          success: false,
          error: 'Failed to save measurement'
        });
      }
      
      // Also save individual height and wingspan
      insertMeasurement({
        sessionId: activeSession.session_id,
        sensorType: 'height',
        result: heightValue
      }, () => {});
      
      insertMeasurement({
        sessionId: activeSession.session_id,
        sensorType: 'wingspan',
        result: wingspanValue
      }, () => {});
      
      console.log(`✅ CV Measurement saved to database: ${result}`);
      
      // Update device state (untuk NeutralinoJS display)
      if (global.deviceState) {
        global.deviceState.currentMeasurement = {
          sensorType: 'cv-measurement',
          status: 'complete',
          result: result,
          timestamp: Date.now()
        };
      }
      
      res.json({
        success: true,
        message: 'CV measurement saved successfully',
        result: result
      });
    });
  });
});

// Endpoint: Receive CV status updates from Python
app.post('/api/cv/status', (req, res) => {
  const { status, message } = req.body;
  
  console.log(`📷 CV Status Update: ${status} - ${message}`);
  
  // Update global state
  if (global.deviceState) {
    global.deviceState.cvStatus = {
      status,
      message,
      timestamp: Date.now()
    };
  }
  
  res.json({ success: true });
});

// Endpoint: Get CV status (untuk frontend polling)
app.get('/api/cv/status', (req, res) => {
  const cvStatus = global.deviceState?.cvStatus || {
    status: 'idle',
    message: '',
    timestamp: null
  };
  
  res.json({
    success: true,
    status: cvStatus
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('\n🚀 Smart Body Metric Mobile Web');
  console.log('================================');
  console.log(`📱 Local: http://localhost:${PORT}`);
  console.log(`📱 Network: http://192.168.4.1:${PORT}`);
  console.log(`🔗 QR Access: http://192.168.4.1:${PORT}/kendali`);
  console.log(`👤 Admin: http://localhost:${PORT}/admin`);
  console.log(`🔬 Sensor API: ${SENSOR_API_URL}`);
  console.log('================================\n');
});