import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

let adminApp;

function getAdminApp() {
  if (adminApp) return adminApp;
  if (getApps().length > 0) {
    adminApp = getApp();
    return adminApp;
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    const error = new Error("Firebase Admin credentials are not configured");
    error.code = "FIREBASE_ADMIN_CONFIG_MISSING";
    throw error;
  }

  adminApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  return adminApp;
}

export async function authorizeAdmin(req, res) {
  const authorization = req.headers?.authorization || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    res.status(401).json({ error: "Authentication required", code: "AUTH_REQUIRED" });
    return null;
  }

  let decodedToken;
  let app;

  try {
    app = getAdminApp();
    decodedToken = await getAuth(app).verifyIdToken(match[1], true);
  } catch (error) {
    if (error?.code === "FIREBASE_ADMIN_CONFIG_MISSING") {
      res.status(503).json({
        error: "Server authentication is not configured",
        code: "SERVER_AUTH_NOT_CONFIGURED",
      });
      return null;
    }

    res.status(401).json({ error: "Invalid or expired session", code: "INVALID_SESSION" });
    return null;
  }

  try {
    const db = getFirestore(app);
    const profileSnapshot = await db.collection("users").doc(decodedToken.uid).get();
    const profile = profileSnapshot.data();

    if (
      !profileSnapshot.exists ||
      typeof profile?.restaurantId !== "string" ||
      !profile.restaurantId
    ) {
      res.status(403).json({ error: "Restaurant access is not configured", code: "PROFILE_NOT_FOUND" });
      return null;
    }

    if (profile.role !== "admin") {
      res.status(403).json({ error: "Administrator access is required", code: "ADMIN_REQUIRED" });
      return null;
    }

    return {
      uid: decodedToken.uid,
      restaurantId: profile.restaurantId,
      db,
    };
  } catch (error) {
    console.error("Unable to load the authenticated restaurant profile:", error);
    res.status(503).json({ error: "Unable to verify restaurant access", code: "PROFILE_LOOKUP_FAILED" });
    return null;
  }
}
