import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "staff";
  restaurantId: string;
}

const mapUser = async (firebaseUser: FirebaseUser): Promise<AppUser> => {
  const userSnapshot = await getDoc(doc(db, "users", firebaseUser.uid));

  if (!userSnapshot.exists()) {
    throw new Error("USER_PROFILE_NOT_FOUND");
  }

  const profile = userSnapshot.data();
  if (typeof profile.restaurantId !== "string" || !profile.restaurantId) {
    throw new Error("RESTAURANT_NOT_ASSIGNED");
  }
  if (profile.role !== "admin" && profile.role !== "staff") {
    throw new Error("INVALID_USER_ROLE");
  }

  return {
    id: firebaseUser.uid,
    email: firebaseUser.email || profile.email || "",
    name: typeof profile.name === "string" ? profile.name : "Elysium user",
    role: profile.role,
    restaurantId: profile.restaurantId,
  };
};

const createOwnerWorkspace = async (firebaseUser: FirebaseUser): Promise<AppUser> => {
  const profileRef = doc(db, "users", firebaseUser.uid);
  const existingProfile = await getDoc(profileRef);

  if (existingProfile.exists()) {
    return mapUser(firebaseUser);
  }

  const name = firebaseUser.displayName?.trim() || firebaseUser.email?.split("@")[0] || "Restaurant owner";
  const email = firebaseUser.email?.trim().toLowerCase();

  if (!email) {
    throw new Error("GOOGLE_EMAIL_UNAVAILABLE");
  }

  const restaurantRef = doc(collection(db, "restaurants"));
  const batch = writeBatch(db);

  batch.set(profileRef, {
    name,
    email,
    role: "admin",
    restaurantId: restaurantRef.id,
    authProvider: "google",
    createdAt: serverTimestamp(),
  });

  batch.set(restaurantRef, {
    name: name + "'s Restaurant",
    ownerId: firebaseUser.uid,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  return mapUser(firebaseUser);
};

export const authService = {
  login: async (email: string, password: string): Promise<AppUser> => {
    const credential = await signInWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password
    );

    try {
      return await mapUser(credential.user);
    } catch (error) {
      await signOut(auth);
      throw error;
    }
  },

  loginWithGoogle: async (): Promise<AppUser> => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    const credential = await signInWithPopup(auth, provider);

    try {
      // First-time Google users get an owner profile and an isolated restaurant.
      // Existing users must retain their existing role and restaurant assignment.
      return await createOwnerWorkspace(credential.user);
    } catch (error) {
      await signOut(auth);
      throw error;
    }
  },

  register: async (
    name: string,
    email: string,
    password: string
  ): Promise<AppUser> => {
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedName.length < 2) {
      throw new Error("NAME_TOO_SHORT");
    }
    if (password.length < 8) {
      throw new Error("PASSWORD_TOO_SHORT");
    }

    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );

    const restaurantRef = doc(collection(db, "restaurants"));
    const profileRef = doc(db, "users", credential.user.uid);
    const batch = writeBatch(db);

    batch.set(profileRef, {
      name: normalizedName,
      email: normalizedEmail,
      role: "admin",
      restaurantId: restaurantRef.id,
      createdAt: serverTimestamp(),
    });

    batch.set(restaurantRef, {
      name: normalizedName + "'s Restaurant",
      ownerId: credential.user.uid,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      await signOut(auth);
      throw error;
    }

    return {
      id: credential.user.uid,
      email: normalizedEmail,
      name: normalizedName,
      role: "admin",
      restaurantId: restaurantRef.id,
    };
  },

  getCurrentUser: async (): Promise<AppUser | null> => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return null;

    try {
      return await mapUser(firebaseUser);
    } catch (error) {
      console.error("Unable to restore the user profile:", error);
      await signOut(auth);
      return null;
    }
  },

  logout: async (): Promise<void> => {
    await signOut(auth);
  },

  subscribe: (callback: (user: AppUser | null) => void) => {
    let active = true;
    let revision = 0;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const currentRevision = ++revision;

      if (!firebaseUser) {
        if (active && currentRevision === revision) callback(null);
        return;
      }

      try {
        const user = await mapUser(firebaseUser);
        if (active && currentRevision === revision) callback(user);
      } catch (error) {
        console.error("Authentication profile sync failed:", error);
        if (active && currentRevision === revision) callback(null);
      }
    });

    return () => {
      active = false;
      revision += 1;
      unsubscribe();
    };
  },
};
