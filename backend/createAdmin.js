
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const readline = require("readline/promises");
const { stdin, stdout } = require("process");

require("dotenv").config();

const User = require("./models/User");

async function createAdmin() {
  const rl = readline.createInterface({ input: stdin, output: stdout });

  try {
    const name = await rl.question("Admin name: ");
    const email = (await rl.question("Admin email: ")).trim().toLowerCase();
    const password = await rl.question("Admin password (minimum 6 characters): ");

    if (!name.trim() || !email || password.length < 6) {
      throw new Error("Enter a name, valid email, and password of at least 6 characters.");
    }

    await mongoose.connect(process.env.MONGO_URI);

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error("This email is already registered. Use a different email.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      name: name.trim(),
      email,
      password: hashedPassword,
      role: "admin"
    });

    console.log("Admin account created successfully!");
  } catch (error) {
    console.error("Admin creation failed:", error.message);
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
}

createAdmin();
