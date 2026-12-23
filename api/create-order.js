import Razorpay from "razorpay";
import { authorizeAdmin } from "../server/firebaseAdmin.js";

const toPaise = (value) => Math.round(Number(value) * 100);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const principal = await authorizeAdmin(req, res);
  if (!principal) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const amount = Number(body.amount);
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const amountPaise = toPaise(amount);

  if (
    !orderId ||
    orderId.length > 128 ||
    !Number.isFinite(amount) ||
    amount < 1 ||
    !Number.isSafeInteger(amountPaise) ||
    Math.abs(amount * 100 - amountPaise) > 0.00001
  ) {
    return res.status(400).json({ error: "A valid order and amount are required", code: "INVALID_AMOUNT" });
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(503).json({ error: "Online payments are not configured", code: "PAYMENT_NOT_CONFIGURED" });
  }

  try {
    const orderRef = principal.db
      .collection("restaurants")
      .doc(principal.restaurantId)
      .collection("orders")
      .doc(orderId);
    const orderSnapshot = await orderRef.get();

    if (!orderSnapshot.exists) {
      return res.status(404).json({ error: "Order not found", code: "ORDER_NOT_FOUND" });
    }

    const order = orderSnapshot.data();
    if (order.status === "Voided" || order.paymentStatus === "Paid") {
      return res.status(409).json({ error: "This order cannot accept another payment", code: "ORDER_NOT_PAYABLE" });
    }

    const payments = Array.isArray(order.payments) ? order.payments : [];
    const paidPaise = payments.reduce((total, payment) => total + toPaise(payment.amount), 0);
    const remainingPaise = toPaise(order.total) - paidPaise;

    if (!Number.isSafeInteger(remainingPaise) || remainingPaise <= 0) {
      return res.status(409).json({ error: "The order has no outstanding balance", code: "NO_BALANCE_DUE" });
    }

    if (amountPaise > remainingPaise) {
      return res.status(409).json({
        error: "Payment amount exceeds the outstanding balance",
        code: "AMOUNT_EXCEEDS_BALANCE",
        remainingAmount: remainingPaise / 100,
      });
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const paymentOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: ("elysium_" + orderId).slice(0, 40),
      notes: {
        userId: principal.uid,
        restaurantId: principal.restaurantId,
        orderId,
      },
    });

    return res.status(201).json({
      id: paymentOrder.id,
      amount: paymentOrder.amount,
      currency: paymentOrder.currency,
    });
  } catch (error) {
    console.error("Razorpay order creation failed:", error);
    return res.status(502).json({ error: "Unable to create a payment order", code: "PAYMENT_ORDER_FAILED" });
  }
}
