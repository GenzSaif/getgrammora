import { ImageResponse } from "next/og";

/* Dynamically generated PWA icons — no binary PNG files in the repo.
   Logo: 135° emerald→teal gradient tile with the same white stroke pen
   as the header logo in app/page.tsx. */

const PEN_PATH = "M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z";

export function grammoraIcon(
  size: number,
  variant: "rounded" | "maskable" | "apple"
) {
  const penSize = Math.round(size * (variant === "maskable" ? 0.5 : 0.48));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundImage: "linear-gradient(135deg, #0a7d57, #0e9a8a)",
          borderRadius: variant === "rounded" ? Math.round(size * 0.23) : 0,
        }}
      >
        <svg
          width={penSize}
          height={penSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={PEN_PATH} />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
