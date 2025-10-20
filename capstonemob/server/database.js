const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Buat database di folder data
const dbPath = path.join(__dirname, '../data', 'smart_body_metric.db');
console.log('📂 Database path:', dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('❌ Error membuka database:', err);
    } else {
        console.log('✅ Database terhubung: smart_body_metric.db');
        initDatabase();
    }
});

// Inisialisasi tabel
function initDatabase() {
    // Tabel users untuk data identitas
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            age INTEGER NOT NULL,
            gender TEXT NOT NULL,
            email TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            completed_at DATETIME
        )
    `, (err) => {
        if (err) {
            console.error('❌ Error membuat tabel users:', err);
        } else {
            console.log('✅ Tabel users siap');
        }
    });

    // Tabel measurements untuk hasil pengukuran
    db.run(`
        CREATE TABLE IF NOT EXISTS measurements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            sensor_type TEXT NOT NULL,
            result TEXT NOT NULL,
            measured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (session_id) REFERENCES users(session_id)
        )
    `, (err) => {
        if (err) {
            console.error('❌ Error membuat tabel measurements:', err);
        } else {
            console.log('✅ Tabel measurements siap');
        }
    });

    // Tabel measurement_tasks untuk ESP32 polling
    db.run(`
        CREATE TABLE IF NOT EXISTS measurement_tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            sensor_type TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            started_at DATETIME,
            completed_at DATETIME,
            result TEXT,
            FOREIGN KEY (session_id) REFERENCES users(session_id)
        )
    `, (err) => {
        if (err) {
            console.error('❌ Error membuat tabel measurement_tasks:', err);
        } else {
            console.log('✅ Tabel measurement_tasks siap');
        }
    });
}

// === FUNGSI UNTUK USERS ===

function completeAllActiveSessions(callback) {
    const query = `
        UPDATE users 
        SET status = 'completed', completed_at = CURRENT_TIMESTAMP 
        WHERE status = 'active'
    `;
    
    db.run(query, [], function(err) {
        if (err) {
            callback(err, null);
        } else {
            const count = this.changes;
            if (count > 0) {
                console.log(`🔒 Auto-completed ${count} active session(s)`);
            }
            callback(null, { completedCount: count });
        }
    });
}

function insertUser(userData, callback) {
    const { sessionId, name, age, gender, email } = userData;
    
    console.log('💾 insertUser called with:', { sessionId, name, age, gender, email });
    
    completeAllActiveSessions((err) => {
        if (err) {
            console.error('❌ Error completing old sessions:', err);
            return callback(err, null);
        }
        
        const query = `
            INSERT INTO users (session_id, name, age, gender, email, status)
            VALUES (?, ?, ?, ?, ?, 'active')
        `;
        
        db.run(query, [sessionId, name, age, gender, email], function(err) {
            if (err) {
                console.error('❌ Database insert error:', err);
                callback(err, null);
            } else {
                console.log('✅ User inserted with ID:', this.lastID);
                console.log('🟢 New active session:', name);
                callback(null, { id: this.lastID, ...userData });
            }
        });
    });
}

function getUserBySessionId(sessionId, callback) {
    const query = 'SELECT * FROM users WHERE session_id = ?';
    
    db.get(query, [sessionId], (err, row) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, row);
        }
    });
}

function getActiveSession(callback) {
    const query = `
        SELECT * FROM users 
        WHERE status = 'active' 
        ORDER BY created_at DESC 
        LIMIT 1
    `;
    
    db.get(query, [], (err, row) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, row);
        }
    });
}

function completeSession(sessionId, callback) {
    const query = `
        UPDATE users 
        SET status = 'completed', completed_at = CURRENT_TIMESTAMP 
        WHERE session_id = ?
    `;
    
    db.run(query, [sessionId], function(err) {
        if (err) {
            callback(err, null);
        } else {
            callback(null, { sessionId, status: 'completed' });
        }
    });
}

function getAllUsers(callback) {
    const query = 'SELECT * FROM users ORDER BY created_at DESC';
    
    db.all(query, [], (err, rows) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, rows);
        }
    });
}

// === FUNGSI UNTUK MEASUREMENTS ===

function insertMeasurement(measurementData, callback) {
    const { sessionId, sensorType, result } = measurementData;
    
    const query = `
        INSERT INTO measurements (session_id, sensor_type, result)
        VALUES (?, ?, ?)
    `;
    
    db.run(query, [sessionId, sensorType, result], function(err) {
        if (err) {
            callback(err, null);
        } else {
            callback(null, { id: this.lastID, ...measurementData });
        }
    });
}

function getMeasurementsBySessionId(sessionId, callback) {
    const query = `
        SELECT * FROM measurements 
        WHERE session_id = ? 
        ORDER BY measured_at DESC
    `;
    
    db.all(query, [sessionId], (err, rows) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, rows);
        }
    });
}

function getCompleteSessionData(sessionId, callback) {
    getUserBySessionId(sessionId, (err, user) => {
        if (err || !user) {
            callback(err || new Error('User not found'), null);
            return;
        }
        
        getMeasurementsBySessionId(sessionId, (err, measurements) => {
            if (err) {
                callback(err, null);
            } else {
                callback(null, {
                    user,
                    measurements
                });
            }
        });
    });
}

// === FUNGSI UNTUK MEASUREMENT TASKS (ESP32) ===

function createMeasurementTask(taskData, callback) {
    const { sessionId, sensorType } = taskData;
    
    const query = `
        INSERT INTO measurement_tasks (session_id, sensor_type, status)
        VALUES (?, ?, 'pending')
    `;
    
    db.run(query, [sessionId, sensorType], function(err) {
        if (err) {
            callback(err, null);
        } else {
            console.log(`📋 Task created: ${sensorType} (ID: ${this.lastID})`);
            callback(null, { id: this.lastID, sessionId, sensorType, status: 'pending' });
        }
    });
}

function getPendingTask(callback) {
    const query = `
        SELECT t.*, u.name as user_name
        FROM measurement_tasks t
        JOIN users u ON t.session_id = u.session_id
        WHERE t.status = 'pending'
        ORDER BY t.created_at ASC
        LIMIT 1
    `;
    
    db.get(query, [], (err, row) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, row);
        }
    });
}

function startTask(taskId, callback) {
    const query = `
        UPDATE measurement_tasks
        SET status = 'measuring', started_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `;
    
    db.run(query, [taskId], function(err) {
        if (err) {
            callback(err, null);
        } else {
            console.log(`🔵 Task started: ID ${taskId}`);
            callback(null, { taskId, status: 'measuring' });
        }
    });
}

function completeTask(taskId, result, callback) {
    const query = `
        UPDATE measurement_tasks
        SET status = 'complete', result = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `;
    
    db.run(query, [result, taskId], function(err) {
        if (err) {
            callback(err, null);
        } else {
            console.log(`✅ Task completed: ID ${taskId}`);
            callback(null, { taskId, status: 'complete', result });
        }
    });
}

function getTaskById(taskId, callback) {
    const query = 'SELECT * FROM measurement_tasks WHERE id = ?';
    
    db.get(query, [taskId], (err, row) => {
        if (err) {
            callback(err, null);
        } else {
            callback(null, row);
        }
    });
}

module.exports = {
    db,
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
};