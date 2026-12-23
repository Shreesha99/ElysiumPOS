import React, { useState } from "react";
import { AppUser, authService } from "@/services/authService";
import { toast } from "@/components/Components/Toaster";
import AuthLeftPanel from "./AuthLeftPanel";
import AuthForm from "./AuthForm";

interface Props {
  onAuthSuccess: (user: AppUser) => void;
}

const AuthLayout: React.FC<Props> = ({ onAuthSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const completeAuthentication = async (user: AppUser) => {
    if (user.role !== "admin") {
      await authService.logout();
      throw new Error("STAFF_ADMIN_CONSOLE_DENIED");
    }
    onAuthSuccess(user);
  };

  const handleAuth = async (name: string, email: string, password: string) => {
    try {
      const user = isRegister
        ? await authService.register(name, email, password)
        : await authService.login(email, password);
      await completeAuthentication(user);
      toast(isRegister ? "Restaurant created successfully" : `Welcome back, ${user.name}`, "success");
    } catch (error) {
      toast("Authentication failed. Please check your details and try again.", "error");
      throw error;
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const user = await authService.loginWithGoogle();
      await completeAuthentication(user);
      toast(`Welcome, ${user.name}`, "success");
    } catch (error) {
      const code = (error as { code?: string })?.code;
      toast(
        code === "auth/popup-closed-by-user"
          ? "Google sign-in was cancelled."
          : "Google sign-in failed. Check Firebase provider and authorized domain settings.",
        "error"
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-32 -left-32 w-[500px] h-[500px] bg-indigo-600/20 blur-[140px] rounded-full" />
        <div className="absolute bottom-[-150px] right-[-120px] w-[450px] h-[450px] bg-purple-600/20 blur-[140px] rounded-full" />
      </div>
      <AuthLeftPanel />
      <div className="flex-1 flex items-center justify-center p-8 md:p-8 relative z-10">
        <AuthForm
          isRegister={isRegister}
          setIsRegister={setIsRegister}
          onSubmit={handleAuth}
          onGoogleSignIn={handleGoogleSignIn}
          googleLoading={googleLoading}
        />
      </div>
    </div>
  );
};

export default AuthLayout;
