"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authApi, formatApiError } from "@/lib/api";

export default function LogoutButton({ children }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function logout() {
    if (isLoggingOut) return;
    setError("");
    setIsLoggingOut(true);
    try {
      await authApi.logout();
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setError(
        formatApiError(err, "Tidak dapat terhubung ke server untuk keluar.")
      );
      setIsLoggingOut(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="dc-dash__logout"
        onClick={logout}
        disabled={isLoggingOut}
      >
        {children}
      </button>
      {error && (
        <p className="dc-auth__logout-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
