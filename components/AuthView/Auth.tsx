import React, { useState } from "react";
import { AppUser, authService } from "@/services/authService";
import { toast } from "@/components/Components/Toaster";
import AuthLeftPanel from "./AuthLeftPanel";
import AuthForm from "./AuthForm";

interface AuthProps {
  onAuthSuccess: (user: AppUser) => void;
}

const Auth: React.FC<AuthProps> = ({ onAuthSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const completeAuthentication = async (user: AppUser) => {
    if (user.role !== "admin") {
      await authService.logout();
      throw new Error("STAFF_ADMIN_CONSOLE_DENIED");
    }
    onAuthSuccess(user);
  };

  const handleSubmit = async (name: string, email: string, password: string) => {
    try {
      const user = isRegister
        ? await authService.register(name, email, password)
        : await authService.login(email, password);
      await completeAuthentication(user);
      toast(isRegister ? "Restaurant created successfully" : `Welcome back, ${user.name}`, "success");
    } catch (err: unknown) {
      toast(mapAuthError(err), "error");
      throw err;
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const user = await authService.loginWithGoogle();
      await completeAuthentication(user);
      toast(`Welcome, ${user.name}`, "success");
    } catch (err: unknown) {
      toast(mapAuthError(err), "error");
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col md:flex-row bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-40 w-[550px] h-[550px] bg-indigo-600/20 blur-[150px] rounded-full" />
        <div className="absolute bottom-[-160px] right-[-140px] w-[500px] h-[500px] bg-purple-600/20 blur-[150px] rounded-full" />
      </div>
      <AuthLeftPanel />
      <div className="flex-1 flex items-center justify-center p-8 md:p-8 relative z-10">
        <AuthForm
          isRegister={isRegister}
          setIsRegister={setIsRegister}
          onSubmit={handleSubmit}
          onGoogleSignIn={handleGoogleSignIn}
          googleLoading={googleLoading}
        />
      </div>
    </div>
  );
};

export default Auth;

function mapAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  const message = error instanceof Error ? error.message : "";
  if (code === "auth/popup-closed-by-user") return "Google sign-in was cancelled.";
  if (code === "auth/popup-blocked") return "Your browser blocked the Google sign-in window. Allow pop-ups and try again.";
  if (code === "auth/unauthorized-domain") return "This website is not authorized for sign-in. Add its domain in Firebase Authentication settings.";
  if (code === "auth/account-exists-with-different-credential") return "An account already exists with this email using another sign-in method. Sign in with that method first.";
  if (code === "auth/network-request-failed") return "Network error. Check your connection and try again.";
  if (code === "auth/too-many-requests") return "Too many attempts. Please wait and try again.";
  if (message === "USER_PROFILE_NOT_FOUND") return "Your account has no restaurant profile. Contact the restaurant owner or create a new restaurant account.";
  if (message === "RESTAURANT_NOT_ASSIGNED") return "Your account is not assigned to a restaurant.";
  if (message === "STAFF_ADMIN_CONSOLE_DENIED") return "Staff accounts cannot access the admin console.";
  if (message === "GOOGLE_EMAIL_UNAVAILABLE") return "Google did not provide an email address. Try another Google account.";
  if (message === "NAME_TOO_SHORT") return "Name must be at least 2 characters.";
  if (message === "PASSWORD_TOO_SHORT") return "Password must be at least 8 characters.";
  return "Authentication failed. Please check your details and try again.";
}
