import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import { db } from "./firebase";
import { getRestaurantId } from "./restaurantContext";
import { Waiter } from "../types";
import { onSnapshot } from "firebase/firestore";

export const staffService = {
  /* =========================
     GET ALL STAFF
  ========================== */
  async getAll(): Promise<Waiter[]> {
    const restaurantId = await getRestaurantId();

    const snap = await getDocs(
      collection(db, "restaurants", restaurantId, "waiters")
    );

    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as Waiter[];
  },

  /* =========================
   SUBSCRIBE REALTIME STAFF
========================== */
  subscribe(
    callback: (data: Waiter[]) => void,
    onError?: (error: unknown) => void
  ) {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    getRestaurantId()
      .then((restaurantId) => {
        if (cancelled) return;
        const colRef = collection(db, "restaurants", restaurantId, "waiters");
        unsubscribe = onSnapshot(
          colRef,
          (snapshot) => {
            if (cancelled) return;
            callback(snapshot.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            })) as Waiter[]);
          },
          (error) => onError?.(error)
        );
      })
      .catch((error) => {
        if (!cancelled) onError?.(error);
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  },

  /* =========================
     CREATE STAFF
  ========================== */
  async create(name: string, email: string, password: string): Promise<void> {
    const createStaffUser = httpsCallable(functions, "createStaffUser");

    await createStaffUser({
      name,
      email,
      password,
    });
  },

  /* =========================
     UPDATE STAFF
  ========================== */
  async update(id: string, updates: Partial<Waiter>) {
    const restaurantId = await getRestaurantId();

    return updateDoc(
      doc(db, "restaurants", restaurantId, "waiters", id),
      updates
    );
  },

  /* =========================
     DELETE STAFF
  ========================== */
  async delete(id: string) {
    const deleteStaffUser = httpsCallable(functions, "deleteStaffUser");

    await deleteStaffUser({ uid: id });
  },
};
