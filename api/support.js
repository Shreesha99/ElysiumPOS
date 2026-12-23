import nodemailer from "nodemailer";
import { authorizeAdmin } from "../server/firebaseAdmin.js";

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const principal = await authorizeAdmin(req, res);
  if (!principal) return;

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!message || message.length > 5000) {
    return res.status(400).json({
      error: "Enter a message under 5,000 characters",
      code: "INVALID_SUPPORT_REQUEST",
    });
  }

  const profileSnapshot = await principal.db.collection("users").doc(principal.uid).get();
  const profile = profileSnapshot.data() || {};
  const name = typeof profile.name === "string" ? profile.name.trim().slice(0, 100) : "Elysium user";
  const email = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({
      error: "Your account does not have a valid contact email",
      code: "SUPPORT_EMAIL_MISSING",
    });
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    return res.status(503).json({ error: "Support email is not configured", code: "SUPPORT_NOT_CONFIGURED" });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: SMTP_SECURE === "true",
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });

    const safeName = escapeHtml(name || "Not provided");
    const safeEmail = escapeHtml(email);
    const safeMessage = escapeHtml(message).replace(/\r?\n/g, "<br />");

    await transporter.sendMail({
      from: '"Elysium Support" <' + SMTP_USER + ">",
      to: "hello@the-elysium-project.in",
      replyTo: email,
      subject: "New Support Query from " + name.replace(/[\r\n]/g, " "),
      text:
        "New Support Query\n\nName: " + name +
        "\nEmail: " + email + "\nRestaurant ID: " + principal.restaurantId +
        "\n\n" + message,
      html:
        '<div style="font-family:Arial,sans-serif;padding:20px">' +
        "<h2>New Support Query</h2>" +
        "<p><strong>Name:</strong> " + safeName + "</p>" +
        "<p><strong>Email:</strong> " + safeEmail + "</p>" +
        "<p><strong>Restaurant:</strong> " + escapeHtml(principal.restaurantId) + "</p>" +
        "<hr />" +
        "<p>" + safeMessage + "</p>" +
        "</div>",
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Support email delivery failed:", error);
    return res.status(502).json({ error: "Unable to send the support request", code: "SUPPORT_DELIVERY_FAILED" });
  }
}
