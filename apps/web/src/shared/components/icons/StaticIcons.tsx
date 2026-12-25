import type { ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Command,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Flame,
  FolderKanban,
  GitCompareArrows,
  GitFork,
  Home,
  Keyboard,
  Layers,
  Lock,
  LogOut,
  Mail,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Undo2,
  Upload,
  User,
  Users,
  X,
  ZoomIn,
  ZoomOut,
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
  | 'guide'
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
  | 'shieldAlert'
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
  | 'layers'
  | 'fileText'
  | 'fileCheck'
  | 'alertTriangle'
  | 'building'
  | 'receipt'
  | 'scan'
  | 'zoomIn'
  | 'zoomOut'
  | 'download'
  | 'copy'
  | 'lock'
  | 'refresh'
  | 'mail'
  | 'send'
  | 'externalLink'
  | 'gitCompare'
  | 'users'
  | 'printer';

const ICON_MAP: Record<StaticIconName, ComponentType<LucideProps>> = {
  home: Home,
  return: CornerUpLeft,
  projects: FolderKanban,
  dag: GitFork,
  planner: CalendarDays,
  habits: CheckCircle2,
  assistant: Bot,
  dashboard: BarChart3,
  guide: BookOpen,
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
  shieldAlert: ShieldAlert,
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
  fileText: FileText,
  fileCheck: FileCheck2,
  alertTriangle: AlertTriangle,
  building: Building2,
  receipt: ReceiptText,
  scan: ScanLine,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
  download: Download,
  copy: Copy,
  lock: Lock,
  refresh: RefreshCw,
  mail: Mail,
  send: Send,
  externalLink: ExternalLink,
  gitCompare: GitCompareArrows,
  users: Users,
  printer: Printer,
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
