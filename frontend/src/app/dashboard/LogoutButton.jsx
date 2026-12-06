"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AUTH_API_BASE_URL } from "@/lib/auth";

export default function LogoutButton({ children }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function logout() {
    setError("");
    try {
      const response = await fetch(`${AUTH_API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error("Logout gagal. Coba lagi.");
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server untuk keluar.");
    }
  }

  return (
    <>
      <button type="button" className="dc-dash__logout" onClick={logout}>
        {children}
      </button>
      {error && <p className="dc-auth__logout-error" role="alert">{error}</p>}
    </>
  );
}
