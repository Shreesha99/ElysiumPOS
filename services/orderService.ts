import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
  getDoc,
  runTransaction,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import { getRestaurantId } from "./restaurantContext";
import { Order, PaymentRecord, PaymentStatus } from "@/types";
import { canTransition } from "@/core/orderStateMachine";

export const orderService = {
  async getAll(): Promise<Order[]> {
    const restaurantId = await getRestaurantId();

    const snap = await getDocs(
      collection(db, "restaurants", restaurantId, "orders")
    );

    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as Order[];
  },

  subscribe(
    callback: (data: Order[]) => void,
    onError?: (error: unknown) => void
  ) {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    getRestaurantId()
      .then((restaurantId) => {
        if (cancelled) return;
        const colRef = query(
          collection(db, "restaurants", restaurantId, "orders"),
          orderBy("createdAt", "desc")
        );

        unsubscribe = onSnapshot(
          colRef,
          (snapshot) => {
            if (cancelled) return;
            callback(snapshot.docs.map((d) => ({
              id: d.id,
              ...d.data(),
            })) as Order[]);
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

  async create(order: Omit<Order, "id" | "createdAt" | "updatedAt">) {
    const restaurantId = await getRestaurantId();

    return addDoc(collection(db, "restaurants", restaurantId, "orders"), {
      ...order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  },

  async update(orderId: string, updates: Partial<Order>) {
    const restaurantId = await getRestaurantId();
    const orderRef = doc(db, "restaurants", restaurantId, "orders", orderId);
    let timingUpdates: Partial<Order> = {};

    if (updates.status) {
      if (updates.status === "Preparing") {
        timingUpdates.startedPreparingAt = serverTimestamp() as any;
      }

      if (updates.status === "Served") {
        timingUpdates.servedAt = serverTimestamp() as any;
      }
    }

    const snapshot = await getDoc(orderRef);
    if (!snapshot.exists()) throw new Error("ORDER_NOT_FOUND");

    const existingOrder = snapshot.data() as Order;

    if (updates.status && updates.status !== existingOrder.status) {
      const valid = canTransition(existingOrder.status, updates.status);
      if (!valid) {
        throw new Error(
          `INVALID_TRANSITION_${existingOrder.status}_TO_${updates.status}`
        );
      }
    }

    return updateDoc(orderRef, {
      ...updates,
      ...timingUpdates,
      updatedAt: serverTimestamp(),
    });
  },

  async updateItemStatus(
    orderId: string,
    menuItemId: string,
    newStatus: "Preparing" | "Ready" | "Served"
  ) {
    const restaurantId = await getRestaurantId();
    const orderRef = doc(db, "restaurants", restaurantId, "orders", orderId);

    const snapshot = await getDoc(orderRef);
    if (!snapshot.exists()) throw new Error("ORDER_NOT_FOUND");

    const order = snapshot.data() as Order;

    const updatedItems = order.items.map((item) => {
      if (item.menuItemId !== menuItemId) return item;

      let timing: any = {};

      if (newStatus === "Preparing") {
        timing.startedAt = Timestamp.now();
      }

      if (newStatus === "Ready") {
        timing.completedAt = Timestamp.now();
      }

      return {
        ...item,
        status: newStatus,
        ...timing,
      };
    });

    // 🔥 derive new order status from items
    const allServed = updatedItems.every((i) => i.status === "Served");
    const anyPreparing = updatedItems.some((i) => i.status === "Preparing");

    let newOrderStatus: Order["status"] = order.status;

    if (allServed) {
      newOrderStatus = "Served";
    } else if (anyPreparing) {
      newOrderStatus = "Preparing";
    } else {
      newOrderStatus = "Pending";
    }

    return updateDoc(orderRef, {
      items: updatedItems,
      status: newOrderStatus, // 🔥 THIS WAS MISSING
      ...(allServed && { servedAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    });
  },

  async createDiningOrderWithTable(
    order: Omit<Order, "id" | "createdAt" | "updatedAt">,
    tableId: string
  ) {
    const restaurantId = await getRestaurantId();

    const orderRef = doc(collection(db, "restaurants", restaurantId, "orders"));

    const tableRef = doc(db, "restaurants", restaurantId, "tables", tableId);

    await runTransaction(db, async (transaction) => {
      const tableSnap = await transaction.get(tableRef);

      if (!tableSnap.exists()) {
        throw new Error("TABLE_NOT_FOUND");
      }

      const tableData = tableSnap.data();

      if (tableData.status === "Occupied") {
        throw new Error("TABLE_ALREADY_OCCUPIED");
      }

      transaction.set(orderRef, {
        ...order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.update(tableRef, {
        status: "Occupied",
        currentOrderId: orderRef.id,
      });
    });

    return orderRef;
  },

  async addPayment(
    orderId: string,
    payment: Omit<PaymentRecord, "id" | "createdAt">
  ) {
    const amount = Number(payment.amount);
    const amountPaise = Math.round(amount * 100);

    if (
      !Number.isFinite(amount) ||
      amountPaise <= 0 ||
      !Number.isSafeInteger(amountPaise) ||
      Math.abs(amount * 100 - amountPaise) > 0.00001
    ) {
      throw new Error("INVALID_PAYMENT_AMOUNT");
    }

    const restaurantId = await getRestaurantId();
    const orderRef = doc(db, "restaurants", restaurantId, "orders", orderId);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(orderRef);
      if (!snapshot.exists()) throw new Error("ORDER_NOT_FOUND");

      const order = snapshot.data() as Order;
      if (order.status === "Voided") throw new Error("CANNOT_PAY_VOIDED_ORDER");

      const payments = Array.isArray(order.payments) ? order.payments : [];
      const totalPaise = Math.round(Number(order.total) * 100);
      const paidPaise = payments.reduce(
        (sum, existingPayment) => sum + Math.round(Number(existingPayment.amount) * 100),
        0
      );

      if (
        !Number.isSafeInteger(totalPaise) ||
        amountPaise > totalPaise - paidPaise
      ) {
        throw new Error("PAYMENT_EXCEEDS_BALANCE");
      }

      const newPayment: PaymentRecord = {
        ...payment,
        amount: amountPaise / 100,
        id: crypto.randomUUID(),
        createdAt: Timestamp.now(),
      };
      const updatedPayments = [...payments, newPayment];
      const newTotalPaidPaise = paidPaise + amountPaise;

      let newPaymentStatus: PaymentStatus = "Unpaid";
      if (newTotalPaidPaise >= totalPaise) {
        newPaymentStatus = "Paid";
      } else if (newTotalPaidPaise > 0) {
        newPaymentStatus = "PartiallyPaid";
      }

      transaction.update(orderRef, {
        payments: updatedPayments,
        paymentStatus: newPaymentStatus,
        ...(newPaymentStatus === "Paid" ? { paidAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    });
  },

  async void(orderId: string, userId: string) {
    const restaurantId = await getRestaurantId();

    return updateDoc(doc(db, "restaurants", restaurantId, "orders", orderId), {
      status: "Voided",
      voidedAt: serverTimestamp(),
      voidedBy: userId,
      updatedAt: serverTimestamp(),
    });
  },
};
