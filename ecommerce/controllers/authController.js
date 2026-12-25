const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const authModel = require("../models/authModel");

const login = async (req, res) => {
  const { username, password } = req.body || {};
  try {
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Username and password are required.",
      });
    }
    const member = await authModel.findByUsername(username.trim());
    if (!member) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid username or password." });
    }
    const isMatch = await bcrypt.compare(password, member.password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid username or password." });
    }
    const token = jwt.sign(
      { id: member.id, username: member.username, role: member.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN },
    );
    res.json({
      success: true,
      token,
      member: { id: member.id, username: member.username, role: member.role },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

const register = async (req, res) => {
  const input = req.body || {};
  const fields = ["username", "email", "dob", "password", "gender"];
  if (
    fields.some(
      (field) => typeof input[field] !== "string" || !input[field].trim(),
    )
  ) {
    return res
      .status(400)
      .json({ success: false, message: "All fields are required." });
  }
  const username = input.username.trim();
  const email = input.email.trim();
  const dob = input.dob.trim();
  const password = input.password;
  const gender = input.gender.trim().toUpperCase();
  if (username.length > 50) {
    return res.status(400).json({
      success: false,
      message: "Username must contain at most 50 characters.",
    });
  }
  if (email.length > 50 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address with at most 50 characters.",
    });
  }
  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 8 characters.",
    });
  }
  const birthDate = new Date(dob + "T00:00:00Z");
  const today = new Date();
  const todayText = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    Number.isNaN(birthDate.getTime()) ||
    birthDate.toISOString().slice(0, 10) !== dob ||
    dob > todayText
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid date of birth that is not in the future.",
    });
  }
  if (!["M", "F"].includes(gender)) {
    return res
      .status(400)
      .json({ success: false, message: "Choose Male or Female." });
  }
  try {
    const existing = await authModel.findByUsername(username);
    if (existing) {
      return res
        .status(409)
        .json({ success: false, message: "Username already exists." });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const member = await authModel.createMember(
      username,
      email,
      dob,
      hashedPassword,
      gender,
    );
    res
      .status(201)
      .json({ success: true, message: "Registration successful.", member });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({
        success: false,
        message: err.constraint?.includes("email")
          ? "Email already exists. Use another email address."
          : "Username already exists.",
      });
    }
    console.error(err);
    res.status(500).json({ success: false, message: "Server error." });
  }
};

module.exports = { login, register };
