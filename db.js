const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "data", "app.db");
const db = new Database(dbPath);

const defaultCommittees = [
  "Milli Məclis – Təhsil və Gənclər Komitəsi",
  "Milli Məclis – Sosial Siyasət Komitəsi",
  "Milli Məclis – Hüquq və İnsan Hüquqları",
  "EU Parliament (EN)",
  "Environment & Sustainability Committee",
  "Digital Transformation Committee"
];

function init() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      city_region TEXT,
      school_name TEXT,
      grade INTEGER,
      pref1 TEXT NOT NULL,
      pref2 TEXT NOT NULL,
      pref3 TEXT,
      experience_level TEXT,
      experience_desc TEXT,
      motivation TEXT NOT NULL,
      language_pref TEXT,
      confirm_accuracy INTEGER NOT NULL,
      agree_contact INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      is_open INTEGER NOT NULL DEFAULT 1,
      cap INTEGER NOT NULL DEFAULT 250,
      webhook_url TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS committees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    );
  `);

  const settings = db.prepare("SELECT id FROM settings WHERE id = 1").get();
  if (!settings) {
    db.prepare("INSERT INTO settings (id, is_open, cap, webhook_url) VALUES (1, 1, 250, '')").run();
  }

  const committeeCount = db.prepare("SELECT COUNT(*) as count FROM committees").get().count;
  if (committeeCount === 0) {
    const insert = db.prepare("INSERT INTO committees (name) VALUES (?)");
    db.transaction(() => {
      defaultCommittees.forEach((name) => insert.run(name));
    })();
  }
}

function getSettings() {
  return db.prepare("SELECT is_open, cap, webhook_url FROM settings WHERE id = 1").get();
}

function updateSettings({ isOpen, cap, webhookUrl }) {
  db.prepare(
    "UPDATE settings SET is_open = ?, cap = ?, webhook_url = ? WHERE id = 1"
  ).run(isOpen, cap, webhookUrl || "");
}

function getCommittees() {
  return db.prepare("SELECT name FROM committees ORDER BY id ASC").all();
}

function replaceCommittees(names) {
  const remove = db.prepare("DELETE FROM committees");
  const insert = db.prepare("INSERT INTO committees (name) VALUES (?)");
  db.transaction(() => {
    remove.run();
    names.forEach((name) => {
      if (name.trim()) {
        insert.run(name.trim());
      }
    });
  })();
}

function getSubmissionCount() {
  return db.prepare("SELECT COUNT(*) as count FROM submissions").get().count;
}

function insertSubmission(data) {
  const stmt = db.prepare(`
    INSERT INTO submissions (
      first_name, last_name, email, phone, city_region, school_name, grade,
      pref1, pref2, pref3, experience_level, experience_desc, motivation,
      language_pref, confirm_accuracy, agree_contact, created_at
    ) VALUES (
      @firstName, @lastName, @email, @phone, @cityRegion, @schoolName, @grade,
      @pref1, @pref2, @pref3, @experienceLevel, @experienceDesc, @motivation,
      @languagePref, @confirmAccuracy, @agreeContact, @createdAt
    )
  `);
  stmt.run(data);
}

function getAllSubmissions() {
  return db.prepare("SELECT * FROM submissions ORDER BY created_at DESC").all();
}

module.exports = {
  init,
  getSettings,
  updateSettings,
  getCommittees,
  replaceCommittees,
  getSubmissionCount,
  insertSubmission,
  getAllSubmissions
};
