# Elysium POS

Elysium POS is a restaurant operations workspace built with React, TypeScript, Vite, Firebase, and Vercel serverless functions.

It brings front-of-house and back-of-house workflows into one application:

- Point of sale, cart management, split payments, and receipts.
- Floor and table management with editable layouts.
- Kitchen order tracking and live order status.
- Menu and inventory management.
- Staff management.
- Sales dashboards and AI-assisted operational insights.
- Support requests through email.

## Architecture

- Web application: React 18, TypeScript, Vite, Tailwind CSS, and Framer Motion.
- Identity and data: Firebase Authentication and Cloud Firestore.
- Restaurant isolation: each authenticated admin is associated with one restaurant ID. Firestore rules enforce that boundary.
- Serverless API: Vercel functions under api/ handle Razorpay, Gemini, and support email requests.
- Privileged server access: Firebase Admin is used only by server-side API functions.
- Staff provisioning: Firebase Cloud Functions live under functions/.

The application uses Firebase as its identity provider. Do not add a second browser authentication provider without migrating every data service and the tenant context together.

## Requirements

- Node.js 20 or newer.
- npm.
- A Firebase project with Google and Email/Password Authentication and Cloud Firestore enabled.
- A Vercel project for the serverless API routes.
- Optional Razorpay, Gemini, and SMTP credentials for the corresponding features.

## Local development

1. Install dependencies:

   npm install

2. Copy .env.example to .env.local and fill in the values for your Firebase project. Add the optional integrations you intend to use.

3. Start the development server:

   npm run dev

4. Check TypeScript and create a production build:

   npm run typecheck
   npm run build

The Vite development server runs on port 3000.

## Environment variables

See .env.example for the complete variable list.

| Variable | Where it is used | Purpose |
| --- | --- | --- |
| VITE_FIREBASE_API_KEY | Browser | Firebase web API key |
| VITE_FIREBASE_AUTH_DOMAIN | Browser | Firebase Authentication domain |
| VITE_FIREBASE_PROJECT_ID | Browser and server fallback | Firebase project ID |
| VITE_FIREBASE_APP_ID | Browser | Firebase app ID |
| VITE_RAZORPAY_KEY_ID | Browser | Public Razorpay checkout key |
| FIREBASE_PROJECT_ID | Server only | Firebase Admin project ID |
| FIREBASE_CLIENT_EMAIL | Server only | Service-account client email |
| FIREBASE_PRIVATE_KEY | Server only | Service-account private key |
| RAZORPAY_KEY_ID | Server only | Razorpay API key ID |
| RAZORPAY_KEY_SECRET | Server only | Razorpay API secret |
| GEMINI_API_KEY | Server only | Google Gemini API key |
| SMTP_* | Server only | Support email transport settings |

Never prefix private credentials with VITE_. Vite publishes every VITE_ variable in the browser bundle. Keep Firebase Admin, Razorpay secret, Gemini, and SMTP credentials in Vercel server-side environment variables.

## Firebase setup

1. Enable **Google** and **Email/Password** sign-in providers in Firebase Authentication.
2. In Firebase Authentication settings, add every real app hostname to **Authorized domains**, including the Vercel production domain and any Vercel preview domain you intend to use. The local development hostname is normally pre-authorized.
3. Create the Cloud Firestore database.
4. Add the Firebase web app values to .env.local. The configured authDomain must be the Firebase Authentication domain for this project.
5. Create a Firebase service account and configure FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in the Vercel environment.
6. Deploy the tenant-scoped Firestore rules:

   firebase deploy --only firestore:rules

7. Deploy the staff-management Cloud Functions when using staff provisioning:

   firebase deploy --only functions

Google sign-in uses Firebase Authentication's Google provider. On first sign-in, the app creates an owner profile and a separate restaurant workspace in one Firestore batch. Returning users keep their existing role and restaurant assignment. Staff accounts are not promoted to admins by Google sign-in. The rules prevent browser clients from changing their role or restaurant assignment after registration. Staff profile creation is expected to be performed by trusted Cloud Functions using the Admin SDK.

**Legacy account migration:** the old Supabase auth code referenced Supabase `profiles` and `restaurants` tables, but this repository does not contain a Supabase client configuration, schema migrations, or a migration utility. Firebase Authentication users are separate identities. If the live Supabase project contains real accounts or profile data, migrate those users and their restaurant mappings before rollout, or communicate a new-account onboarding path. Do not delete or disable the old Supabase project until its data has been checked and migration is complete.

## Razorpay setup

Configure VITE_RAZORPAY_KEY_ID, RAZORPAY_KEY_ID, and RAZORPAY_KEY_SECRET. The public key ID is used by Checkout in the browser. The secret stays server-side.

The create-order API requires an authenticated Firebase admin and checks the order's outstanding Firestore balance before creating a Razorpay order. The verification API validates the HMAC signature, checks the Razorpay order and captured payment with Razorpay, and records the payment in a Firestore transaction. Configure Razorpay for automatic capture so the verification endpoint sees captured payments.

## Gemini setup

Set GEMINI_API_KEY only in the server environment. The browser calls the authenticated /api/gemini endpoint and never receives the Gemini credential.

## Support email setup

Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, and SMTP_PASS in the server environment. The support endpoint validates request fields and HTML-escapes message content before sending.

## Validation and CI

GitHub Actions runs TypeScript validation and a production Vite build on pushes to the main and improvement branches, and on pull requests targeting main.

Run the same checks locally:

   npm run typecheck
   npm run build

## Deployment notes

- Deploy the Vite app to Vercel.
- Configure all server-only environment variables in the Vercel project settings for each deployment environment.
- Deploy Firestore rules and Cloud Functions through the Firebase CLI.
- Use Razorpay test credentials in preview deployments and live credentials only in the production environment.
- Re-run the production build after changing dependency versions or environment configuration.
