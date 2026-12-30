import { AtSign, AudioLines, Box, BookOpenCheck, Brain, CalendarClock, Clapperboard, Cpu, Gauge, GraduationCap, Grid3x3, KeyRound, LayoutTemplate, ListVideo, Palette, Presentation, Puzzle, Radar, ScanEye, Send, SquarePen, UsersRound, type LucideIcon } from 'lucide-react'
import type { CommandIcon } from '@shared/chatCommands'

/** Los iconos de la lista del «/»: de línea, como el resto de la app (sin emojis ni animaciones). */
const COMMAND_ICONS: Record<CommandIcon, LucideIcon> = {
  video: Clapperboard,
  series: ListVideo,
  learn: GraduationCap,
  publish: Send,
  routine: CalendarClock,
  direct: AtSign,
  memory: Brain,
  model: Cpu,
  usage: Gauge,
  new: SquarePen,
  template: LayoutTemplate,
  mod: Puzzle,
  sprite: Grid3x3,
  radar: Radar,
  council: UsersRound,
  secret: KeyRound,
  slides: Presentation,
  watch: ScanEye,
  design: Palette,
  manual: BookOpenCheck,
  sound: AudioLines,
  print3d: Box
}

export function CommandGlyph({ icon }: { icon: CommandIcon }) {
  const Icon = COMMAND_ICONS[icon]
  return <Icon size={15} strokeWidth={1.75} />
}

