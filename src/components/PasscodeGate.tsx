import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';

interface PasscodeGateProps {
  configured: boolean;
  onAuthenticated: (token: string) => void;
}

export const PasscodeGate: React.FC<PasscodeGateProps> = ({
  configured,
  onAuthenticated,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [configured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmed = passcode.trim();
    if (!trimmed) {
      setErrorMessage('يرجى إدخال الرقم السري.');
      inputRef.current?.focus();
      return;
    }

    if (!configured) {
      if (trimmed.length < 4) {
        setErrorMessage('يجب أن يتكون الرقم السري من 4 أحرف أو أرقام على الأقل.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setErrorMessage('الرقم السري وتأكيده غير متطابقين.');
        return;
      }
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const endpoint = configured ? '/api/auth/login' : '/api/auth/setup';
      const payload = configured
        ? { passcode: trimmed }
        : { passcode: trimmed, confirmPasscode: confirmPasscode.trim() };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        setErrorMessage(
          data.error || 'تعذر التحقق من الرقم السري، يرجى المحاولة مرة أخرى.'
        );
        setPasscode('');
        if (!configured) setConfirmPasscode('');
        inputRef.current?.focus();
        return;
      }

      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token);
    } catch {
      setErrorMessage('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="drafting-mat flex min-h-screen flex-col items-center justify-center px-4 py-10 text-slate-100">
      <div className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#222B3A] bg-[#131923] shadow-[0_28px_72px_rgba(0,0,0,0.65)]">
        {/* Burnished gold top hairline */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#D4AF6A] to-transparent opacity-80" />

        <div className="px-7 pb-7 pt-8">
          {/* Studio Brand & Icon */}
          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF6A]/40 bg-[#1A2230] shadow-inner">
              {configured ? (
                <Lock className="h-5 w-5 text-[#D4AF6A]" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-[#D4AF6A]" />
              )}
            </div>

            <div className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-white">
              <span>
                Cert<span className="text-[#D4AF6A]">Craft</span>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                /
              </span>
              <span className="text-[13px] font-medium text-slate-400">
                EgCPR Studio
              </span>
            </div>

            <h1
              dir="rtl"
              className="font-arabic mt-4 text-[19px] font-bold text-white"
            >
              {configured ? 'تسجيل الدخول بالرقم السري' : 'إعداد الرقم السري للاستوديو'}
            </h1>
            <p
              dir="rtl"
              className="font-arabic mt-1.5 text-[12.5px] leading-relaxed text-slate-400"
            >
              {configured
                ? 'أدخل الرقم السري للوصول إلى استوديو إصدار شهادات EgCPR.'
                : 'قم بتعيين رقم سري لحماية الدخول إلى استوديو الشهادات (4 أحرف أو أرقام على الأقل).'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="studio-passcode"
                dir="rtl"
                className="font-arabic mb-1.5 block text-right text-[12px] font-semibold text-slate-300"
              >
                {configured ? 'الرقم السري' : 'الرقم السري الجديد'}
              </label>
              <div className="relative flex items-center">
                <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
                <input
                  ref={inputRef}
                  id="studio-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete={configured ? 'current-password' : 'new-password'}
                  value={passcode}
                  onChange={(e) => {
                    setErrorMessage(null);
                    setPasscode(e.target.value);
                  }}
                  placeholder="••••••••"
                  className="font-mono-tabular w-full rounded-lg border border-[#2A3548] bg-[#1A2230] py-2.5 pl-10 pr-10 text-center text-[15px] font-semibold tracking-[0.2em] text-white placeholder:tracking-widest placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((s) => !s)}
                  aria-label={showPasscode ? 'إخفاء الرقم السري' : 'إظهار الرقم السري'}
                  className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-[#253042] hover:text-slate-200 cursor-pointer"
                >
                  {showPasscode ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {!configured && (
              <div>
                <label
                  htmlFor="studio-passcode-confirm"
                  dir="rtl"
                  className="font-arabic mb-1.5 block text-right text-[12px] font-semibold text-slate-300"
                >
                  تأكيد الرقم السري
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
                  <input
                    id="studio-passcode-confirm"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPasscode}
                    onChange={(e) => {
                      setErrorMessage(null);
                      setConfirmPasscode(e.target.value);
                    }}
                    placeholder="••••••••"
                    className="font-mono-tabular w-full rounded-lg border border-[#2A3548] bg-[#1A2230] py-2.5 pl-10 pr-10 text-center text-[15px] font-semibold tracking-[0.2em] text-white placeholder:tracking-widest placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                  />
                </div>
              </div>
            )}

            {errorMessage && (
              <p
                role="alert"
                dir="rtl"
                className="font-arabic rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-center text-[12px] font-medium text-rose-300"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#A61C24] px-4 py-2.5 text-[13.5px] font-bold text-white shadow-[0_8px_22px_rgba(166,28,36,0.35)] transition-colors hover:bg-[#BE222B] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="font-arabic">جاري التحقق...</span>
                </>
              ) : (
                <span className="font-arabic">
                  {configured ? 'دخول إلى الاستوديو' : 'حفظ الرقم السري والدخول'}
                </span>
              )}
            </button>
          </form>

          {!configured && (
            <p
              dir="rtl"
              className="font-arabic mt-4 border-t border-[#1E2736] pt-3.5 text-center text-[11px] leading-relaxed text-slate-500"
            >
              يمكنك أيضاً تثبيت الرقم السري بشكل دائم عبر إعداد المتغير{' '}
              <span className="font-mono-tabular text-slate-400">APP_PASSCODE</span>{' '}
              في إعدادات الأسرار (Secrets).
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
