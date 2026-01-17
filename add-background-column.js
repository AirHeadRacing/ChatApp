const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./chatapp.db');

db.run("ALTER TABLE users ADD COLUMN background TEXT DEFAULT 'default-bg.png'", (err) => {
  if (err) {
    if (err.message.includes('duplicate column')) {
      console.log('✅ Column already exists!');
    } else {
      console.error('❌ Error:', err.message);
    }
  } else {
    console.log('✅ Background column added successfully!');
  }
  db.close();
});