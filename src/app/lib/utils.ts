// ─── Utility: Class Name Composer ────────────────────────────────────────────

import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { API_URL } from "./api";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// A same-origin SVG placeholder — the previous fallback (via.placeholder.com)
// is an external service that doesn't reliably resolve, which showed a broken
// image icon on every course with no image set (still the case for all seed
// courses today).
const NO_IMAGE_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%231C1712'/%3E%3Cg stroke='%23574733' stroke-width='6' fill='none'%3E%3Crect x='90' y='80' width='220' height='140' rx='10'/%3E%3Ccircle cx='150' cy='130' r='16'/%3E%3Cpath d='M90 195l55-50 45 40 40-35 80 65' /%3E%3C/g%3E%3C/svg%3E";

export function getImageUrl(image: string | null) {
  if (!image) return NO_IMAGE_PLACEHOLDER;
  if (image.startsWith('http://') || image.startsWith('https://')) return image;
  if (image.startsWith('/uploads/')) return `${API_URL}${image}`;
  // Fallback to unsplash for legacy mock data IDs
  return `https://images.unsplash.com/${image}?w=800&h=600&fit=crop&auto=format`;
}

export function formatCPF(value: string) {
  return value
    .replace(/\D/g, "")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})/, "$1-$2")
    .replace(/(-\d{2})\d+?$/, "$1");
}

export function formatPhone(value: string) {
  return value
    .replace(/\D/g, "")
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2")
    .replace(/(-\d{4})\d+?$/, "$1");
}

export function formatCNPJ(value: string) {
  return value
    .replace(/\D/g, "")
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})/, "$1-$2")
    .replace(/(-\d{2})\d+?$/, "$1");
}