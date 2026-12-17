"use client";

import Image from "next/image";
import { DEFAULT_PROFILE_PHOTO, useProfilePhoto } from "@/lib/profilePhoto";

export default function ProfileAvatar({ ownerName = "Eka Cia", size = 40 }) {
  const photoSrc = useProfilePhoto();
  const isCustom = photoSrc !== DEFAULT_PROFILE_PHOTO;

  return (
    <span
      className={`dc-record__avatar${isCustom ? " is-custom" : ""}`}
      style={size !== 40 ? { width: size, height: size } : undefined}
    >
      {isCustom ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoSrc}
          alt={`Foto ${ownerName}`}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <Image
          src={photoSrc}
          alt={`Foto ${ownerName}`}
          fill
          sizes={`${size}px`}
        />
      )}
    </span>
  );
}
