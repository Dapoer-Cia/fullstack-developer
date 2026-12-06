import { z } from "zod";

const loginBodySchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .min(1, "Email is required")
    .max(255, "Email must not exceed 255 characters")
    .toLowerCase()
    .pipe(z.email("Invalid email format")),
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .max(128, "Password must not exceed 128 characters"),
});

export function validateLoginInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    const error = new Error("Invalid login request body");
    error.statusCode = 400;
    error.publicMessage = "Request body must be a JSON object";
    throw error;
  }

  const parsed = loginBodySchema.safeParse(payload);

  if (!parsed.success) {
    const error = new Error("Login input validation failed");
    error.statusCode = 400;
    error.publicMessage = "Invalid login request input";
    error.details = parsed.error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    }));
    throw error;
  }

  return parsed.data;
}
