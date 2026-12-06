import env from "../../config/env.js";
import {
  authenticateAdminCredentials,
  getAuthCookieOptions,
  getClearCookieOptions,
} from "./auth.service.js";
import { validateLoginInput } from "./auth.validation.js";

export async function loginAdmin(req, res, next) {
  try {
    const { email, password } = validateLoginInput(req.body);
    const { admin, token } = await authenticateAdminCredentials(
      email,
      password
    );

    res.cookie(env.JWT_COOKIE_NAME, token, getAuthCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        admin,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export function getAuthenticatedAdmin(req, res) {
  return res.status(200).json({
    success: true,
    message: "Authenticated admin retrieved",
    data: {
      admin: req.admin,
    },
  });
}

export function logoutAdmin(_req, res) {
  res.clearCookie(env.JWT_COOKIE_NAME, getClearCookieOptions());

  return res.status(200).json({
    success: true,
    message: "Logout successful",
  });
}
