from flask import Flask, jsonify, request, render_template_string
from flask_cors import CORS
import random
import time
from datetime import datetime
import threading
import queue

app = Flask(__name__)
CORS(app)

# ============================================
# CONFIGURATION
# ============================================
MAIN_SERVER_URL = "http://localhost:3000"

# ============================================
# GLOBAL STATE
# ============================================
sensor_status = {
    'camera': {'active': False, 'last_toggled': None},
    'spo2': {'active': True, 'connected': True},
    'temperature': {'active': True, 'connected': True},
    'weight': {'active': True, 'connected': True},
}

# Activity logs
activity_logs = []
MAX_LOGS = 100

# Measurement queue
measurement_queue = queue.Queue()
current_measurement = {
    'sensor': None,
    'status': 'idle',  # idle, measuring, complete
    'result': None,
    'started_at': None
}

def log_activity(action, details, status='info'):
    """Add activity to logs"""
    log_entry = {
        'timestamp': datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S'),
        'action': action,
        'details': details,
        'status': status
    }
    activity_logs.insert(0, log_entry)
    if len(activity_logs) > MAX_LOGS:
        activity_logs.pop()
    print(f"[{log_entry['timestamp']}] {action}: {details}")

# ============================================
# SWAGGER UI HTML
# ============================================
SWAGGER_HTML = """
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Smart Body Metric - Sensor API</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container { max-width: 1600px; margin: 0 auto; }
        
        .header {
            background: white;
            border-radius: 15px;
            padding: 30px;
            margin-bottom: 20px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .header h1 {
            color: #333;
            font-size: 2.5em;
            margin-bottom: 10px;
        }
        .header .subtitle {
            color: #666;
            font-size: 1.1em;
        }
        .status-badge {
            display: inline-block;
            padding: 8px 16px;
            border-radius: 20px;
            font-weight: bold;
            margin-top: 15px;
            font-size: 0.9em;
            background: #10b981;
            color: white;
        }
        
        .server-info {
            background: #f3f4f6;
            padding: 15px;
            border-radius: 8px;
            margin-bottom: 20px;
            font-size: 0.9em;
        }
        .server-info strong { color: #667eea; }
        
        .stats {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 15px;
            margin-bottom: 20px;
        }
        .stat-card {
            background: white;
            padding: 20px;
            border-radius: 10px;
            text-align: center;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }
        .stat-value {
            font-size: 2.5em;
            font-weight: bold;
            color: #667eea;
            margin-bottom: 5px;
        }
        .stat-label {
            font-size: 0.9em;
            color: #666;
        }
        
        .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 20px;
        }
        
        .panel {
            background: white;
            border-radius: 15px;
            padding: 25px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        .panel h2 {
            color: #333;
            margin-bottom: 20px;
            font-size: 1.5em;
            border-bottom: 3px solid #667eea;
            padding-bottom: 10px;
        }
        
        .current-measurement {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 15px;
            padding: 30px;
            color: white;
            text-align: center;
            min-height: 300px;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
        }
        
        .measurement-icon {
            font-size: 80px;
            margin-bottom: 20px;
            animation: pulse 2s ease-in-out infinite;
        }
        @keyframes pulse {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.1); }
        }
        
        .measurement-text {
            font-size: 1.8em;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .measurement-status {
            font-size: 1.2em;
            opacity: 0.9;
        }
        .measurement-result {
            font-size: 2em;
            margin-top: 20px;
            padding: 15px 30px;
            background: rgba(255,255,255,0.2);
            border-radius: 10px;
        }
        
        .camera-control {
            text-align: center;
            padding: 30px;
        }
        .camera-icon-large {
            font-size: 80px;
            margin-bottom: 20px;
        }
        .camera-text {
            font-size: 1.5em;
            font-weight: bold;
            margin-bottom: 20px;
        }
        .camera-active { color: #10b981; }
        .camera-inactive { color: #ef4444; }
        
        .toggle-btn {
            padding: 15px 40px;
            font-size: 1.1em;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            font-weight: bold;
            transition: all 0.3s;
        }
        .btn-activate {
            background: #10b981;
            color: white;
        }
        .btn-activate:hover { background: #059669; }
        .btn-deactivate {
            background: #ef4444;
            color: white;
        }
        .btn-deactivate:hover { background: #dc2626; }
        
        .logs {
            background: #1f2937;
            border-radius: 10px;
            padding: 20px;
            max-height: 400px;
            overflow-y: auto;
            font-family: 'Courier New', monospace;
        }
        .log-entry {
            padding: 10px;
            margin-bottom: 8px;
            border-radius: 5px;
            font-size: 0.85em;
            animation: slideIn 0.3s;
        }
        @keyframes slideIn {
            from {
                opacity: 0;
                transform: translateX(-20px);
            }
            to {
                opacity: 1;
                transform: translateX(0);
            }
        }
        .log-info { background: #1e40af; color: white; }
        .log-success { background: #065f46; color: white; }
        .log-error { background: #991b1b; color: white; }
        .log-warning { background: #92400e; color: white; }
        
        .log-timestamp {
            color: #d1d5db;
            margin-right: 10px;
            font-size: 0.9em;
        }
        .log-action {
            font-weight: bold;
            margin-right: 10px;
        }
        
        .idle-state {
            opacity: 0.5;
        }
        .measuring-state {
            animation: pulse 2s ease-in-out infinite;
        }
    </style>
</head>
<body>
    <div class="container">
        <!-- Header -->
        <div class="header">
            <h1>🔬 Smart Body Metric - Sensor Monitor</h1>
            <p class="subtitle">Real-time Sensor Monitoring Dashboard</p>
            <span class="status-badge">● Sensor API Online - Port 4000</span>
        </div>
        
        <!-- Server Info -->
        <div class="server-info">
            <strong>📡 Listening for:</strong> Control Dashboard (Mobile Web) | 
            <strong>👤 Current User:</strong> {{ current_user }} | 
            <strong>🕐 Time:</strong> <span id="currentTime">{{ current_time }}</span>
        </div>
        
        <!-- Stats -->
        <div class="stats">
            <div class="stat-card">
                <div class="stat-value" id="totalMeasurements">0</div>
                <div class="stat-label">Total Measurements</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" id="successCount">0</div>
                <div class="stat-label">Successful</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" id="errorCount">0</div>
                <div class="stat-label">Errors</div>
            </div>
            <div class="stat-card">
                <div class="stat-value" id="avgTime">0</div>
                <div class="stat-label">Avg Time (s)</div>
            </div>
        </div>
        
        <!-- Main Grid -->
        <div class="grid">
            <!-- Current Measurement -->
            <div class="panel">
                <h2>📊 Current Measurement</h2>
                <div class="current-measurement" id="currentMeasurement">
                    <div class="measurement-icon idle-state">⏳</div>
                    <div class="measurement-text">Waiting for request...</div>
                    <div class="measurement-status">Click "Ukur" button in Control Dashboard</div>
                </div>
            </div>
            
            <!-- Camera Control -->
            <div class="panel">
                <h2>📷 Camera Status</h2>
                <div class="camera-control">
                    <div class="camera-icon-large" id="cameraIcon">📷</div>
                    <div class="camera-text camera-inactive" id="cameraText">Camera OFF</div>
                    <p style="color: #666; margin-top: 15px;">Camera is controlled from Control Dashboard</p>
                </div>
            </div>
        </div>
        
        <!-- Activity Logs -->
        <div class="panel">
            <h2>📋 Activity Logs (Real-time)</h2>
            <div class="logs" id="activityLogs">
                <div class="log-entry log-success">
                    <span class="log-timestamp">[{{ current_time }}]</span>
                    <span class="log-action">SYSTEM</span>
                    <span>Sensor API started - Waiting for measurement requests...</span>
                </div>
            </div>
        </div>
    </div>
    
    <script>
        const API_URL = window.location.origin;
        let stats = { total: 0, success: 0, error: 0, totalTime: 0 };
        
        // Update clock
        setInterval(() => {
            const now = new Date();
            document.getElementById('currentTime').textContent = 
                now.toISOString().replace('T', ' ').substr(0, 19);
        }, 1000);
        
        // Update stats
        function updateStats() {
            document.getElementById('totalMeasurements').textContent = stats.total;
            document.getElementById('successCount').textContent = stats.success;
            document.getElementById('errorCount').textContent = stats.error;
            const avgTime = stats.total > 0 ? (stats.totalTime / stats.total).toFixed(1) : 0;
            document.getElementById('avgTime').textContent = avgTime;
        }
        
        // Poll current measurement status
        async function pollMeasurementStatus() {
            try {
                const response = await fetch(`${API_URL}/current-measurement`);
                const data = await response.json();
                
                const container = document.getElementById('currentMeasurement');
                
                if (data.status === 'measuring') {
                    const sensorIcons = {
                        'spo2': '💓',
                        'temperature': '🌡️',
                        'height': '📏',
                        'weight': '⚖️',
                        'wingspan': '🤸',
                        'cv-measurement': '📏🤸'
                    };
                    const icon = sensorIcons[data.sensor] || '📊';
                    
                    container.innerHTML = `
                        <div class="measurement-icon measuring-state">${icon}</div>
                        <div class="measurement-text">Measuring ${data.sensor.toUpperCase()}...</div>
                        <div class="measurement-status">Processing data...</div>
                    `;
                } else if (data.status === 'complete') {
                    const sensorIcons = {
                        'spo2': '💓',
                        'temperature': '🌡️',
                        'height': '📏',
                        'weight': '⚖️',
                        'wingspan': '🤸',
                        'cv-measurement': '📏🤸'
                    };
                    const icon = sensorIcons[data.sensor] || '📊';
                    
                    container.innerHTML = `
                        <div class="measurement-icon">✅</div>
                        <div class="measurement-text">${data.sensor.toUpperCase()} Complete!</div>
                        <div class="measurement-result">${data.result}</div>
                    `;
                    
                    // Reset after 3 seconds
                    setTimeout(() => {
                        if (data.status === 'complete') {
                            container.innerHTML = `
                                <div class="measurement-icon idle-state">⏳</div>
                                <div class="measurement-text">Waiting for next request...</div>
                                <div class="measurement-status">Ready to measure</div>
                            `;
                        }
                    }, 3000);
                } else {
                    container.innerHTML = `
                        <div class="measurement-icon idle-state">⏳</div>
                        <div class="measurement-text">Waiting for request...</div>
                        <div class="measurement-status">Click "Ukur" button in Control Dashboard</div>
                    `;
                }
            } catch (error) {
                console.error('Error polling measurement status:', error);
            }
        }
        
        // Poll camera status
        async function pollCameraStatus() {
            try {
                const response = await fetch(`${API_URL}/camera-status`);
                const data = await response.json();
                
                const icon = document.getElementById('cameraIcon');
                const text = document.getElementById('cameraText');
                
                if (data.active) {
                    text.textContent = 'Camera ON';
                    text.className = 'camera-text camera-active';
                    icon.textContent = '📹';
                } else {
                    text.textContent = 'Camera OFF';
                    text.className = 'camera-text camera-inactive';
                    icon.textContent = '📷';
                }
            } catch (error) {
                console.error('Error polling camera status:', error);
            }
        }
        
        // Poll logs
        async function pollLogs() {
            try {
                const response = await fetch(`${API_URL}/logs`);
                const data = await response.json();
                
                const logsContainer = document.getElementById('activityLogs');
                logsContainer.innerHTML = '';
                
                data.logs.slice(0, 20).forEach(log => {
                    const logEntry = document.createElement('div');
                    logEntry.className = `log-entry log-${log.status}`;
                    logEntry.innerHTML = `
                        <span class="log-timestamp">[${log.timestamp}]</span>
                        <span class="log-action">${log.action}</span>
                        <span>${log.details}</span>
                    `;
                    logsContainer.appendChild(logEntry);
                });
            } catch (error) {
                console.error('Failed to poll logs:', error);
            }
        }
        
        // Poll stats
        async function pollStats() {
            try {
                const response = await fetch(`${API_URL}/stats`);
                const data = await response.json();
                stats = data.stats;
                updateStats();
            } catch (error) {
                console.error('Error polling stats:', error);
            }
        }
        
        // Auto-refresh
        setInterval(pollMeasurementStatus, 500);  // Fast polling for measurement
        setInterval(pollCameraStatus, 2000);
        setInterval(pollLogs, 2000);
        setInterval(pollStats, 3000);
        
        // Initial load
        pollMeasurementStatus();
        pollCameraStatus();
        pollLogs();
        pollStats();
    </script>
</body>
</html>
"""

@app.route('/')
def swagger_ui():
    """Swagger UI"""
    current_time = datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
    return render_template_string(
        SWAGGER_HTML, 
        current_time=current_time,
        current_user="Aftaputra"
    )

# ============================================
# API ENDPOINTS
# ============================================

@app.route('/status', methods=['GET'])
def status():
    return jsonify({
        'success': True,
        'message': 'Sensor API is running',
        'sensors': sensor_status,
        'timestamp': datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
    })

@app.route('/camera-status', methods=['GET'])
def get_camera_status():
    return jsonify({
        'success': True,
        'active': sensor_status['camera']['active']
    })

@app.route('/camera/toggle', methods=['POST'])
def toggle_camera():
    data = request.json
    state = data.get('state', False)
    
    sensor_status['camera']['active'] = state
    sensor_status['camera']['last_toggled'] = time.time()
    
    action = 'Camera activated' if state else 'Camera deactivated'
    log_activity('CAMERA', action, 'success')
    
    return jsonify({
        'success': True,
        'camera_active': sensor_status['camera']['active']
    })

@app.route('/measure/<sensor_type>', methods=['POST'])
def measure(sensor_type):
    """Measurement endpoint - triggered from Control Dashboard"""
    
    # Check camera for CV sensors
    cv_sensors = ['height', 'wingspan', 'cv-measurement']
    if sensor_type in cv_sensors and not sensor_status['camera']['active']:
        log_activity(f'MEASURE', f'❌ {sensor_type.upper()} failed: Camera not active', 'error')
        return jsonify({
            'success': False,
            'error': 'Camera must be activated first'
        }), 400
    
    # Update current measurement status
    current_measurement['sensor'] = sensor_type
    current_measurement['status'] = 'measuring'
    current_measurement['result'] = None
    current_measurement['started_at'] = time.time()
    
    log_activity(f'REQUEST', f'📥 Measurement request received: {sensor_type.upper()}', 'info')
    log_activity(f'MEASURE/{sensor_type.upper()}', f'🔵 Starting measurement...', 'info')
    
    # Simulate measurement delay
    delay = 3 if sensor_type in cv_sensors else 2
    time.sleep(delay)
    
    # Generate result
    result = None
    if sensor_type == 'spo2':
        spo2 = round(95 + random.random() * 5, 1)
        hr = int(60 + random.random() * 40)
        result = f"SpO2: {spo2}%, HR: {hr} bpm"
    elif sensor_type == 'temperature':
        temp = round(36.0 + random.random() * 2, 1)
        result = f"{temp}°C"
    elif sensor_type == 'height':
        height = int(150 + random.random() * 30)
        result = f"{height} cm"
    elif sensor_type == 'weight':
        weight = round(45 + random.random() * 30, 1)
        result = f"{weight} kg"
    elif sensor_type == 'wingspan':
        wingspan = int(140 + random.random() * 40)
        result = f"{wingspan} cm"
    elif sensor_type == 'cv-measurement':
        # Generate both height and wingspan sekaligus
        height = int(150 + random.random() * 40)  # 150-190 cm
        wingspan = int(140 + random.random() * 60)  # 140-200 cm
        result = f"Height: {height} cm | Wingspan: {wingspan} cm"
        log_activity(f'CV', f'📏 Height: {height} cm, 🤸 Wingspan: {wingspan} cm', 'info')
    else:
        current_measurement['status'] = 'idle'
        log_activity(f'MEASURE', f'❌ Unknown sensor type: {sensor_type}', 'error')
        return jsonify({'success': False, 'error': 'Unknown sensor type'}), 400
    
    # Update status
    current_measurement['status'] = 'complete'
    current_measurement['result'] = result
    
    elapsed = time.time() - current_measurement['started_at']
    
    log_activity(f'MEASURE/{sensor_type.upper()}', f'✅ Measurement complete: {result} ({elapsed:.1f}s)', 'success')
    log_activity(f'RESPONSE', f'📤 Sending result back to Control Dashboard', 'success')
    
    return jsonify({
        'success': True,
        'sensor_type': sensor_type,
        'formatted': result,
        'elapsed_time': elapsed,
        'timestamp': time.time()
    })

@app.route('/current-measurement', methods=['GET'])
def get_current_measurement():
    """Get current measurement status for UI polling"""
    return jsonify({
        'success': True,
        'sensor': current_measurement['sensor'],
        'status': current_measurement['status'],
        'result': current_measurement['result']
    })

@app.route('/logs', methods=['GET'])
def get_logs():
    """Get activity logs"""
    return jsonify({
        'success': True,
        'logs': activity_logs
    })

@app.route('/stats', methods=['GET'])
def get_stats():
    """Get statistics"""
    total = len([log for log in activity_logs if 'MEASURE/' in log['action'] and log['status'] == 'success'])
    success = len([log for log in activity_logs if 'complete:' in log['details'].lower()])
    error = len([log for log in activity_logs if log['status'] == 'error'])
    
    # Calculate average time
    measurement_logs = [log for log in activity_logs if 'complete:' in log['details'].lower()]
    total_time = 0
    for log in measurement_logs:
        if '(' in log['details'] and 's)' in log['details']:
            try:
                time_str = log['details'].split('(')[1].split('s)')[0]
                total_time += float(time_str)
            except:
                pass
    
    return jsonify({
        'success': True,
        'stats': {
            'total': total,
            'success': success,
            'error': error,
            'totalTime': total_time
        }
    })

if __name__ == '__main__':
    log_activity('SYSTEM', '🚀 Sensor API started - Listening for measurement requests from Control Dashboard', 'success')
    
    print("\n" + "="*70)
    print("🔬 Smart Body Metric - Sensor API")
    print("="*70)
    print("📡 Swagger UI: http://localhost:4000")
    print("🎯 Waiting for: Control Dashboard measurement requests")
    print("📌 Sensors: SpO2, Temperature, Height (CV), Weight, Wingspan (CV), CV-Measurement")
    print("="*70 + "\n")
    
    app.run(host='0.0.0.0', port=4000, debug=False, threaded=True)