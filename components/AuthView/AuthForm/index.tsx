import React from "react";
import { motion } from "framer-motion";
import useAuthForm from "../hooks/useAuthForm";
import AuthHeader from "../components/AuthHeader";
import AuthField from "../components/AuthField";
import AuthSubmitButton from "../components/AuthSubmitButton";
import AuthToggleMode from "../components/AuthToggleMode";

interface Props {
  isRegister: boolean;
  setIsRegister: (v: boolean) => void;
  onSubmit: (name: string, email: string, password: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  googleLoading: boolean;
}

const AuthForm: React.FC<Props> = ({
  isRegister, setIsRegister, onSubmit, onGoogleSignIn, googleLoading,
}) => {
  const {
    name, email, password, loading, errors,
    setName, setEmail, setPassword, handleSubmit,
  } = useAuthForm(isRegister, onSubmit);
  const busy = loading || googleLoading;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 shadow-sm"
    >
      <AuthHeader isRegister={isRegister} />
      <button
        type="button"
        disabled={busy}
        onClick={() => void onGoogleSignIn()}
        className="mt-6 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 py-3 px-4 text-sm font-medium transition hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-60 flex items-center justify-center gap-3"
      >
        {googleLoading ? (
          <span className="h-4 w-4 rounded-full border-2 border-zinc-400 border-t-transparent animate-spin" />
        ) : (
          <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.14 46.98 31.32 46.98 24.55Z" />
            <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
          </svg>
        )}
        Continue with Google
      </button>

      <div className="relative my-5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-400">OR CONTINUE WITH EMAIL</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {isRegister && (
          <AuthField label="Full Name" value={name} onChange={setName} error={errors.name} />
        )}
        <AuthField label="Email" type="email" value={email} onChange={setEmail} error={errors.email} />
        <AuthField label="Password" type="password" value={password} onChange={setPassword} error={errors.password} />
        <AuthSubmitButton loading={loading} isRegister={isRegister} disabled={googleLoading} />
      </form>
      <AuthToggleMode isRegister={isRegister} setIsRegister={setIsRegister} />
    </motion.div>
  );
};

export default AuthForm;
