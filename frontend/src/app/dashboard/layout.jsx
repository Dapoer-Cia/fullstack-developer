"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { AdminSessionContext } from "./AdminSessionContext";

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const [admin, setAdmin] = useState(null);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;

    authApi
      .me()
      .then((payload) => {
        if (!active) return;
        const adminData = payload?.data?.admin || null;
        if (!adminData) {
          router.replace("/login");
          return;
        }
        setAdmin(adminData);
        setAuthenticated(true);
      })
      .catch(() => {
        if (active) {
          router.replace("/login");
        }
      });

    function handleUnauthorized() {
      if (!active) return;
      setAuthenticated(false);
      setAdmin(null);
      router.replace("/login");
    }

    window.addEventListener("dc:unauthorized", handleUnauthorized);

    return () => {
      active = false;
      window.removeEventListener("dc:unauthorized", handleUnauthorized);
    };
  }, [router]);

  if (!authenticated) {
    return (
      <main className="dc-auth-check" role="status" aria-live="polite">
        Memeriksa sesi...
      </main>
    );
  }

  return (
    <AdminSessionContext.Provider value={admin}>
      {children}
    </AdminSessionContext.Provider>
  );
}
