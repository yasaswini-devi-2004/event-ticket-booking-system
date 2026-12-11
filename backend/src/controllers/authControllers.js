import { validateLogin } from "../validators/loginValidation.js";
import { validateRegistration } from "../validators/registerValidation.js";
import {
  authenticateUser,
  EmailAlreadyExistsError,
  registerUser,
} from "../services/authService.js";
import { createAuthToken } from "../services/tokenService.js";

export async function login(req, res) {
  const { data, error } = validateLogin(req.body);

  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const user = await authenticateUser(data);

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = createAuthToken(user);
    return res.status(200).json({
      message: "Login successful",
      token,
      user,
    });
  } catch (loginError) {
    console.error("User login failed:", loginError);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function register(req, res) {
  const { data, error } = validateRegistration(req.body);

  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const user = await registerUser(data);
    return res.status(201).json({
      message: "Registration successful",
      user,
    });
  } catch (registrationError) {
    if (registrationError instanceof EmailAlreadyExistsError) {
      return res.status(409).json({ message: "Email already registered" });
    }

    console.error("User registration failed:", registrationError);
    return res.status(500).json({ message: "Internal server error" });
  }
}