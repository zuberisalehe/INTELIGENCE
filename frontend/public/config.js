/**
 * Smart Crop Advisor client configuration.
 *
 * SECURITY NOTE:
 * - NEVER put GROQ_API_KEY in this file or anywhere inside frontend/.
 * - Firebase Web config keys below are public app identifiers; database access
 *   is secured server-side by firestore.rules.
 */

export const LOCAL_API_URL = "http://127.0.0.1:8000";

// Replace with your live Render, Vercel, or Cloudflare Worker URL before deploying:
// Empty means same-origin. Cloudflare Worker serves both the frontend and API.
export const PRODUCTION_API_URL = "";

export function resolveApiBaseUrl() {
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "") {
    return LOCAL_API_URL;
  }
  return PRODUCTION_API_URL.replace(/\/+$/, "");
}

// Replace placeholders with your Firebase Web App config from Firebase Console:
export const FIREBASE_CONFIG = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
