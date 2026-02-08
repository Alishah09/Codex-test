const express = require("express");
const session = require("express-session");
const path = require("path");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "gtit-session-secret",
    resave: false,
    saveUninitialized: false
  })
);

db.init();

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  return res.redirect("/admin/login");
}

function getRemainingSlots() {
  const settings = db.getSettings();
  const count = db.getSubmissionCount();
  return {
    settings,
    count,
    remaining: Math.max(settings.cap - count, 0)
  };
}

app.get("/", (req, res) => {
  const committees = db.getCommittees().map((item) => item.name);
  const stats = {
    students: 250,
    schools: 30,
    cities: 6,
    committees: committees.length,
    duration: "2-day event"
  };
  res.render("index", { committees, stats });
});

app.get("/apply", (req, res) => {
  const { settings, remaining } = getRemainingSlots();
  if (!settings.is_open || remaining === 0) {
    return res.redirect("/closed");
  }
  const committees = db.getCommittees().map((item) => item.name);
  res.render("apply", {
    committees,
    remaining,
    cap: settings.cap,
    errors: {},
    formData: {},
    query: req.query
  });
});

function validateSubmission(body, committees) {
  const errors = {};
  const requiredFields = ["firstName", "lastName", "email", "pref1", "pref2", "motivation"];
  requiredFields.forEach((field) => {
    if (!body[field] || !body[field].trim()) {
      errors[field] = "This field is required.";
    }
  });

  if (!body.confirmAccuracy) {
    errors.confirmAccuracy = "You must confirm accuracy.";
  }
  if (!body.agreeContact) {
    errors.agreeContact = "You must agree to be contacted.";
  }

  const grade = parseInt(body.grade, 10);
  if (body.grade && (Number.isNaN(grade) || grade < 7 || grade > 11)) {
    errors.grade = "Grade must be between 7 and 11.";
  }

  const allowedCities = ["Shamkir", "Qazax", "Tovuz", "Ganja", "Baku", "Other"];
  if (body.cityRegion && !allowedCities.includes(body.cityRegion)) {
    errors.cityRegion = "Please choose a valid city/region.";
  }

  ["pref1", "pref2", "pref3"].forEach((field) => {
    if (body[field] && !committees.includes(body[field])) {
      errors[field] = "Please select a valid committee.";
    }
  });

  return errors;
}

app.post("/apply", async (req, res) => {
  const { settings, remaining } = getRemainingSlots();
  if (!settings.is_open || remaining === 0) {
    return res.redirect("/closed");
  }

  const committees = db.getCommittees().map((item) => item.name);
  const errors = validateSubmission(req.body, committees);
  if (Object.keys(errors).length > 0) {
    return res.render("apply", {
      committees,
      remaining,
      cap: settings.cap,
      errors,
      formData: req.body,
      query: req.query
    });
  }

  const payload = {
    firstName: req.body.firstName.trim(),
    lastName: req.body.lastName.trim(),
    email: req.body.email.trim(),
    phone: req.body.phone || "",
    cityRegion: req.body.cityRegion || "",
    schoolName: req.body.schoolName || "",
    grade: req.body.grade ? parseInt(req.body.grade, 10) : null,
    pref1: req.body.pref1,
    pref2: req.body.pref2,
    pref3: req.body.pref3 || "",
    experienceLevel: req.body.experienceLevel || "",
    experienceDesc: req.body.experienceDesc || "",
    motivation: req.body.motivation.trim(),
    languagePref: req.body.languagePref || "",
    confirmAccuracy: req.body.confirmAccuracy ? 1 : 0,
    agreeContact: req.body.agreeContact ? 1 : 0,
    createdAt: new Date().toISOString()
  };

  db.insertSubmission(payload);

  if (settings.webhook_url) {
    try {
      await fetch(settings.webhook_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      console.error("Webhook sync failed", error);
    }
  }

  res.redirect("/apply?success=1");
});

app.get("/closed", (req, res) => {
  res.render("closed");
});

app.get("/admin/login", (req, res) => {
  res.render("admin-login", { error: null });
});

app.post("/admin/login", (req, res) => {
  const password = req.body.password || "";
  if (password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.redirect("/admin");
  }
  return res.render("admin-login", { error: "Invalid password." });
});

app.post("/admin/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/admin/login");
  });
});

app.get("/admin", requireAdmin, (req, res) => {
  const { settings, remaining, count } = getRemainingSlots();
  const committees = db.getCommittees().map((item) => item.name);
  res.render("admin", {
    settings,
    remaining,
    count,
    committees
  });
});

app.post("/admin/settings", requireAdmin, (req, res) => {
  const isOpen = req.body.isOpen === "on" ? 1 : 0;
  const cap = parseInt(req.body.cap, 10) || 250;
  const webhookUrl = req.body.webhookUrl || "";
  db.updateSettings({ isOpen, cap, webhookUrl });

  const committeeList = (req.body.committees || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (committeeList.length > 0) {
    db.replaceCommittees(committeeList);
  }

  res.redirect("/admin");
});

app.get("/admin/export", requireAdmin, (req, res) => {
  const submissions = db.getAllSubmissions();
  const header = [
    "First Name",
    "Last Name",
    "Email",
    "Phone",
    "City/Region",
    "School Name",
    "Grade",
    "Preference 1",
    "Preference 2",
    "Preference 3",
    "Experience Level",
    "Experience Description",
    "Motivation",
    "Language Preference",
    "Confirmed Accuracy",
    "Agreed to Contact",
    "Submitted At"
  ];

  const rows = submissions.map((row) => [
    row.first_name,
    row.last_name,
    row.email,
    row.phone,
    row.city_region,
    row.school_name,
    row.grade,
    row.pref1,
    row.pref2,
    row.pref3,
    row.experience_level,
    row.experience_desc,
    row.motivation,
    row.language_pref,
    row.confirm_accuracy ? "Yes" : "No",
    row.agree_contact ? "Yes" : "No",
    row.created_at
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map((field) => `"${String(field || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=applications.csv");
  res.send(csv);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
