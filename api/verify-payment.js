import crypto from "node:crypto";
import Razorpay from "razorpay";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { authorizeAdmin } from "../server/firebaseAdmin.js";

const toPaise = (value) => Math.round(Number(value) * 100);

function httpError(statusCode, message, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.publicCode = code;
  return error;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const principal = await authorizeAdmin(req, res);
  if (!principal) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const providerOrderId = body.razorpay_order_id;
  const paymentId = body.razorpay_payment_id;
  const signature = body.razorpay_signature;
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (
    !orderId ||
    typeof providerOrderId !== "string" ||
    typeof paymentId !== "string" ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return res.status(400).json({ success: false, error: "Invalid payment details", code: "INVALID_PAYMENT_DETAILS" });
  }

  if (!process.env.RAZORPAY_KEY_ID || !secret) {
    return res.status(503).json({ success: false, error: "Online payments are not configured", code: "PAYMENT_NOT_CONFIGURED" });
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(providerOrderId + "|" + paymentId)
    .digest("hex");
  const expected = Buffer.from(expectedSignature, "hex");
  const supplied = Buffer.from(signature, "hex");

  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(400).json({ success: false, error: "Payment signature is invalid", code: "INVALID_SIGNATURE" });
  }

  try {
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: secret,
    });

    const [providerOrder, providerPayment] = await Promise.all([
      razorpay.orders.fetch(providerOrderId),
      razorpay.payments.fetch(paymentId),
    ]);

    if (
      providerOrder.id !== providerOrderId ||
      providerPayment.order_id !== providerOrderId ||
      providerOrder.currency !== "INR" ||
      providerPayment.currency !== "INR" ||
      providerPayment.status !== "captured" ||
      Number(providerPayment.amount) !== Number(providerOrder.amount) ||
      providerOrder.notes?.userId !== principal.uid ||
      providerOrder.notes?.restaurantId !== principal.restaurantId ||
      providerOrder.notes?.orderId !== orderId
    ) {
      return res.status(400).json({
        success: false,
        error: "Payment does not match this restaurant order",
        code: "PAYMENT_ORDER_MISMATCH",
      });
    }

    const orderRef = principal.db
      .collection("restaurants")
      .doc(principal.restaurantId)
      .collection("orders")
      .doc(orderId);

    const result = await principal.db.runTransaction(async (transaction) => {
      const orderSnapshot = await transaction.get(orderRef);
      if (!orderSnapshot.exists) {
        throw httpError(404, "Order not found", "ORDER_NOT_FOUND");
      }

      const order = orderSnapshot.data();
      const payments = Array.isArray(order.payments) ? order.payments : [];

      if (payments.some((payment) => payment.referenceId === paymentId || payment.id === paymentId)) {
        return { duplicate: true, paymentStatus: order.paymentStatus };
      }

      if (order.status === "Voided" || order.paymentStatus === "Paid") {
        throw httpError(409, "This order cannot accept another payment", "ORDER_NOT_PAYABLE");
      }

      const paidPaise = payments.reduce((total, payment) => total + toPaise(payment.amount), 0);
      const totalPaise = toPaise(order.total);
      const paymentPaise = Number(providerPayment.amount);
      const remainingPaise = totalPaise - paidPaise;

      if (
        !Number.isSafeInteger(totalPaise) ||
        !Number.isSafeInteger(paymentPaise) ||
        paymentPaise <= 0 ||
        paymentPaise > remainingPaise
      ) {
        throw httpError(409, "Payment exceeds the current order balance", "BALANCE_CHANGED");
      }

      const newTotalPaidPaise = paidPaise + paymentPaise;
      const isFullyPaid = newTotalPaidPaise >= totalPaise;
      const paymentStatus = isFullyPaid ? "Paid" : "PartiallyPaid";
      const newPayment = {
        id: paymentId,
        amount: paymentPaise / 100,
        mode: "Razorpay",
        referenceId: paymentId,
        createdAt: Timestamp.now(),
        collectedBy: principal.uid,
      };

      let tableRef = null;
      let tableSnapshot = null;
      if (isFullyPaid && order.tableId) {
        tableRef = principal.db
          .collection("restaurants")
          .doc(principal.restaurantId)
          .collection("tables")
          .doc(order.tableId);
        tableSnapshot = await transaction.get(tableRef);
      }

      transaction.update(orderRef, {
        payments: [...payments, newPayment],
        paymentStatus,
        ...(isFullyPaid ? { paidAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (tableRef && tableSnapshot?.exists) {
        transaction.update(tableRef, {
          status: "Available",
          currentOrderId: null,
        });
      }

      return { duplicate: false, paymentStatus };
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        error: error.message,
        code: error.publicCode,
      });
    }

    console.error("Razorpay payment verification failed:", error);
    return res.status(502).json({ success: false, error: "Unable to verify the payment", code: "PAYMENT_VERIFICATION_FAILED" });
  }
}
