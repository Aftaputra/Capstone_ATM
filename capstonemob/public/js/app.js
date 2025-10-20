// Smart Body Metric Mobile Web App
// Main application logic and utilities

class SmartBodyMetricApp {
    constructor() {
        this.currentSession = null;
        this.completedMeasurements = 0;
        this.totalMeasurements = 4; // Sekarang jadi 4: SpO2, Temperature, CV-Measurement, Weight
        this.measurements = {};
        this.cameraActive = false;
    }

    // Session Management
    async createSession(userData) {
        try {
            const response = await fetch('/api/session', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(userData)
            });

            const result = await response.json();
            
            if (result.success) {
                this.currentSession = result.sessionId;
                this.storeUserData({
                    ...userData,
                    sessionId: result.sessionId
                });
                return result.sessionId;
            } else {
                throw new Error(result.error || 'Failed to create session');
            }
        } catch (error) {
            console.error('Session creation failed:', error);
            showNotification('Gagal membuat sesi: ' + error.message, 'error');
            return null;
        }
    }

    // Local Storage Management
    storeUserData(userData) {
        localStorage.setItem('smartBodyMetric_userData', JSON.stringify(userData));
    }

    getUserData() {
        const data = localStorage.getItem('smartBodyMetric_userData');
        return data ? JSON.parse(data) : null;
    }

    storeMeasurements(measurements) {
        localStorage.setItem('smartBodyMetric_measurements', JSON.stringify(measurements));
    }

    getMeasurements() {
        const data = localStorage.getItem('smartBodyMetric_measurements');
        return data ? JSON.parse(data) : {};
    }

    clearSession() {
        console.log('🧹 Clearing session data...');
        localStorage.removeItem('smartBodyMetric_userData');
        localStorage.removeItem('smartBodyMetric_measurements');
        this.currentSession = null;
        this.completedMeasurements = 0;
        this.measurements = {};
        this.cameraActive = false;
        console.log('✅ Session cleared');
    }
}

// Global app instance
const app = new SmartBodyMetricApp();

// Utility Functions
function showNotification(message, type = 'success') {
    const notification = document.createElement('div');
    const bgColor = type === 'success' ? 'bg-green-500' : 'bg-red-500';
    const icon = type === 'success' ? '✅' : '⚠️';
    
    notification.className = `fixed top-4 right-4 ${bgColor} text-white p-4 rounded-xl shadow-xl z-50 max-w-sm`;
    notification.innerHTML = `
        <div class="flex items-start gap-3">
            <span class="text-xl">${icon}</span>
            <div>
                <p class="text-sm font-medium">${message}</p>
            </div>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, type === 'success' ? 3000 : 5000);
}

function showTransition(message, callback) {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 bg-primary/90 flex items-center justify-center z-50';
    overlay.innerHTML = `
        <div class="text-center text-white">
            <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
            <p class="text-lg font-semibold">${message}</p>
        </div>
    `;
    
    document.body.appendChild(overlay);
    
    setTimeout(() => {
        overlay.remove();
        if (callback) callback();
    }, 1000);
}

// Identity Form Handler
async function handleIdentitySubmit() {
    const form = document.getElementById('identityForm');
    const formData = new FormData(form);
    
    const userData = {
        name: formData.get('name'),
        age: parseInt(formData.get('age')),
        gender: formData.get('gender'),
        email: formData.get('email')
    };

    // Validation
    if (!userData.name || !userData.age || !userData.gender || !userData.email) {
        showNotification('Mohon isi semua field yang diperlukan', 'error');
        return;
    }

    if (userData.age < 1 || userData.age > 120) {
        showNotification('Usia harus antara 1-120 tahun', 'error');
        return;
    }

    // Clear previous session data before creating new one
    app.clearSession();

    // Create session
    showTransition('Menyimpan data...', async () => {
        const sessionId = await app.createSession(userData);
        if (sessionId) {
            showNotification('Data berhasil disimpan!');
            setTimeout(() => {
                window.location.href = '/control';
            }, 1000);
        }
    });
}

// Control Page Functions
function initializeControlPage() {
    const userData = app.getUserData();
    
    if (!userData) {
        showNotification('Data tidak ditemukan. Silakan isi form terlebih dahulu.', 'error');
        setTimeout(() => {
            window.location.href = '/identity';
        }, 2000);
        return;
    }

    // Set session info
    document.getElementById('sessionInfo').textContent = `Sesi untuk: ${userData.name}`;
    app.currentSession = userData.sessionId;

    // Reset completed measurements counter
    app.completedMeasurements = 0;

    // Initialize sensor buttons
    initializeSensorButtons();
    
    // Load existing measurements
    loadExistingMeasurements();
    
    // Initialize finish button
    initializeFinishButton();
    
    // Initialize camera toggle
    initializeCameraToggle();
}

function initializeSensorButtons() {
    const measureButtons = document.querySelectorAll('.measure-btn');
    
    measureButtons.forEach(button => {
        button.addEventListener('click', async function() {
            const sensorCard = this.closest('.sensor-card');
            const sensorType = sensorCard.dataset.sensor;
            
            if (this.textContent.includes('Ukur')) {
                await performMeasurement(sensorType, sensorCard, this);
            } else if (this.textContent === 'Ukur Ulang') {
                await remeasurement(sensorType, sensorCard, this);
            }
        });
    });
}

async function performMeasurement(sensorType, card, button) {
    const sensorName = getSensorDisplayName(sensorType);
    
    // Cek apakah sensor butuh kamera (CV measurement)
if (sensorType === 'cv-measurement') {
    showLoadingModal(`CV Measurement dimulai...`, `Python script sedang berjalan...`);
    
    // Trigger measurement
    const startResponse = await fetch('/api/measurement/start', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({sensorType: 'cv-measurement'})
    });
    
    const startData = await startResponse.json();
    
    if (!startData.success) {
        throw new Error(startData.error || 'Failed to start CV measurement');
    }
    
    console.log('⏳ Waiting for Python script to complete...');
    
    // ✅ Poll untuk result (max 60 detik)
    let attempts = 0;
    const maxAttempts = 120; // 60 detik (500ms interval)
    
    const pollInterval = setInterval(async () => {
        attempts++;
        
        try {
            // Check device state untuk result
            const statusResponse = await fetch('/api/device/current-measurement');
            const statusData = await statusResponse.json();
            
            if (statusData.success && statusData.measurement) {
                const { sensorType: measType, status, result } = statusData.measurement;
                
                if (measType === 'cv-measurement' && status === 'complete' && result) {
                    clearInterval(pollInterval);
                    
                    console.log('✅ CV Result received:', result);
                    
                    // Update UI
                    updateMeasurementUI(card, button, result);
                    
                    // Parse & save
                    const heightMatch = result.match(/Height:\s*([^\|]+)/);
                    const wingspanMatch = result.match(/Wingspan:\s*(.+)/);
                    
                    if (heightMatch && wingspanMatch) {
                        app.measurements['height'] = heightMatch[1].trim();
                        app.measurements['wingspan'] = wingspanMatch[1].trim();
                    }
                    
                    app.completedMeasurements++;
                    updateProgress();
                    app.storeMeasurements(app.measurements);
                    
                    hideLoadingModal();
                    showNotification(`CV Measurement selesai!`);
                }
            }
        } catch (error) {
            console.error('Poll error:', error);
        }
        
        if (attempts >= maxAttempts) {
            clearInterval(pollInterval);
            hideLoadingModal();
            button.disabled = false;
            button.innerHTML = originalText;
            showNotification('CV measurement timeout', 'error');
        }
    }, 500);
}
    
    // Show loading
    showLoadingModal(`Mengirim perintah ke sensor...`, `Sensor: ${sensorName}`);
    
    // Disable button
    button.disabled = true;
    const originalText = button.innerHTML;
    button.textContent = 'Menunggu...';
    
    try {
        // Call measurement API
        showLoadingModal(`Sensor ${sensorName} sedang mengukur...`, `Mohon tunggu sebentar`);
        
        const startResponse = await fetch('/api/measurement/start', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sensorType: sensorType
            })
        });

        const startData = await startResponse.json();

        if (!startData.success) {
            throw new Error(startData.error || 'Failed to start measurement');
        }

        // Get result directly from response
        const result = startData.task.result;
        
        console.log('✅ Measurement complete:', result);

        // Update UI
        updateMeasurementUI(card, button, result);
        
        // Untuk CV measurement, simpan sebagai height dan wingspan terpisah
        if (sensorType === 'cv-measurement') {
            // Parse result (format: "Height: 170 cm | Wingspan: 165 cm")
            const heightMatch = result.match(/Height:\s*([^\|]+)/);
            const wingspanMatch = result.match(/Wingspan:\s*(.+)/);
            
            if (heightMatch && wingspanMatch) {
                app.measurements['height'] = heightMatch[1].trim();
                app.measurements['wingspan'] = wingspanMatch[1].trim();
            }
        } else {
            app.measurements[sensorType] = result;
        }
        
        // Update progress
        app.completedMeasurements++;
        updateProgress();
        
        // Store measurements
        app.storeMeasurements(app.measurements);
        
        hideLoadingModal();
        showNotification(`${sensorName} berhasil diukur!`);
        
    } catch (error) {
        hideLoadingModal();
        button.disabled = false;
        button.innerHTML = originalText;
        
        showNotification(`Gagal: ${error.message}`, 'error');
    }
}

async function remeasurement(sensorType, card, button) {
    // Reset measurement
    app.completedMeasurements--;
    
    if (sensorType === 'cv-measurement') {
        delete app.measurements['height'];
        delete app.measurements['wingspan'];
    } else {
        delete app.measurements[sensorType];
    }
    
    // Reset UI
    const checkIcon = card.querySelector('.check-icon');
    checkIcon.classList.add('hidden');
    
    button.classList.remove('bg-success');
    button.classList.add('bg-primary');
    
    // Perform new measurement
    await performMeasurement(sensorType, card, button);
}

function updateMeasurementUI(card, button, result) {
    const resultText = card.querySelector('.result-text');
    const checkIcon = card.querySelector('.check-icon');
    
    resultText.textContent = result;
    checkIcon.classList.remove('hidden');
    
    // Update button
    button.textContent = 'Ukur Ulang';
    button.classList.remove('bg-primary', 'bg-gradient-to-r', 'from-green-500', 'to-emerald-600');
    button.classList.add('bg-success');
    button.disabled = false;
}

function updateProgress() {
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');
    const finishBtn = document.getElementById('finishBtn');
    
    const percentage = (app.completedMeasurements / app.totalMeasurements) * 100;
    
    progressBar.style.width = `${percentage}%`;
    progressText.textContent = `${app.completedMeasurements}/${app.totalMeasurements} selesai`;
    
    // Update finish button
    finishBtn.textContent = `Selesai & Lihat Hasil (${app.completedMeasurements}/${app.totalMeasurements})`;
    
    if (app.completedMeasurements === app.totalMeasurements) {
        finishBtn.disabled = false;
        finishBtn.classList.remove('bg-gray-400');
        finishBtn.classList.add('bg-success');
    } else {
        finishBtn.disabled = true;
        finishBtn.classList.add('bg-gray-400');
        finishBtn.classList.remove('bg-success');
    }
}

function loadExistingMeasurements() {
    const measurements = app.getMeasurements();
    
    // Check if we have both height and wingspan (meaning CV measurement was done)
    if (measurements.height && measurements.wingspan) {
        const card = document.querySelector('[data-sensor="cv-measurement"]');
        if (card) {
            const button = card.querySelector('.measure-btn');
            const result = `Height: ${measurements.height} | Wingspan: ${measurements.wingspan}`;
            
            updateMeasurementUI(card, button, result);
            app.completedMeasurements++;
        }
    }
    
    // Load other measurements
    Object.keys(measurements).forEach(sensorType => {
        if (sensorType !== 'height' && sensorType !== 'wingspan') {
            const card = document.querySelector(`[data-sensor="${sensorType}"]`);
            if (card) {
                const button = card.querySelector('.measure-btn');
                const result = measurements[sensorType];
                
                updateMeasurementUI(card, button, result);
                app.completedMeasurements++;
                app.measurements[sensorType] = result;
            }
        }
    });
    
    updateProgress();
}

function initializeFinishButton() {
    const finishBtn = document.getElementById('finishBtn');
    finishBtn.addEventListener('click', function() {
        if (app.completedMeasurements === app.totalMeasurements) {
            finishSession();
        }
    });
}

async function finishSession() {
    const userData = app.getUserData();
    
    if (userData && userData.sessionId) {
        try {
            // Complete session on server
            await fetch(`/api/session/${userData.sessionId}/complete`, {
                method: 'POST'
            });
            console.log('✅ Session completed on server');
        } catch (error) {
            console.error('Error completing session:', error);
        }
    }
    
    showTransition('Menyelesaikan sesi...', () => {
        window.location.href = '/results';
    });
}

// Camera Control Functions
async function toggleCamera(isActive) {
    try {
        const response = await fetch('/api/camera/toggle', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                state: isActive
            })
        });

        const data = await response.json();

        if (data.success) {
            app.cameraActive = isActive;
            updateCameraUI(isActive);
            
            if (isActive) {
                showNotification('📷 Kamera aktif - Siap mengukur tinggi & rentang tangan');
            } else {
                showNotification('📷 Kamera dimatikan');
            }
        }
    } catch (error) {
        showNotification('Gagal mengubah status kamera', 'error');
    }
}

function updateCameraUI(isActive) {
    const statusText = document.getElementById('cameraStatusText');
    const cvSensors = document.querySelectorAll('.cv-sensor');
    const cameraControl = document.getElementById('cameraControl');
    
    if (statusText) {
        statusText.textContent = isActive ? 'Kamera: ON 🟢' : 'Kamera: OFF';
    }

    // Update camera control background
    if (cameraControl) {
        if (isActive) {
            cameraControl.className = 'bg-gradient-to-r from-green-500 to-emerald-500 rounded-2xl p-5 shadow-lg transition-all';
        } else {
            cameraControl.className = 'bg-gradient-to-r from-blue-500 to-cyan-500 rounded-2xl p-5 shadow-lg transition-all';
        }
    }

    // Enable/disable CV sensor buttons & cards
    cvSensors.forEach(card => {
        const button = card.querySelector('.measure-btn');
        
        if (isActive) {
            // Card aktif - background hijau
            card.className = 'sensor-card cv-sensor bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-300 rounded-2xl p-6 shadow-sm opacity-100 transition-all';
            
            // Button aktif - hijau
            button.disabled = false;
            button.className = 'measure-btn bg-gradient-to-r from-green-500 to-emerald-600 text-white px-6 py-3 rounded-xl font-semibold hover:from-green-600 hover:to-emerald-700 transition-all shadow-md flex items-center gap-2';
            button.innerHTML = `
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z"></path>
                </svg>
                Ukur
            `;
        } else {
            // Card disabled - background biru
            card.className = 'sensor-card cv-sensor bg-gradient-to-br from-blue-50 to-cyan-50 border-2 border-blue-200 rounded-2xl p-6 shadow-sm opacity-60 transition-all';
            
            // Button disabled - abu-abu
            button.disabled = true;
            button.className = 'measure-btn bg-gradient-to-r from-gray-400 to-gray-500 text-white px-6 py-3 rounded-xl font-semibold transition-all cursor-not-allowed shadow-sm flex items-center gap-2';
            button.innerHTML = `
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z"></path>
                </svg>
                Aktifkan CV
            `;
        }
    });
}

function initializeCameraToggle() {
    const toggle = document.getElementById('cameraToggle');
    
    if (toggle) {
        toggle.addEventListener('change', function() {
            toggleCamera(this.checked);
        });
    }

    // Check initial camera status
    fetch('/api/camera/status')
        .then(r => r.json())
        .then(data => {
            if (data.success) {
                const isActive = data.camera.isActive;
                const toggleEl = document.getElementById('cameraToggle');
                if (toggleEl) {
                    toggleEl.checked = isActive;
                }
                app.cameraActive = isActive;
                updateCameraUI(isActive);
            }
        })
        .catch(err => {
            console.error('Error checking camera status:', err);
        });
}

// Results Page Functions
function initializeResultsPage() {
    const userData = app.getUserData();
    const measurements = app.getMeasurements();
    
    if (!userData) {
        showNotification('Data tidak ditemukan', 'error');
        setTimeout(() => {
            window.location.href = '/';
        }, 2000);
        return;
    }

    // Display user info
    document.getElementById('userName').textContent = userData.name;
    document.getElementById('userAge').textContent = userData.age + ' tahun';
    document.getElementById('userGender').textContent = userData.gender;
    document.getElementById('userEmail').textContent = userData.email;
    
    // Display completion time
    const now = new Date();
    document.getElementById('completionTime').textContent = 
        'Diselesaikan pada: ' + now.toLocaleString('id-ID');
    
    // Display measurements
    const sensorTypes = ['spo2', 'temperature', 'height', 'weight', 'wingspan'];
    sensorTypes.forEach(sensorType => {
        const element = document.getElementById(`result${sensorType.charAt(0).toUpperCase() + sensorType.slice(1)}`);
        if (element) {
            element.textContent = measurements[sensorType] || 'Belum diukur';
        }
    });
}

// Loading Modal Functions
function showLoadingModal(title, text) {
    const modal = document.getElementById('loadingModal');
    const titleEl = document.getElementById('loadingTitle');
    const textEl = document.getElementById('loadingText');
    
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = text;
    
    modal.classList.remove('hidden');
}

function hideLoadingModal() {
    const modal = document.getElementById('loadingModal');
    modal.classList.add('hidden');
}

// Utility Functions
function getSensorDisplayName(sensorType) {
    const names = {
        'spo2': 'SpO2 & Heart Rate',
        'temperature': 'Body Temperature',
        'cv-measurement': 'Height & Wingspan (CV)',
        'weight': 'Weight'
    };
    return names[sensorType] || sensorType;
}

function startNewSession() {
    showTransition('Memulai sesi baru...', () => {
        app.clearSession();
        window.location.href = '/identity';
    });
}

function goHome() {
    showTransition('Kembali ke beranda...', () => {
        app.clearSession();
        window.location.href = '/';
    });
}

// Export for global use
window.SmartBodyMetricApp = SmartBodyMetricApp;
window.app = app;