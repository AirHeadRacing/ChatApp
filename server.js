const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3000;

// Middleware
app.use(bodyParser.json());
app.use(express.static('public'));

// Initialize SQLite Database
const db = new sqlite3.Database('./chatapp.db', (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('✅ Connected to SQLite database');
    initializeDatabase();
  }
});

// Create tables
function initializeDatabase() {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    background TEXT DEFAULT 'default-bg.png',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) console.error('Error creating users table:', err);
    else console.log('✅ Users table ready');
  });

  db.run(`CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code TEXT UNIQUE NOT NULL,
    creator TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) console.error('Error creating rooms table:', err);
    else console.log('✅ Rooms table ready');
  });

  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code TEXT NOT NULL,
    username TEXT NOT NULL,
    message TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_code) REFERENCES rooms(room_code)
  )`, (err) => {
    if (err) console.error('Error creating messages table:', err);
    else console.log('✅ Messages table ready');
  });
}

// Register new user
app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  
  db.run('INSERT INTO users (username, password) VALUES (?, ?)', 
    [username, password], 
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          res.json({ success: false, message: 'Username already exists!' });
        } else {
          res.json({ success: false, message: 'Registration failed' });
        }
      } else {
        res.json({ success: true, message: 'Account created successfully!' });
      }
    }
  );
});

// Login user
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  db.get('SELECT * FROM users WHERE username = ? AND password = ?', 
    [username, password], 
    (err, row) => {
      if (err) {
        res.json({ success: false, message: 'Login failed' });
      } else if (row) {
        res.json({ success: true, message: 'Login successful!', background: row.background || 'default-bg.png' });
      } else {
        res.json({ success: false, message: 'Invalid username or password!' });
      }
    }
  );
});

// Change password
app.post('/api/change-password', (req, res) => {
  const { username, oldPassword, newPassword } = req.body;
  
  db.get('SELECT * FROM users WHERE username = ? AND password = ?', 
    [username, oldPassword], 
    (err, row) => {
      if (err || !row) {
        res.json({ success: false, message: 'Current password is incorrect!' });
      } else {
        db.run('UPDATE users SET password = ? WHERE username = ?', 
          [newPassword, username], 
          (err) => {
            if (err) {
              res.json({ success: false, message: 'Failed to change password' });
            } else {
              res.json({ success: true, message: 'Password changed successfully!' });
            }
          }
        );
      }
    }
  );
});

// Change background
app.post('/api/change-background', (req, res) => {
  const { username, background } = req.body;
  
  console.log('Change background request:', username, background);
  
  db.run('UPDATE users SET background = ? WHERE username = ?', 
    [background, username], 
    (err) => {
      if (err) {
        console.error('Failed to update background:', err);
        res.json({ success: false, message: 'Failed to change background' });
      } else {
        console.log('Background updated successfully');
        res.json({ success: true, message: 'Background changed successfully!' });
      }
    }
  );
});

// Delete account
app.delete('/api/account/:username', (req, res) => {
  const username = decodeURIComponent(req.params.username);
  const { password } = req.body;
  
  console.log('Delete account request for:', username);
  
  db.get('SELECT * FROM users WHERE username = ? AND password = ?', 
    [username, password], 
    (err, row) => {
      if (err) {
        console.error('Database error:', err);
        res.json({ success: false, message: 'Database error occurred!' });
      } else if (!row) {
        console.log('Invalid password for user:', username);
        res.json({ success: false, message: 'Incorrect password!' });
      } else {
        console.log('Password verified, deleting account:', username);
        db.all('SELECT room_code FROM rooms WHERE creator = ?', [username], (err, rooms) => {
          if (rooms && rooms.length > 0) {
            rooms.forEach(room => {
              db.run('DELETE FROM messages WHERE room_code = ?', [room.room_code]);
            });
          }
          
          db.run('DELETE FROM rooms WHERE creator = ?', [username], (err) => {
            db.run('DELETE FROM messages WHERE username = ?', [username], (err) => {
              db.run('DELETE FROM users WHERE username = ?', [username], (err) => {
                if (err) {
                  console.error('Failed to delete user:', err);
                  res.json({ success: false, message: 'Failed to delete account' });
                } else {
                  console.log('Account deleted successfully:', username);
                  res.json({ success: true, message: 'Account deleted successfully!' });
                }
              });
            });
          });
        });
      }
    }
  );
});

// Get all chat rooms
app.get('/api/rooms', (req, res) => {
  db.all('SELECT * FROM rooms ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      res.json({ success: false, message: 'Failed to fetch rooms' });
    } else {
      res.json({ success: true, rooms: rows });
    }
  });
});

// Create new room
app.post('/api/rooms', (req, res) => {
  const { room_code, creator } = req.body;
  
  db.run('INSERT INTO rooms (room_code, creator) VALUES (?, ?)', 
    [room_code, creator], 
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          res.json({ success: false, message: 'Room code already exists!' });
        } else {
          res.json({ success: false, message: 'Failed to create room' });
        }
      } else {
        res.json({ success: true, message: 'Room created successfully!' });
      }
    }
  );
});

// Delete room
app.delete('/api/rooms/:roomCode', (req, res) => {
  const { roomCode } = req.params;
  const { username } = req.body;
  
  db.get('SELECT * FROM rooms WHERE room_code = ? AND creator = ?', 
    [roomCode, username], 
    (err, row) => {
      if (err || !row) {
        res.json({ success: false, message: 'Only the creator can delete this room!' });
      } else {
        db.run('DELETE FROM messages WHERE room_code = ?', [roomCode], (err) => {
          if (err) {
            res.json({ success: false, message: 'Failed to delete room' });
          } else {
            db.run('DELETE FROM rooms WHERE room_code = ?', [roomCode], (err) => {
              if (err) {
                res.json({ success: false, message: 'Failed to delete room' });
              } else {
                res.json({ success: true, message: 'Room deleted successfully!' });
              }
            });
          }
        });
      }
    }
  );
});

// Get messages for a room
app.get('/api/messages/:roomCode', (req, res) => {
  const { roomCode } = req.params;
  
  db.all('SELECT * FROM messages WHERE room_code = ? ORDER BY created_at ASC', 
    [roomCode], 
    (err, rows) => {
      if (err) {
        res.json({ success: false, message: 'Failed to fetch messages' });
      } else {
        res.json({ success: true, messages: rows });
      }
    }
  );
});

// Send message
app.post('/api/messages', (req, res) => {
  const { room_code, username, message, timestamp } = req.body;
  
  db.run('INSERT INTO messages (room_code, username, message, timestamp) VALUES (?, ?, ?, ?)', 
    [room_code, username, message, timestamp], 
    function(err) {
      if (err) {
        res.json({ success: false, message: 'Failed to send message' });
      } else {
        res.json({ success: true, message: 'Message sent!' });
      }
    }
  );
});

// Clear messages in a room
app.delete('/api/messages/:roomCode', (req, res) => {
  const { roomCode } = req.params;
  
  db.run('DELETE FROM messages WHERE room_code = ?', [roomCode], (err) => {
    if (err) {
      res.json({ success: false, message: 'Failed to clear messages' });
    } else {
      res.json({ success: true, message: 'Messages cleared!' });
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📁 Database file: chatapp.db`);
  console.log(`\n✨ Your chat app is ready! Open http://localhost:${PORT} in your browser\n`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  db.close((err) => {
    if (err) {
      console.error('Error closing database:', err);
    } else {
      console.log('\n✅ Database connection closed');
    }
    process.exit(0);
  });
});