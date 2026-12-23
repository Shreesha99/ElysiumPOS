import React from "react";
import { Mail, Phone, Send, CheckCircle2, Loader2 } from "lucide-react";

interface Props {
  message: string;
  setMessage: (val: string) => void;
  submitted: boolean;
  setSubmitted: (val: boolean) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  error: string | null;
  textareaHeight?: string;
}

const ContactPanel: React.FC<Props> = ({
  message,
  setMessage,
  submitted,
  setSubmitted,
  onSubmit,
  isSubmitting,
  error,
  textareaHeight = "h-28",
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
        <h2 className="font-semibold dark:text-white">Submit a Message</h2>

        {submitted ? (
          <div className="flex flex-col items-center text-center py-6" role="status">
            <CheckCircle2 size={36} className="text-emerald-500" />
            <p className="mt-4 text-sm dark:text-white">
              Message sent successfully. Our team will get back to you.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-4 text-sm font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
            >
              Send another message
            </button>
          </div>
        ) : (
          <>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Describe your issue..."
              maxLength={5000}
              aria-label="Support message"
              className={\`w-full \${textareaHeight} bg-zinc-100 dark:bg-zinc-800 rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500\`}
            />

            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Do not include passwords or payment card details.</span>
              <span>{message.length}/5000</span>
            </div>

            {error && (
              <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            )}

            <button
              onClick={onSubmit}
              disabled={isSubmitting || !message.trim()}
              className="w-full bg-indigo-600 text-white py-3 rounded-lg text-sm font-medium hover:bg-indigo-700 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send size={16} />
                  Send Message
                </>
              )}
            </button>
          </>
        )}
      </div>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4">
        <h2 className="font-semibold dark:text-white">Direct Contact</h2>

        <div className="flex items-center gap-3 text-sm">
          <Mail size={16} className="text-indigo-600" />
          hello@the-elysium-project.in
        </div>

        <div className="flex items-center gap-3 text-sm">
          <Phone size={16} className="text-indigo-600" />
          +91 9606 239 247
        </div>
      </div>
    </div>
  );
};

export default ContactPanel;
