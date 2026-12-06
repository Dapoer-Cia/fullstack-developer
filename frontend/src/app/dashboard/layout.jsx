"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AUTH_API_BASE_URL } from "@/lib/auth";

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;

    fetch(`${AUTH_API_BASE_URL}/auth/me`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((response) => {
        if (!response.ok) {
          router.replace("/login");
          return;
        }
        if (active) setAuthenticated(true);
      })
      .catch(() => router.replace("/login"));

    return () => {
      active = false;
    };
  }, [router]);

  if (!authenticated) {
    return (
      <main className="dc-auth-check" role="status" aria-live="polite">
        Memeriksa sesi...
      </main>
    );
  }

  return children;
}
