// Single icon entry point. Maps stable semantic names to lucide-react-native components so
// the rest of the app never imports lucide directly and never hardcodes a glyph choice.
// lucide icons take `color`/`fill` props (not classNames); color defaults to theme ink.

import {
  Book,
  BookMarked,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Circle,
  CircleCheck,
  CirclePlus,
  CircleX,
  Download,
  Flashlight,
  FlashlightOff,
  GripVertical,
  Image as ImageIcon,
  Info,
  Library,
  ListChecks,
  type LucideIcon,
  PenLine,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Star,
  Trash2,
  UploadCloud,
  User,
  X,
  Zap,
} from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { type ColorValue } from 'react-native';

import { inkFor } from '@/constants/theme';

const MAP = {
  tabLibrary: Library,
  tabShelves: BookMarked,
  tabSettings: Settings,
  shelves: BookMarked,
  bookmark: Bookmark,
  author: User,
  book: Book,
  bookOpen: BookOpen,
  search: Search,
  clear: CircleX,
  add: Plus,
  addCircle: CirclePlus,
  quickAdd: Zap,
  export: Download,
  import: UploadCloud,
  reseed: RefreshCw,
  delete: Trash2,
  check: CircleCheck,
  circle: Circle,
  close: X,
  range: ListChecks,
  download: Download,
  back: ChevronLeft,
  info: Info,
  image: ImageIcon,
  star: Star,
  scan: ScanBarcode,
  manual: PenLine,
  camera: Camera,
  flashlight: Flashlight,
  flashOff: FlashlightOff,
  edit: SquarePen,
  enrich: Sparkles,
  filter: SlidersHorizontal,
  save: Check,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  expandAll: ChevronsUpDown,
  collapseAll: ChevronsDownUp,
  dragHandle: GripVertical,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof MAP;

interface Props {
  name: IconName;
  size?: number;
  /** Stroke (and, with `fill`, the body) color. Defaults to theme ink for the scheme.
   *  Accepts ColorValue so navigation-supplied tab colors pass through. */
  color?: ColorValue;
  /** Fill color — lucide icons are unfilled by default. Used for the filled star. */
  fill?: ColorValue;
  strokeWidth?: number;
}

export function Icon({ name, size = 22, color, fill = 'none', strokeWidth = 2 }: Props) {
  const dark = useColorScheme().colorScheme === 'dark';
  const Glyph = MAP[name];
  return <Glyph size={size} color={(color ?? inkFor(dark)) as string} fill={fill} strokeWidth={strokeWidth} />;
}
