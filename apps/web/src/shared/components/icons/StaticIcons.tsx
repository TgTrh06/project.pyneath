import type { ComponentType } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Command,
  CornerUpLeft,
  Flame,
  FolderKanban,
  GitFork,
  Home,
  Keyboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Undo2,
  Upload,
  User,
  X,
  type LucideProps,
} from 'lucide-react';

export type StaticIconName =
  | 'home'
  | 'return'
  | 'projects'
  | 'dag'
  | 'planner'
  | 'habits'
  | 'assistant'
  | 'dashboard'
  | 'settings'
  | 'menu'
  | 'account'
  | 'logout'
  | 'play'
  | 'upload'
  | 'check'
  | 'undo'
  | 'sparkle'
  | 'clock'
  | 'shield'
  | 'arrowRight'
  | 'search'
  | 'command'
  | 'panelLeftClose'
  | 'panelLeftOpen'
  | 'keyboard'
  | 'flame'
  | 'sun'
  | 'moon'
  | 'palette'
  | 'focus'
  | 'pause'
  | 'x'
  | 'chevronRight'
  | 'plus'
  | 'layers';

const ICON_MAP: Record<StaticIconName, ComponentType<LucideProps>> = {
  home: Home,
  return: CornerUpLeft,
  projects: FolderKanban,
  dag: GitFork,
  planner: CalendarDays,
  habits: CheckCircle2,
  assistant: Bot,
  dashboard: BarChart3,
  settings: SlidersHorizontal,
  menu: Menu,
  account: User,
  logout: LogOut,
  play: Play,
  upload: Upload,
  check: Check,
  undo: Undo2,
  sparkle: Sparkles,
  clock: Clock,
  shield: ShieldCheck,
  arrowRight: ArrowRight,
  search: Search,
  command: Command,
  panelLeftClose: PanelLeftClose,
  panelLeftOpen: PanelLeftOpen,
  keyboard: Keyboard,
  flame: Flame,
  sun: Sun,
  moon: Moon,
  palette: Palette,
  focus: Target,
  pause: Pause,
  x: X,
  chevronRight: ChevronRight,
  plus: Plus,
  layers: Layers,
};

export function StaticIcon({
  name,
  size = 20,
  strokeWidth = 1.75,
  ...rest
}: { name: StaticIconName; size?: number; strokeWidth?: number } & Omit<
  LucideProps,
  'size' | 'strokeWidth'
>) {
  const Icon = ICON_MAP[name];
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" {...rest} />;
}
