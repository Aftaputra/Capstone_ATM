// Smart Body Metric - Device UI (NeutralinoJS)
// Main Application Logic

class SmartBodyMetricDevice {
    constructor() {
        // ⚠️ GANTI dengan IP server Anda!
        // Kalau server di PC yang sama: 'http://localhost:3000'
        // Kalau beda device: 'http://192.168.4.1:3000'
        this.serverUrl = 'http://127.0.0.1:3000';
        
        this.activeSession = null;
        this.isPolling = false;
        this.pollInterval = null;
        this.stats = {
            total: 0,
            today: 0
        };
        this.activeSensor = null;
        this.currentView = 'idle'; // idle or session
    }

    async init() {
        this.log('🚀 Initializing Smart Body Metric Device...');
        
        // Initialize NeutralinoJS
        try {
            await Neutralino.init();
            this.log('✅ NeutralinoJS initialized');
            
            // Set window to fullscreen
            try {
                await Neutralino.window.setFullScreen();
            } catch (e) {
                this.log('⚠️ Cannot set fullscreen: ' + e.message);
            }
            
            // Handle window close
            Neutralino.events.on("windowClose", () => {
                Neutralino.app.exit();
            });
            
        } catch (err) {
            this.log('⚠️ NeutralinoJS not available, running in browser mode');
        }

        // Test server connection
        const connected = await this.testServerConnection();
        
        if (connected) {
            // Load initial stats
            await this.loadStats();
            
            // Start polling
            this.startPolling();
            
            // Update QR codes
            this.updateQRCodes();
            
            this.log('✅ App ready!');
        } else {
            this.log('❌ Cannot connect to server!');
            this.showConnectionError();
        }
    }

    // ============================================
    // SERVER CONNECTION
    // ============================================
    async testServerConnection() {
        try {
            this.log('🔌 Testing connection to: ' + this.serverUrl);
            
            const response = await fetch(`${this.serverUrl}/api/stats`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' }
            });
            
            if (response.ok) {
                this.log('✅ Server connected!');
                return true;
            } else {
                this.log('❌ Server error: ' + response.status);
                return false;
            }
        } catch (error) {
            this.log('❌ Connection failed: ' + error.message);
            return false;
        }
    }

    showConnectionError() {
        const main = document.querySelector('main');
        if (main) {
            const errorDiv = document.createElement('div');
            errorDiv.className = 'fixed top-20 left-1/2 transform -translate-x-1/2 bg-red-500 text-white px-8 py-4 rounded-2xl shadow-xl z-50';
            errorDiv.innerHTML = `
                <div class="text-center">
                    <p class="text-xl font-bold mb-2">⚠️ Tidak dapat terhubung ke server</p>
                    <p class="text-sm">Server URL: ${this.serverUrl}</p>
                    <button onclick="location.reload()" class="mt-3 bg-white text-red-500 px-4 py-2 rounded-lg font-semibold">
                        Coba Lagi
                    </button>
                </div>
            `;
            document.body.appendChild(errorDiv);
        }
    }

    // ============================================
    // POLLING - Real-time updates
    // ============================================
    startPolling() {
        if (this.isPolling) return;
        
        this.isPolling = true;
        this.log('🔄 Started polling (every 2 seconds)');
        
        // Initial check
        this.checkActiveSession();
        this.checkCurrentMeasurement();
        
        // Poll every 2 seconds
        this.pollInterval = setInterval(() => {
            this.checkActiveSession();
            this.checkCurrentMeasurement();
        }, 2000);
    }

    stopPolling() {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        this.isPolling = false;
        this.log('⏸️ Polling stopped');
    }

    async checkActiveSession() {
        try {
            const response = await fetch(`${this.serverUrl}/api/session/active`);
            const data = await response.json();

            if (data.success) {
                const session = data.session;
                
                // New or changed session
                if (!this.activeSession || this.activeSession.id !== session.id) {
                    this.log(`🟢 Active session: ${session.name}`);
                    this.activeSession = session;
                    this.showActiveSession(session);
                    await this.loadStats(); // Refresh stats
                }
                
                // Update measurements if changed
                if (this.activeSession && this.currentView === 'session') {
                    this.updateSessionResults(session);
                }
            } else {
                // No active session
                if (this.activeSession) {
                    this.log('🔴 No active session');
                    this.activeSession = null;
                    this.hideActiveSession();
                }
            }
        } catch (error) {
            // Silent fail - might be temporary network issue
        }
    }

    async checkCurrentMeasurement() {
        try {
            const response = await fetch(`${this.serverUrl}/api/device/current-measurement`);
            const data = await response.json();

            if (data.success && data.measurement) {
                const { sensorType, status, timestamp } = data.measurement;
                
                // Check if measurement is recent (within 10 seconds)
                const age = Date.now() - timestamp;
                
                if (age < 10000) {
                    if (status === 'start' && this.activeSensor !== sensorType) {
                        this.showMeasuringOverlay(sensorType);
                    } else if (status === 'complete' && this.activeSensor === sensorType) {
                        this.hideMeasuringOverlay();
                        await this.loadStats(); // Refresh stats after measurement
                    }
                }
            }
        } catch (error) {
            // Silent fail
        }
    }

    // ============================================
    // UI UPDATES - Active Session
    // ============================================
    showActiveSession(session) {
        const header = document.querySelector('header .text-center');
        if (!header) return;
        
        let sessionInfoDiv = document.getElementById('active-session-info');
        
        if (!sessionInfoDiv) {
            sessionInfoDiv = document.createElement('div');
            sessionInfoDiv.id = 'active-session-info';
            sessionInfoDiv.className = 'mt-6 bg-white/20 backdrop-blur-sm rounded-2xl p-4 max-w-2xl mx-auto';
            sessionInfoDiv.style.animation = 'fadeIn 0.5s ease-in';
            header.appendChild(sessionInfoDiv);
        }

        sessionInfoDiv.innerHTML = `
            <div class="flex items-center justify-center gap-4">
                <div class="w-3 h-3 bg-green-400 rounded-full animate-pulse shadow-lg shadow-green-400/50"></div>
                <div class="text-white">
                    <p class="text-xl font-bold">Sesi Aktif: ${session.name}</p>
                    <p class="text-sm opacity-90">${session.age} tahun • ${session.gender} • ${session.email}</p>
                </div>
            </div>
        `;
        
        // Show results
        this.showSessionResults(session);
    }

    hideActiveSession() {
        const sessionInfoDiv = document.getElementById('active-session-info');
        if (sessionInfoDiv) {
            sessionInfoDiv.style.transition = 'opacity 0.3s';
            sessionInfoDiv.style.opacity = '0';
            setTimeout(() => sessionInfoDiv.remove(), 300);
        }
        this.hideMeasuringOverlay();
        this.hideSessionResults();
    }

    // ============================================
    // UI UPDATES - Show Measurement Results
    // ============================================
    showSessionResults(session) {
        this.currentView = 'session';
        
        const main = document.querySelector('main');
        if (!main) return;
        
        // Hide QR codes section
        const qrSection = main.querySelector('.grid.grid-cols-2');
        if (qrSection) {
            qrSection.style.display = 'none';
        }
        
        // Hide title
        const title = main.querySelector('h2');
        if (title) {
            title.style.display = 'none';
        }
        
        // Create or update results display
        let resultsDiv = document.getElementById('session-results');
        
        if (!resultsDiv) {
            resultsDiv = document.createElement('div');
            resultsDiv.id = 'session-results';
            resultsDiv.className = 'flex-1 px-12 py-8';
            const container = main.querySelector('.h-full.flex.flex-col');
            if (container) {
                container.insertBefore(resultsDiv, container.querySelector('footer'));
            }
        }
        
        // Render results
        this.renderSessionResults(resultsDiv, session);
    }

    renderSessionResults(container, session) {
        // Get measurements
        const measurements = session.measurements || [];
        const measurementMap = {};
        measurements.forEach(m => {
            measurementMap[m.sensor_type] = m.result;
        });
        
        const completedCount = measurements.length;
        const totalCount = 5;
        const progressPercent = (completedCount / totalCount) * 100;
        
        // Render results
        container.innerHTML = `
            <div class="max-w-6xl mx-auto">
                <h2 class="text-4xl font-bold text-gray-800 text-center mb-8">
                    Hasil Pengukuran - ${session.name}
                </h2>
                
                <div class="grid grid-cols-2 gap-6">
                    <!-- SpO2 -->
                    <div class="bg-gradient-to-br from-red-50 to-pink-50 border-2 ${measurementMap.spo2 ? 'border-red-400' : 'border-red-200'} rounded-3xl p-6 transition-all">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="w-16 h-16 ${measurementMap.spo2 ? 'bg-red-500' : 'bg-red-300'} rounded-full flex items-center justify-center text-3xl">
                                💓
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800">SpO2 & Heart Rate</h3>
                                <p class="text-sm text-gray-600">Saturasi Oksigen & Detak Jantung</p>
                            </div>
                        </div>
                        <div class="bg-white rounded-xl p-4 text-center">
                            <p class="text-3xl font-bold ${measurementMap.spo2 ? 'text-red-600' : 'text-gray-400'}">${measurementMap.spo2 || 'Belum diukur'}</p>
                        </div>
                    </div>
                    
                    <!-- Temperature -->
                    <div class="bg-gradient-to-br from-orange-50 to-yellow-50 border-2 ${measurementMap.temperature ? 'border-orange-400' : 'border-orange-200'} rounded-3xl p-6 transition-all">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="w-16 h-16 ${measurementMap.temperature ? 'bg-orange-500' : 'bg-orange-300'} rounded-full flex items-center justify-center text-3xl">
                                🌡️
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800">Body Temperature</h3>
                                <p class="text-sm text-gray-600">Suhu Tubuh</p>
                            </div>
                        </div>
                        <div class="bg-white rounded-xl p-4 text-center">
                            <p class="text-3xl font-bold ${measurementMap.temperature ? 'text-orange-600' : 'text-gray-400'}">${measurementMap.temperature || 'Belum diukur'}</p>
                        </div>
                    </div>
                    
                    <!-- Height -->
                    <div class="bg-gradient-to-br from-blue-50 to-cyan-50 border-2 ${measurementMap.height ? 'border-blue-400' : 'border-blue-200'} rounded-3xl p-6 transition-all">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="w-16 h-16 ${measurementMap.height ? 'bg-blue-500' : 'bg-blue-300'} rounded-full flex items-center justify-center text-3xl">
                                📏
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800">Height</h3>
                                <p class="text-sm text-gray-600">Tinggi Badan</p>
                            </div>
                        </div>
                        <div class="bg-white rounded-xl p-4 text-center">
                            <p class="text-3xl font-bold ${measurementMap.height ? 'text-blue-600' : 'text-gray-400'}">${measurementMap.height || 'Belum diukur'}</p>
                        </div>
                    </div>
                    
                    <!-- Weight -->
                    <div class="bg-gradient-to-br from-purple-50 to-pink-50 border-2 ${measurementMap.weight ? 'border-purple-400' : 'border-purple-200'} rounded-3xl p-6 transition-all">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="w-16 h-16 ${measurementMap.weight ? 'bg-purple-500' : 'bg-purple-300'} rounded-full flex items-center justify-center text-3xl">
                                ⚖️
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800">Weight</h3>
                                <p class="text-sm text-gray-600">Berat Badan</p>
                            </div>
                        </div>
                        <div class="bg-white rounded-xl p-4 text-center">
                            <p class="text-3xl font-bold ${measurementMap.weight ? 'text-purple-600' : 'text-gray-400'}">${measurementMap.weight || 'Belum diukur'}</p>
                        </div>
                    </div>
                    
                    <!-- Wingspan -->
                    <div class="bg-gradient-to-br from-green-50 to-emerald-50 border-2 ${measurementMap.wingspan ? 'border-green-400' : 'border-green-200'} rounded-3xl p-6 col-span-2 transition-all">
                        <div class="flex items-center gap-4 mb-4">
                            <div class="w-16 h-16 ${measurementMap.wingspan ? 'bg-green-500' : 'bg-green-300'} rounded-full flex items-center justify-center text-3xl">
                                🤸
                            </div>
                            <div>
                                <h3 class="text-xl font-bold text-gray-800">Wingspan</h3>
                                <p class="text-sm text-gray-600">Rentang Tangan</p>
                            </div>
                        </div>
                        <div class="bg-white rounded-xl p-4 text-center">
                            <p class="text-3xl font-bold ${measurementMap.wingspan ? 'text-green-600' : 'text-gray-400'}">${measurementMap.wingspan || 'Belum diukur'}</p>
                        </div>
                    </div>
                </div>
                
                <!-- Progress Info -->
                <div class="mt-8 ${completedCount === totalCount ? 'bg-green-50 border-green-400' : 'bg-blue-50 border-blue-200'} border-2 rounded-2xl p-6 text-center transition-all">
                    <p class="text-lg text-gray-700 mb-3">
                        <strong>${completedCount}/${totalCount}</strong> pengukuran telah selesai
                    </p>
                    <div class="w-full bg-gray-200 rounded-full h-4">
                        <div class="${completedCount === totalCount ? 'bg-green-500' : 'bg-blue-500'} h-4 rounded-full transition-all duration-500" 
                             style="width: ${progressPercent}%"></div>
                    </div>
                    ${completedCount === totalCount ? '<p class="mt-4 text-green-600 font-bold text-xl">✅ Semua pengukuran selesai!</p>' : ''}
                </div>
            </div>
        `;
    }

    updateSessionResults(session) {
        const resultsDiv = document.getElementById('session-results');
        if (resultsDiv && this.currentView === 'session') {
            this.renderSessionResults(resultsDiv, session);
        }
    }

    hideSessionResults() {
        this.currentView = 'idle';
        
        const resultsDiv = document.getElementById('session-results');
        if (resultsDiv) {
            resultsDiv.remove();
        }
        
        // Show QR codes section again
        const qrSection = document.querySelector('main .grid.grid-cols-2');
        if (qrSection) {
            qrSection.style.display = 'grid';
        }
        
        const title = document.querySelector('main h2');
        if (title) {
            title.style.display = 'block';
        }
    }

    // ============================================
    // MEASURING OVERLAY - Animation
    // ============================================
    showMeasuringOverlay(sensorType) {
        this.activeSensor = sensorType;
        
        const sensorConfig = {
            'spo2': { 
                name: 'SpO2 & Heart Rate', 
                icon: '💓', 
                color: 'from-red-500 via-pink-500 to-rose-500',
                instruction: 'Pasang sensor pada jari telunjuk'
            },
            'temperature': { 
                name: 'Suhu Tubuh', 
                icon: '🌡️', 
                color: 'from-orange-500 via-amber-500 to-yellow-500',
                instruction: 'Tempelkan termometer pada dahi'
            },
            'height': { 
                name: 'Tinggi Badan', 
                icon: '📏', 
                color: 'from-blue-500 via-cyan-500 to-teal-500',
                instruction: 'Berdiri tegak menghadap sensor'
            },
            'weight': { 
                name: 'Berat Badan', 
                icon: '⚖️', 
                color: 'from-purple-500 via-violet-500 to-indigo-500',
                instruction: 'Naik ke timbangan dengan tenang'
            },
            'wingspan': { 
                name: 'Rentang Tangan', 
                icon: '🤸', 
                color: 'from-green-500 via-emerald-500 to-teal-500',
                instruction: 'Rentangkan kedua tangan lurus'
            }
        };
        
        const config = sensorConfig[sensorType] || { 
            name: sensorType, 
            icon: '📊', 
            color: 'from-gray-500 to-gray-700',
            instruction: 'Mohon tunggu...'
        };

        let overlay = document.getElementById('measuring-overlay');
        
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'measuring-overlay';
            overlay.className = 'fixed inset-0 z-50';
            overlay.style.animation = 'fadeIn 0.3s ease-in';
            document.body.appendChild(overlay);
        }

        overlay.innerHTML = `
            <div class="absolute inset-0 bg-gradient-to-br ${config.color} opacity-95"></div>
            <div class="absolute inset-0 flex items-center justify-center">
                <div class="text-center text-white px-8">
                    <div class="text-9xl mb-8 animate-bounce filter drop-shadow-2xl">${config.icon}</div>
                    <h2 class="text-6xl font-bold mb-6 drop-shadow-lg">Sedang Mengukur...</h2>
                    <p class="text-4xl mb-8 font-semibold">${config.name}</p>
                    
                    <!-- Instruction -->
                    <div class="bg-white/20 backdrop-blur-md rounded-2xl p-6 mb-8 max-w-2xl mx-auto">
                        <p class="text-2xl font-medium">${config.instruction}</p>
                    </div>
                    
                    <!-- Loading dots -->
                    <div class="flex justify-center gap-4 mb-10">
                        <div class="w-5 h-5 bg-white rounded-full animate-pulse shadow-lg" style="animation-delay: 0s"></div>
                        <div class="w-5 h-5 bg-white rounded-full animate-pulse shadow-lg" style="animation-delay: 0.2s"></div>
                        <div class="w-5 h-5 bg-white rounded-full animate-pulse shadow-lg" style="animation-delay: 0.4s"></div>
                    </div>
                    
                    <p class="text-2xl opacity-90">Mohon tunggu sebentar...</p>
                    
                    ${this.activeSession ? `
                        <div class="mt-10 bg-white/25 backdrop-blur-sm rounded-2xl p-6 inline-block">
                            <p class="text-2xl">Pasien: <strong class="text-3xl">${this.activeSession.name}</strong></p>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;

        this.log(`📊 Measuring: ${config.name}`);
    }

    hideMeasuringOverlay() {
        const overlay = document.getElementById('measuring-overlay');
        if (overlay) {
            overlay.style.transition = 'opacity 0.5s';
            overlay.style.opacity = '0';
            setTimeout(() => overlay.remove(), 500);
        }
        this.activeSensor = null;
        this.log('✅ Measurement completed');
    }

    // ============================================
    // STATS - Load from server
    // ============================================
    async loadStats() {
        try {
            const response = await fetch(`${this.serverUrl}/api/stats`);
            const data = await response.json();

            if (data.success) {
                const oldTotal = this.stats.total;
                const oldToday = this.stats.today;
                
                this.stats.total = data.stats.total;
                this.stats.today = data.stats.today;
                
                this.updateStatsUI();
                
                if (oldTotal !== this.stats.total || oldToday !== this.stats.today) {
                    this.log(`📊 Stats updated: Total=${this.stats.total}, Today=${this.stats.today}`);
                }
            }
        } catch (error) {
            this.log('❌ Stats error: ' + error.message);
        }
    }

    updateStatsUI() {
        const totalEl = document.getElementById('total-scan');
        const todayEl = document.getElementById('today-scan');
        
        if (totalEl) {
            this.animateNumber(totalEl, parseInt(totalEl.textContent) || 0, this.stats.total);
        }
        
        if (todayEl) {
            this.animateNumber(todayEl, parseInt(todayEl.textContent) || 0, this.stats.today);
        }
    }

    animateNumber(element, from, to) {
        if (from === to) {
            element.textContent = to;
            return;
        }
        
        const duration = 800;
        const steps = 30;
        const increment = (to - from) / steps;
        let current = from;
        let step = 0;

        const timer = setInterval(() => {
            step++;
            current += increment;
            element.textContent = Math.round(current);

            if (step >= steps) {
                element.textContent = to;
                clearInterval(timer);
            }
        }, duration / steps);
    }

    // ============================================
    // QR CODES
    // ============================================
    updateQRCodes() {
        const dashboardInfo = document.querySelector('#dashboard-qr + div p');
        if (dashboardInfo) {
            const url = this.serverUrl.replace('http://', '').replace('https://', '');
            dashboardInfo.innerHTML = `<span class="font-bold text-gray-800 text-base">${url}/kendali</span>`;
        }
        this.log(`🔗 QR URL: ${this.serverUrl}/kendali`);
    }

    // ============================================
    // DEBUG
    // ============================================
    log(message) {
        const timestamp = new Date().toLocaleTimeString('id-ID');
        const logMessage = `[${timestamp}] ${message}`;
        console.log(logMessage);
        
        const debugInfo = document.getElementById('debug-info');
        if (debugInfo) {
            const lines = debugInfo.innerHTML.split('<br>').filter(l => l);
            lines.unshift(logMessage);
            debugInfo.innerHTML = lines.slice(0, 20).join('<br>');
        }
    }

    toggleDebug() {
        const panel = document.getElementById('debug-panel');
        if (panel) {
            panel.classList.toggle('hidden');
        }
    }

    testFunction() {
        this.log('🧪 Test: Simulating SpO2 measurement...');
        this.showMeasuringOverlay('spo2');
        
        setTimeout(() => {
            this.hideMeasuringOverlay();
            this.log('✅ Test completed');
        }, 4000);
    }
}

// ============================================
// CSS Animations
// ============================================
const style = document.createElement('style');
style.textContent = `
    @keyframes fadeIn {
        from { opacity: 0; transform: scale(0.95); }
        to { opacity: 1; transform: scale(1); }
    }
`;
document.head.appendChild(style);

// ============================================
// INITIALIZE APP
// ============================================
const app = new SmartBodyMetricDevice();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
} else {
    app.init();
}

window.app = app;