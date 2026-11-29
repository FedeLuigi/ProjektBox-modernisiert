import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ChangePasswordSchema,
  ConfirmPasswordResetSchema,
  DeleteAccountSchema,
  LoginAccountSchema,
  RegisterAccountSchema,
  RequestPasswordResetSchema,
  VerifyEmailSchema,
} from '@projektbox/shared/validation';
import { Avatar, DEFAULT_AVATAR, type AvatarConfig } from './Avatar';
import { OpenButton } from './OpenSubpageUI';
import {
  changePassword,
  deleteAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  useAccountSession,
  verifyEmail,
} from '../services/auth';
import { useUserProfile } from '../utils/userProfile';

export interface AccountAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAvatarCustomizer?: () => void;
  onOpenLeaderboard?: () => void;
}

type GuestTab = 'login' | 'register' | 'reset';

const GUEST_TABS: Array<{ id: GuestTab; label: string }> = [
  { id: 'login', label: 'ANMELDEN' },
  { id: 'register', label: 'KONTO ERSTELLEN' },
  { id: 'reset', label: 'PASSWORT VERGESSEN' },
];

const ROLE_LABELS: Record<string, string> = {
  player: 'SPIELER',
  moderator: 'MODERATOR',
  admin: 'ADMIN',
};

const OPEN_INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border-b-2 border-white/25 focus:border-[#F59E0B] bg-white/[0.04] px-3.5 text-sm sm:text-base text-white placeholder:text-white/45 focus:bg-white/[0.07] focus:outline-none transition-colors';

function resolveAvatar(raw?: Record<string, unknown> | AvatarConfig | null): AvatarConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AVATAR };
  return { ...DEFAULT_AVATAR, ...(raw as Partial<AvatarConfig>) };
}

function formatZodIssues(issues: ReadonlyArray<{ message: string }>): string {
  return issues[0]?.message || 'Bitte überprüfe deine Eingaben.';
}

/**
 * Open-Design Konto-, Login-, Registrierungs- und Profil-Dialog (#0B1120/95).
 */
export function AccountAuthModal({
  isOpen,
  onClose,
  onOpenAvatarCustomizer,
  onOpenLeaderboard,
}: AccountAuthModalProps) {
  const headingId = useId();
  const baseId = useId();
  const { user, stats, isGuest } = useAccountSession();
  const localProfile = useUserProfile();

  const [activeTab, setActiveTab] = useState<GuestTab>('login');
  const tabRefs = useRef<Record<GuestTab, HTMLButtonElement | null>>({
    login: null,
    register: null,
    reset: null,
  });

  // Formular-Zustände (Gast)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [registerName, setRegisterName] = useState(localProfile.name);
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  // Formular-Zustände (Konto)
  const [verifyCode, setVerifyCode] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  // Status-Feedback
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setLoginPassword('');
      setRegisterPassword('');
      setResetNewPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setDeletePassword('');
      setShowChangePassword(false);
      setShowDeleteConfirm(false);
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAction(null);
    setRegisterName((prev) => prev || localProfile.name);
  }, [isOpen, localProfile.name]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        if (!busyAction) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose, busyAction]);

  if (!isOpen) return null;

  const isBusy = Boolean(busyAction);
  const displayName = user?.name || localProfile.name;
  const displayAvatar = resolveAvatar(isGuest ? localProfile.avatar : user?.avatar ?? localProfile.avatar);

  const clearFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleTabSwitch = (nextTab: GuestTab) => {
    clearFeedback();
    setActiveTab(nextTab);
    if (nextTab === 'register' && !registerName.trim()) {
      setRegisterName(localProfile.name);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    e.stopPropagation();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % GUEST_TABS.length
        : (idx - 1 + GUEST_TABS.length) % GUEST_TABS.length;
    const target = GUEST_TABS[nextIdx];
    handleTabSwitch(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = LoginAccountSchema.safeParse({
      email: loginEmail,
      password: loginPassword,
    });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('login');
    try {
      const res = await loginAccount(parsed.data);
      setLoginPassword('');
      setSuccessMsg(res.message || 'Erfolgreich angemeldet.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = RegisterAccountSchema.safeParse({
      name: registerName,
      email: registerEmail,
      password: registerPassword,
      avatar: localProfile.avatar,
      acceptPrivacy,
    });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('register');
    try {
      const res = await registerAccount({
        email: parsed.data.email,
        password: parsed.data.password,
        name: parsed.data.name,
        avatar: localProfile.avatar,
        acceptPrivacy: true,
      });
      setRegisterPassword('');
      setSuccessMsg(
        res.message ||
          (res.verificationEmailSent
            ? 'Konto erstellt! Bitte bestätige deinen Code aus der E-Mail.'
            : 'Konto erfolgreich erstellt!')
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registrierung fehlgeschlagen.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = RequestPasswordResetSchema.safeParse({ email: resetEmail });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('reset-request');
    try {
      const res = await requestPasswordReset(parsed.data.email);
      setResetStep('confirm');
      setSuccessMsg(
        res.message ||
          'Falls ein Konto existiert, wurde ein Zurücksetzungs-Code versendet.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Code konnte nicht angefordert werden.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = ConfirmPasswordResetSchema.safeParse({
      token: resetToken,
      newPassword: resetNewPassword,
    });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('reset-confirm');
    try {
      const res = await resetPassword(parsed.data.token, parsed.data.newPassword);
      setResetToken('');
      setResetNewPassword('');
      setResetStep('request');
      setActiveTab('login');
      setSuccessMsg(
        res.message || 'Passwort zurückgesetzt. Du kannst dich jetzt anmelden.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Passwort konnte nicht zurückgesetzt werden.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = VerifyEmailSchema.safeParse({ token: verifyCode });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('verify-email');
    try {
      const res = await verifyEmail(parsed.data.token);
      setVerifyCode('');
      setSuccessMsg(res.message || 'E-Mail-Adresse erfolgreich bestätigt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bestätigung fehlgeschlagen.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResendVerification = async () => {
    clearFeedback();
    setBusyAction('resend-verify');
    try {
      const res = await resendVerification();
      setSuccessMsg(res.message || 'Bestätigungscode erneut gesendet.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erneutes Senden fehlgeschlagen.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = ChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
    });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('change-password');
    try {
      const res = await changePassword(
        parsed.data.currentPassword,
        parsed.data.newPassword
      );
      setCurrentPassword('');
      setNewPassword('');
      setShowChangePassword(false);
      setSuccessMsg(res.message || 'Passwort erfolgreich geändert.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Passwort konnte nicht geändert werden.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const resetTransientForms = () => {
    setLoginEmail('');
    setLoginPassword('');
    setRegisterEmail('');
    setRegisterPassword('');
    setAcceptPrivacy(false);
    setResetEmail('');
    setResetToken('');
    setResetNewPassword('');
    setResetStep('request');
    setVerifyCode('');
    setCurrentPassword('');
    setNewPassword('');
    setDeletePassword('');
    setShowChangePassword(false);
    setShowDeleteConfirm(false);
  };

  const handleLogout = async () => {
    clearFeedback();
    setBusyAction('logout');
    try {
      await logoutAccount();
      resetTransientForms();
      setActiveTab('login');
      setSuccessMsg('Abgemeldet. Du spielst jetzt wieder als Gast.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Abmeldung fehlgeschlagen.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const parsed = DeleteAccountSchema.safeParse({ password: deletePassword });
    if (!parsed.success) {
      setErrorMsg(formatZodIssues(parsed.error.issues));
      return;
    }

    setBusyAction('delete-account');
    try {
      await deleteAccount(parsed.data.password);
      resetTransientForms();
      setActiveTab('login');
      setSuccessMsg('Konto dauerhaft gelöscht.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Konto konnte nicht gelöscht werden.');
    } finally {
      setBusyAction(null);
    }
  };

  const roleLabel = ROLE_LABELS[String(user?.role || 'player').toLowerCase()] || String(user?.role || 'SPIELER').toUpperCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      onClick={() => {
        if (!isBusy) onClose();
      }}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0B1120]/95 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(32px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-3xl flex-col gap-6 sm:gap-7"
      >
        {/* Kopfzeile */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            data-tv-autofocus="true"
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs lg:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <span className="font-arcade text-[11px] sm:text-xs tracking-[0.2em] text-[#FBBF24]/90 uppercase">
            {isGuest ? 'GAST-PROFIL' : 'SPIELERKONTO'}
          </span>
        </div>

        {/* Titel */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="border-b-2 border-[#F59E0B] px-5 pb-1.5">
            <h1
              id={headingId}
              className="font-arcade text-2xl sm:text-3xl tracking-wider text-white uppercase"
            >
              {isGuest ? 'KONTO & ANMELDUNG' : 'MEIN SPIELKONTO'}
            </h1>
          </div>
        </div>

        {/* Globale Statusmeldung */}
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 border-b border-[#FDA4AF]/40 bg-[#E11D48]/15 px-3.5 py-3 rounded-xl text-xs sm:text-sm text-[#FECDD3]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FDA4AF]" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-2.5 border-b border-[#34D399]/40 bg-[#10B981]/15 px-3.5 py-3 rounded-xl text-xs sm:text-sm text-[#A7F3D0]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6EE7B7]" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {isGuest ? (
          /* ═══════════════════════════ GAST-ANSICHT ═══════════════════════════ */
          <div className="flex flex-col gap-6">
            {/* WAI-ARIA Tabs auf einer Zeile */}
            <div
              role="tablist"
              aria-label="Konto-Aktionen"
              className="flex flex-nowrap items-center justify-start sm:justify-center gap-2.5 sm:gap-8 overflow-x-auto no-scrollbar border-b border-white/12 px-2 py-1"
            >
              {GUEST_TABS.map((tab, idx) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`${baseId}-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`${baseId}-panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => handleTabSwitch(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`font-arcade relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap px-1.5 text-xs sm:text-sm tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] rounded-lg ${
                      selected ? 'text-[#FDE68A]' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-[3px] rounded-full bg-[#F59E0B] shadow-[0_0_10px_#F59E0B]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: ANMELDEN */}
            {activeTab === 'login' && (
              <form
                id={`${baseId}-panel-login`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-login`}
                onSubmit={(e) => void handleLoginSubmit(e)}
                noValidate
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${baseId}-login-email`}
                    className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                  >
                    E-MAIL-ADRESSE
                  </label>
                  <input
                    id={`${baseId}-login-email`}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    disabled={isBusy}
                    className={OPEN_INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${baseId}-login-password`}
                    className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                  >
                    PASSWORT
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id={`${baseId}-login-password`}
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Dein Passwort"
                      disabled={isBusy}
                      className={`${OPEN_INPUT_CLASS} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={showLoginPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                      className="absolute right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-white/60 hover:text-white cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <OpenButton type="submit" variant="amber" size="lg" fullWidth disabled={isBusy}>
                    {busyAction === 'login' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>ANMELDEN</span>
                  </OpenButton>
                </div>
              </form>
            )}

            {/* Tab 2: KONTO ERSTELLEN */}
            {activeTab === 'register' && (
              <form
                id={`${baseId}-panel-register`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-register`}
                onSubmit={(e) => void handleRegisterSubmit(e)}
                noValidate
                className="flex flex-col gap-4"
              >
                {/* Hinweis auf Avatar- & Gast-Fortschrittsübernahme */}
                <div className="flex items-center gap-3.5 border-b border-white/12 pb-4">
                  <Avatar config={displayAvatar} size={52} className="shrink-0" />
                  <p className="text-xs sm:text-sm text-[#CBD5E1] leading-snug">
                    Dein aktueller Avatar (<span className="font-semibold text-white">{localProfile.name}</span>) und dein bisheriger Gast-Fortschritt werden direkt in dein Konto übernommen.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${baseId}-register-name`}
                    className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                  >
                    ANZEIGENAME
                  </label>
                  <input
                    id={`${baseId}-register-name`}
                    type="text"
                    maxLength={20}
                    autoComplete="nickname"
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    placeholder="Dein Spielername"
                    disabled={isBusy}
                    className={OPEN_INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${baseId}-register-email`}
                    className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                  >
                    E-MAIL-ADRESSE
                  </label>
                  <input
                    id={`${baseId}-register-email`}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    disabled={isBusy}
                    className={OPEN_INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={`${baseId}-register-password`}
                    className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                  >
                    PASSWORT (MIND. 8 ZEICHEN)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id={`${baseId}-register-password`}
                      type={showRegisterPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      placeholder="Mindestens 8 Zeichen"
                      disabled={isBusy}
                      className={`${OPEN_INPUT_CLASS} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword((prev) => !prev)}
                      aria-label={showRegisterPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                      className="absolute right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-white/60 hover:text-white cursor-pointer"
                    >
                      {showRegisterPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex min-h-[44px] items-center gap-3 py-1.5 text-xs sm:text-sm text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    disabled={isBusy}
                    className="h-5 w-5 shrink-0 accent-[#F59E0B] cursor-pointer"
                  />
                  <span>
                    Ich akzeptiere die Datenschutzhinweise und die Speicherung meines Spielkontos.
                  </span>
                </label>

                <div className="pt-1">
                  <OpenButton type="submit" variant="primary" size="lg" fullWidth disabled={isBusy}>
                    {busyAction === 'register' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>KONTO ERSTELLEN</span>
                  </OpenButton>
                </div>
              </form>
            )}

            {/* Tab 3: PASSWORT VERGESSEN */}
            {activeTab === 'reset' && (
              <div
                id={`${baseId}-panel-reset`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-reset`}
                className="flex flex-col gap-5"
              >
                {resetStep === 'request' ? (
                  <form
                    onSubmit={(e) => void handleResetRequestSubmit(e)}
                    noValidate
                    className="flex flex-col gap-4"
                  >
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`${baseId}-reset-email`}
                        className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                      >
                        E-MAIL-ADRESSE
                      </label>
                      <input
                        id={`${baseId}-reset-email`}
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="name@beispiel.de"
                        disabled={isBusy}
                        className={OPEN_INPUT_CLASS}
                      />
                    </div>

                    <OpenButton type="submit" variant="amber" size="lg" fullWidth disabled={isBusy}>
                      {busyAction === 'reset-request' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>CODE ANFORDERN</span>
                    </OpenButton>

                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setResetStep('confirm');
                      }}
                      className="font-arcade min-h-[44px] text-xs tracking-wider text-[#94A3B8] hover:text-white uppercase cursor-pointer"
                    >
                      ICH HABE BEREITS EINEN CODE
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={(e) => void handleResetConfirmSubmit(e)}
                    noValidate
                    className="flex flex-col gap-4"
                  >
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`${baseId}-reset-token`}
                        className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                      >
                        BESTÄTIGUNGSCODE
                      </label>
                      <input
                        id={`${baseId}-reset-token`}
                        type="text"
                        autoComplete="one-time-code"
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Code aus der E-Mail"
                        disabled={isBusy}
                        className={OPEN_INPUT_CLASS}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor={`${baseId}-reset-password`}
                        className="font-arcade text-xs tracking-wider text-[#CBD5E1] uppercase"
                      >
                        NEUES PASSWORT (MIND. 8 ZEICHEN)
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id={`${baseId}-reset-password`}
                          type={showResetPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="Mindestens 8 Zeichen"
                          disabled={isBusy}
                          className={`${OPEN_INPUT_CLASS} pr-12`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPassword((prev) => !prev)}
                          aria-label={showResetPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                          className="absolute right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-white/60 hover:text-white cursor-pointer"
                        >
                          {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <OpenButton type="submit" variant="primary" size="lg" fullWidth disabled={isBusy}>
                      {busyAction === 'reset-confirm' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>PASSWORT ZURÜCKSETZEN</span>
                    </OpenButton>

                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setResetStep('request');
                      }}
                      className="font-arcade min-h-[44px] text-xs tracking-wider text-[#94A3B8] hover:text-white uppercase cursor-pointer"
                    >
                      NEUEN CODE ANFORDERN
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Sekundär-Button unten für Gäste */}
            {onOpenAvatarCustomizer && (
              <div className="border-t border-white/12 pt-4">
                <OpenButton
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={isBusy}
                  onClick={onOpenAvatarCustomizer}
                >
                  <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>NUR AVATAR &amp; NAME BEARBEITEN</span>
                </OpenButton>
              </div>
            )}
          </div>
        ) : (
          /* ═══════════════════════════ KONTO-ANSICHT ═══════════════════════════ */
          <div className="flex flex-col gap-6">
            {/* Profilkopf direkt im Open-Design */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 border-b border-white/12 pb-5">
              <Avatar config={displayAvatar} size={76} className="shrink-0" />

              <div className="flex flex-1 min-w-0 flex-col items-center sm:items-start gap-2 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h2 className="font-arcade text-xl sm:text-2xl tracking-wide text-white uppercase truncate">
                    {displayName}
                  </h2>
                  {user?.role && user.role !== 'player' && (
                    <span className="font-arcade rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-0.5 text-[10px] tracking-wider text-[#CBD5E1] uppercase">
                      {roleLabel}
                    </span>
                  )}
                </div>

                {user?.email && (
                  <p className="text-sm text-[#94A3B8] break-all">{user.email}</p>
                )}

                {user?.emailVerified ? (
                  <span className="font-arcade inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/35 bg-[#10B981]/15 px-3 py-1 text-[11px] tracking-wider text-[#6EE7B7] uppercase">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>E-MAIL VERIFIZIERT</span>
                  </span>
                ) : (
                  <span className="font-arcade inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-1 text-[11px] tracking-wider text-[#FDE68A] uppercase">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>VERIFIZIERUNG AUSSTEHEND</span>
                  </span>
                )}
              </div>
            </div>

            {/* E-Mail-Verifizierung falls ausstehend */}
            {!user?.emailVerified && (
              <form
                onSubmit={(e) => void handleVerifyEmailSubmit(e)}
                noValidate
                className="flex flex-col gap-3 border-b border-white/12 pb-5"
              >
                <label
                  htmlFor={`${baseId}-verify-code`}
                  className="font-arcade text-xs tracking-wider text-[#FDE68A] uppercase"
                >
                  BESTÄTIGUNGSCODE EINGEBEN
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id={`${baseId}-verify-code`}
                    type="text"
                    autoComplete="one-time-code"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="Code aus der E-Mail"
                    disabled={isBusy}
                    className={`${OPEN_INPUT_CLASS} flex-1`}
                  />
                  <OpenButton
                    type="submit"
                    variant="amber"
                    size="md"
                    disabled={isBusy}
                    className="shrink-0"
                  >
                    {busyAction === 'verify-email' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>BESTÄTIGEN</span>
                  </OpenButton>
                  <OpenButton
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isBusy}
                    onClick={() => void handleResendVerification()}
                    className="shrink-0"
                  >
                    {busyAction === 'resend-verify' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>CODE ERNEUT SENDEN</span>
                  </OpenButton>
                </div>
              </form>
            )}

            {/* Kompakte Statistik-Übersicht im Open-Design */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-white/12 pb-5 text-center sm:text-left">
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SPIELE
                </span>
                <span className="font-arcade text-2xl text-white tabular-nums">
                  {stats.gamesPlayed}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SIEGE
                </span>
                <span className="font-arcade text-2xl text-[#34D399] tabular-nums">
                  {stats.wins}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SIEGQUOTE %
                </span>
                <span className="font-arcade text-2xl text-[#FBBF24] tabular-nums">
                  {stats.winRate}%
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  BESTLEISTUNG
                </span>
                <span className="font-arcade text-2xl text-white tabular-nums">
                  {stats.bestScore}
                </span>
              </div>
            </div>

            {/* Primäre Konto-Aktionen */}
            <div className="flex flex-col sm:flex-row gap-3">
              {onOpenAvatarCustomizer && (
                <OpenButton
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={isBusy}
                  onClick={onOpenAvatarCustomizer}
                >
                  <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>AVATAR &amp; NAME</span>
                </OpenButton>
              )}

              {onOpenLeaderboard && (
                <OpenButton
                  variant="outline-amber"
                  size="md"
                  fullWidth
                  disabled={isBusy}
                  onClick={onOpenLeaderboard}
                >
                  <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>RANGLISTE &amp; STATISTIK</span>
                </OpenButton>
              )}
            </div>

            {/* Ausklappbarer Bereich: Passwort ändern */}
            <div className="border-t border-white/12 pt-4 flex flex-col gap-3">
              <button
                type="button"
                aria-expanded={showChangePassword}
                onClick={() => {
                  clearFeedback();
                  setShowChangePassword((prev) => !prev);
                }}
                className="font-arcade flex min-h-[44px] w-full items-center justify-between gap-2 text-xs sm:text-sm tracking-wider text-[#CBD5E1] hover:text-white uppercase cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span>PASSWORT ÄNDERN</span>
                </span>
                {showChangePassword ? (
                  <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>

              {showChangePassword && (
                <form
                  onSubmit={(e) => void handleChangePasswordSubmit(e)}
                  noValidate
                  className="flex flex-col gap-3 pt-1"
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`${baseId}-pw-current`}
                      className="font-arcade text-xs tracking-wider text-[#94A3B8] uppercase"
                    >
                      AKTUELLES PASSWORT
                    </label>
                    <input
                      id={`${baseId}-pw-current`}
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Aktuelles Passwort"
                      disabled={isBusy}
                      className={OPEN_INPUT_CLASS}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor={`${baseId}-pw-new`}
                      className="font-arcade text-xs tracking-wider text-[#94A3B8] uppercase"
                    >
                      NEUES PASSWORT (MIND. 8 ZEICHEN)
                    </label>
                    <input
                      id={`${baseId}-pw-new`}
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mindestens 8 Zeichen"
                      disabled={isBusy}
                      className={OPEN_INPUT_CLASS}
                    />
                  </div>

                  <OpenButton type="submit" variant="primary" size="md" disabled={isBusy}>
                    {busyAction === 'change-password' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>PASSWORT SPEICHERN</span>
                  </OpenButton>
                </form>
              )}
            </div>

            {/* Abmelden & 2-Schritt Konto löschen */}
            <div className="flex flex-col gap-3 border-t border-white/12 pt-4">
              <OpenButton
                variant="secondary"
                size="md"
                fullWidth
                disabled={isBusy}
                onClick={() => void handleLogout()}
              >
                {busyAction === 'logout' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>ABMELDEN</span>
              </OpenButton>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    clearFeedback();
                    setShowDeleteConfirm(true);
                  }}
                  className="font-arcade inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#FDA4AF]/25 bg-transparent px-4 text-xs tracking-wider text-[#FDA4AF] hover:bg-[#E11D48]/15 uppercase transition-colors cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>KONTO LÖSCHEN</span>
                </button>
              ) : (
                <form
                  onSubmit={(e) => void handleDeleteAccount(e)}
                  noValidate
                  className="flex flex-col gap-3 border-t border-[#FDA4AF]/30 pt-4"
                >
                  <p className="text-xs sm:text-sm text-[#FECDD3] leading-snug">
                    Achtung: Alle Kontodaten und verknüpften Statistiken werden unwiderruflich gelöscht. Bitte bestätige mit deinem Passwort.
                  </p>

                  <input
                    id={`${baseId}-delete-pw`}
                    type="password"
                    autoComplete="current-password"
                    aria-label="Passwort zur Löschbestätigung"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Passwort eingeben"
                    disabled={isBusy}
                    className={OPEN_INPUT_CLASS}
                  />

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <OpenButton
                      type="button"
                      variant="secondary"
                      size="md"
                      fullWidth
                      disabled={isBusy}
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeletePassword('');
                      }}
                    >
                      ABBRECHEN
                    </OpenButton>
                    <OpenButton
                      type="submit"
                      variant="rose"
                      size="md"
                      fullWidth
                      disabled={isBusy}
                    >
                      {busyAction === 'delete-account' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>ENDGÜLTIG LÖSCHEN</span>
                    </OpenButton>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AccountAuthModal;
