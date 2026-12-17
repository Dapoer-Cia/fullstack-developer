"use client";

import { useEffect, useState } from "react";

export const DEFAULT_PROFILE_PHOTO = "/images/ibu-eka-card.png";
const STORAGE_KEY = "dapoer-cia-profile-photo";
const EVENT_NAME = "dc:profile-photo-changed";

export function readStoredProfilePhoto() {
  if (typeof window === "undefined") return DEFAULT_PROFILE_PHOTO;
  try {
    return window.localStorage.getItem(STORAGE_KEY) || DEFAULT_PROFILE_PHOTO;
  } catch {
    return DEFAULT_PROFILE_PHOTO;
  }
}

export function saveProfilePhoto(dataUrl) {
  if (typeof window === "undefined") return;
  try {
    if (dataUrl) {
      window.localStorage.setItem(STORAGE_KEY, dataUrl);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function resizeImageToDataUrl(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function useProfilePhoto() {
  const [photoSrc, setPhotoSrc] = useState(DEFAULT_PROFILE_PHOTO);

  useEffect(() => {
    const sync = () => setPhotoSrc(readStoredProfilePhoto());
    Promise.resolve().then(sync);
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return photoSrc;
}
