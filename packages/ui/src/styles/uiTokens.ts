/**
 * ProjektBox Open-Design Konsolen-Tokens:
 * Ruhiges Obsidian-Studio-Design (#0B1120 / #111A2E) mit feinen 1px-Haarlinien,
 * abgerundeten Konsolen-Geometrien (rounded-xl / rounded-2xl) und klaren Spiel-Akzenten.
 */
import { GAMES, type Tone } from '../data/games';

export interface GameThemeTokens {
  tone: Tone;
  primaryBtn: string;
  secondaryAccentBtn: string;
  switchOn: string;
  focusRing: string;
  activeSurface: string;
  badgePill: string;
  infoBox: string;
  accentText: string;
  accentTextSoft: string;
  accentIcon: string;
  secondaryAccentText: string;
  codeGradient: string;
  copyHover: string;
  softRing: string;
  turnPill: string;
  ambientTop: string;
  ambientBottom: string;
  canvasRing: string;
  tvCanvasRing: string;
  slotActive: string;
  slotBar: string;
  brushActive: string;
  keyActive: string;
  progressGradient: string;
  duelPlayerOneCard: string;
  duelPlayerTwoCard: string;
  duelBadgeOne: string;
  duelBadgeTwo: string;
  actionOrb: string;
  hoverRing: string;
}

const STUDIO_THEME_BASE: Omit<GameThemeTokens, 'tone'> = {
  primaryBtn:
    'font-arcade uppercase tracking-wider rounded-xl bg-[#10B981] hover:bg-[#059669] text-white border border-[#6EE7B7]/35 shadow-sm transition-colors cursor-pointer',
  secondaryAccentBtn:
    'font-arcade uppercase tracking-wider rounded-xl bg-white/[0.06] hover:bg-white/12 text-white border border-white/15 transition-colors cursor-pointer',
  switchOn: 'bg-[#F59E0B] border border-[#FBBF24]',
  focusRing: 'focus:ring-2 focus:ring-[#F59E0B]/60',
  activeSurface: 'rounded-xl bg-white/[0.08] border border-white/20',
  badgePill:
    'font-arcade uppercase tracking-wider rounded-full bg-white/[0.08] text-white border border-white/15',
  infoBox:
    'rounded-xl bg-white/[0.05] text-slate-100 border border-white/15',
  accentText: 'text-white',
  accentTextSoft: 'text-slate-300',
  accentIcon: 'text-[#FBBF24]',
  secondaryAccentText: 'text-slate-200',
  codeGradient: 'from-[#0B1120] via-[#111A2E] to-[#1E293B]',
  copyHover: 'group-hover:bg-[#10B981]',
  softRing: 'border border-white/15',
  turnPill:
    'font-arcade uppercase tracking-wider rounded-full bg-[#10B981]/20 text-[#A7F3D0] border border-[#34D399]/35',
  ambientTop: 'bg-[#F59E0B]/12',
  ambientBottom: 'bg-[#38BDF8]/10',
  canvasRing: 'rounded-2xl border border-white/15 shadow-[0_12px_32px_rgba(2,6,23,0.5)]',
  tvCanvasRing:
    'rounded-2xl border border-white/15 shadow-[0_16px_40px_rgba(2,6,23,0.55)]',
  slotActive:
    'rounded-xl bg-[#10B981] text-white border border-[#6EE7B7]/40 shadow-sm scale-105',
  slotBar: 'bg-[#F59E0B]',
  brushActive: 'rounded-xl bg-[#1E293B] text-white border border-white/25',
  keyActive: 'active:bg-[#10B981]',
  progressGradient: 'from-[#34D399] via-[#10B981] to-[#059669]',
  duelPlayerOneCard:
    'rounded-2xl bg-[#0C1D33]/90 border border-[#38BDF8]/40 shadow-[0_8px_24px_rgba(2,6,23,0.4)] scale-[1.02]',
  duelPlayerTwoCard:
    'rounded-2xl bg-[#1E160A]/90 border border-[#F59E0B]/40 shadow-[0_8px_24px_rgba(2,6,23,0.4)] scale-[1.02]',
  duelBadgeOne: 'rounded-full bg-[#0284C7] border border-[#38BDF8]/40',
  duelBadgeTwo: 'rounded-full bg-[#D97706] border border-[#FBBF24]/40',
  actionOrb:
    'font-arcade uppercase rounded-full bg-[#10B981] hover:bg-[#059669] text-white border border-[#6EE7B7]/40 shadow-[0_8px_24px_rgba(16,185,129,0.28)] cursor-pointer transition-transform hover:scale-105',
  hoverRing: 'hover:border-white/30',
};

export const GAME_THEMES: Record<Tone, GameThemeTokens> = {
  sunset: {
    ...STUDIO_THEME_BASE,
    tone: 'sunset',
    primaryBtn:
      'font-arcade uppercase tracking-wider rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white border border-[#FDBA74]/35 shadow-sm transition-colors cursor-pointer',
    turnPill:
      'font-arcade uppercase tracking-wider rounded-full bg-[#EA580C]/25 text-[#FED7AA] border border-[#FB923C]/40',
    brushActive: 'rounded-xl bg-[#EA580C] text-white border border-[#FDBA74]/40',
    keyActive: 'active:bg-[#EA580C]',
    actionOrb:
      'font-arcade uppercase rounded-full bg-[#EA580C] hover:bg-[#F97316] text-white border border-[#FDBA74]/40 shadow-[0_8px_24px_rgba(234,88,12,0.28)] cursor-pointer transition-transform hover:scale-105',
  },
  indigo: {
    ...STUDIO_THEME_BASE,
    tone: 'indigo',
    primaryBtn:
      'font-arcade uppercase tracking-wider rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white border border-[#C4B5FD]/35 shadow-sm transition-colors cursor-pointer',
    turnPill:
      'font-arcade uppercase tracking-wider rounded-full bg-[#7C3AED]/25 text-[#DDD6FE] border border-[#A78BFA]/40',
    brushActive: 'rounded-xl bg-[#7C3AED] text-white border border-[#C4B5FD]/40',
    keyActive: 'active:bg-[#7C3AED]',
    actionOrb:
      'font-arcade uppercase rounded-full bg-[#7C3AED] hover:bg-[#8B5CF6] text-white border border-[#C4B5FD]/40 shadow-[0_8px_24px_rgba(124,58,237,0.28)] cursor-pointer transition-transform hover:scale-105',
  },
  emerald: {
    ...STUDIO_THEME_BASE,
    tone: 'emerald',
  },
  ocean: {
    ...STUDIO_THEME_BASE,
    tone: 'ocean',
    primaryBtn:
      'font-arcade uppercase tracking-wider rounded-xl bg-[#0284C7] hover:bg-[#0EA5E9] text-white border border-[#7DD3FC]/35 shadow-sm transition-colors cursor-pointer',
    turnPill:
      'font-arcade uppercase tracking-wider rounded-full bg-[#0284C7]/25 text-[#BAE6FD] border border-[#38BDF8]/40',
    actionOrb:
      'font-arcade uppercase rounded-full bg-[#0284C7] hover:bg-[#0EA5E9] text-white border border-[#7DD3FC]/40 shadow-[0_8px_24px_rgba(2,132,199,0.28)] cursor-pointer transition-transform hover:scale-105',
  },
};

export function getGameTheme(gameId?: string): GameThemeTokens {
  const tone = GAMES.find((g) => g.id === gameId)?.tone ?? 'ocean';
  return GAME_THEMES[tone];
}

// Horizontale Innenabstände identisch zu `.app-shell`
export const SHELL_CONTAINER = 'w-full max-w-7xl mx-auto';
export const SHELL_PADDING_X = 'app-shell-x';

// Kopfzeile innerhalb `.app-shell`
export const HEADER_ROW = 'flex shrink-0 items-center justify-between gap-2 pb-2 sm:pb-3 landscape:pb-1.5';

// Navigation / Zurück-Button im ruhigen Konsolen-Stil
export const HEADER_BACK_BTN =
  'font-arcade uppercase tracking-wider inline-flex min-h-[44px] h-10 sm:h-11 landscape:min-h-[38px] landscape:h-9.5 items-center justify-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/12 px-4 sm:px-5 text-xs sm:text-sm text-white/90 hover:text-white border border-white/15 transition-colors active:scale-[0.98] cursor-pointer shrink-0';

// Einheitliche Header-Badges rechts
export const HEADER_BADGE_PILL =
  'font-arcade uppercase tracking-wider inline-flex h-10 landscape:h-8 items-center justify-center gap-1.5 rounded-full bg-white/[0.06] text-white/95 border border-white/15 px-3.5 text-xs sm:text-sm';

// Inhalts-Bühnen innerhalb <main>
export const STAGE_TWO_COL = 'my-auto mx-auto flex w-full max-w-5xl flex-1 items-center justify-center py-2 sm:py-4 landscape:py-1';
export const STAGE_SINGLE_COL = 'my-auto mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-2 sm:py-4 landscape:py-1';

// Einheitliche Obsidian-Studio-Oberfläche & Unter-Elemente (ohne Kästen in Kästen)
export const SURFACE_CARD =
  'relative rounded-2xl bg-[#111A2E]/90 text-white p-5 sm:p-7 landscape:p-4 sm:landscape:p-5 border border-white/15 backdrop-blur-md shadow-[0_16px_40px_rgba(2,6,23,0.45)]';
export const SURFACE_ITEM_ROW =
  'rounded-xl bg-white/[0.04] text-white p-3.5 border border-white/12';
export const INFO_PILL =
  'font-arcade uppercase tracking-wider inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 py-1.5 text-xs text-white/95 border border-white/15';
export const STATUS_PILL_SUCCESS =
  'font-arcade uppercase tracking-wider rounded-full px-3 py-1 text-xs bg-[#10B981]/20 text-[#A7F3D0] border border-[#34D399]/35';
export const STATUS_PILL_NEUTRAL =
  'font-arcade uppercase tracking-wider rounded-full px-3 py-1 text-xs bg-white/[0.07] text-slate-200 border border-white/15';

// ─── KONSOLEN BUTTON-SYSTEM ─────

export const BTN_PRIMARY_BASE =
  'font-arcade uppercase tracking-wider flex min-h-[44px] h-11 sm:h-12 landscape:min-h-[40px] landscape:h-10 w-full items-center justify-center gap-2.5 rounded-xl px-6 text-sm sm:text-base transition-all duration-150 active:scale-[0.98]';
export const BTN_PRIMARY_ENABLED =
  'bg-[#10B981] hover:bg-[#059669] text-white border border-[#6EE7B7]/35 shadow-sm cursor-pointer';
export const BTN_PRIMARY_DISABLED =
  'bg-white/[0.06] text-white/40 border border-white/10 cursor-not-allowed shadow-none';

export const BTN_SECONDARY_BASE =
  'font-arcade uppercase tracking-wider flex min-h-[44px] h-11 sm:h-12 landscape:min-h-[40px] landscape:h-10 w-full items-center justify-center gap-2.5 rounded-xl px-5 text-sm sm:text-base transition-all duration-150 active:scale-[0.98] cursor-pointer';
export const BTN_SECONDARY_NEUTRAL =
  'bg-white/[0.06] hover:bg-white/12 text-white/90 hover:text-white border border-white/15';
export const BTN_SECONDARY_ACCENT =
  'bg-[#F59E0B] hover:bg-[#D97706] text-[#0B1120] border border-[#FDE68A]/40 shadow-sm';

export const BTN_SUCCESS_READY =
  'bg-[#10B981] hover:bg-[#059669] text-white border border-[#6EE7B7]/35 shadow-sm';
export const BTN_SUCCESS_CONFIRMED =
  'bg-[#F59E0B] hover:bg-[#D97706] text-[#0B1120] border border-[#FDE68A]/40 shadow-sm';

export const SEGMENT_CONTAINER =
  'grid gap-1.5 p-1 rounded-xl bg-white/[0.05] border border-white/15';
export const SEGMENT_TAB_BASE =
  'font-arcade uppercase tracking-wider rounded-lg min-h-[40px] py-2 px-3 text-center text-xs sm:text-sm transition-colors cursor-pointer';
export const SEGMENT_TAB_ACTIVE =
  'bg-[#F59E0B] text-[#0B1120] border border-[#FDE68A]/40 shadow-sm';
export const SEGMENT_TAB_INACTIVE =
  'bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent';

export const SWITCH_TRACK_ON =
  'bg-[#F59E0B] border border-[#FBBF24]';
export const SWITCH_TRACK_OFF =
  'bg-white/10 border border-white/20';

export interface GameWorldStageTheme {
  bgGradient: string;
  glowPrimary: string;
  glowSecondary: string;
  hudBadgeBg: string;
  hudBadgeBorder: string;
  hudBadgeText: string;
  worldLabel: string;
}

const GAME_WORLD_STAGES: Record<string, GameWorldStageTheme> = {
  'draw-and-guess': {
    bgGradient: 'from-[#1F102B] via-[#2E1740] to-[#13091C]',
    glowPrimary: 'bg-[#EC4899]/20',
    glowSecondary: 'bg-[#F59E0B]/15',
    hudBadgeBg: 'bg-[#831843]/90',
    hudBadgeBorder: 'border-[#F472B6]',
    hudBadgeText: 'text-[#FBCFE8]',
    worldLabel: 'ATELIER LIVE STUDIO',
  },
  'stadt-land-fluss': {
    bgGradient: 'from-[#0F172A] via-[#0B2942] to-[#081C2E]',
    glowPrimary: 'bg-[#06B6D4]/20',
    glowSecondary: 'bg-[#F59E0B]/15',
    hudBadgeBg: 'bg-[#164E63]/90',
    hudBadgeBorder: 'border-[#22D3EE]',
    hudBadgeText: 'text-[#CFFAFE]',
    worldLabel: 'WORT-ARENA LIVE',
  },
  roulette: {
    bgGradient: 'from-[#022C22] via-[#064E3B] to-[#0F172A]',
    glowPrimary: 'bg-[#10B981]/25',
    glowSecondary: 'bg-[#F59E0B]/20',
    hudBadgeBg: 'bg-[#064E3B]/90',
    hudBadgeBorder: 'border-[#34D399]',
    hudBadgeText: 'text-[#A7F3D0]',
    worldLabel: 'GRAND CASINO TISCH',
  },
  'texas-holdem': {
    bgGradient: 'from-[#0F172A] via-[#064E3B] to-[#022C22]',
    glowPrimary: 'bg-[#F59E0B]/20',
    glowSecondary: 'bg-[#10B981]/20',
    hudBadgeBg: 'bg-[#78350F]/90',
    hudBadgeBorder: 'border-[#FBBF24]',
    hudBadgeText: 'text-[#FDE68A]',
    worldLabel: "NO-LIMIT TEXAS HOLD'EM",
  },
};

export function getGameWorldStage(gameId?: string): GameWorldStageTheme {
  if (gameId && GAME_WORLD_STAGES[gameId]) {
    return GAME_WORLD_STAGES[gameId];
  }
  return GAME_WORLD_STAGES['draw-and-guess'];
}
