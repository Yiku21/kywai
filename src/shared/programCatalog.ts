// Los programas que kywai sabe instalar en el equipo del usuario y usar después para sus tareas (vídeo, imagen, 3D,
// sonido, voz, documentos…). Cada uno se instala con su paquete oficial del gestor de programas de confianza de cada
// sistema: winget en Windows, Homebrew en el Mac y Flathub (o el de la distribución) en Linux. Si un programa no tiene
// paquete para un sistema, en ese sistema solo se enseña su web: no es una regla de «no sirve», es que no hay instalador
// de confianza. Fuera de esta lista, kywai puede proponer cualquier paquete de esos mismos gestores («winget:Id»,
// «cask:nombre», «brew:nombre», «flatpak:id»): el equipo comprueba que exista antes de instalar nada.
//
// Aquí está lo puro (la lista, buscar y validar); instalarlo y mirar qué hay está en main/programs.ts.

export type ProgramTask = 'video' | 'imagen' | '3d' | 'sonido' | 'voz' | 'ia' | 'documentos' | 'codigo' | 'captura'

export interface CatalogProgram {
  id: string
  name: string
  /** Para qué sirve (en español: es para quien coordina, que lo cuenta en el idioma del usuario). */
  what: string
  tasks: ProgramTask[]
  /** Su web oficial. */
  url: string
  /** Lo que ocupa más o menos al instalarlo (MB). */
  sizeMB: number
  /** Gratis y de código abierto (o gratis sin más). Los de pago con prueba lo dicen en `what`. */
  free: boolean
  /** Windows: id de winget. */
  winget?: string
  /** Mac: Homebrew cask (aplicación con ventana) o fórmula (programa de terminal). */
  cask?: string
  brew?: string
  /** Linux: id de Flathub y, si no hay, el paquete de la distribución (apt/dnf/pacman con el mismo nombre). */
  flatpak?: string
  linux?: string
  /** Lo instala kywai con su propio instalador (los motores locales y el estudio de vídeo). */
  kywai?: 'ollama' | 'lmstudio'
  /** Cómo se sabe que ya está: órdenes en el PATH y apps del Mac («Blender.app»). */
  bins?: string[]
  macApp?: string
}

/** Las tareas tal y como se enseñan. */
export const PROGRAM_TASK_LABEL: Record<ProgramTask, string> = {
  video: 'Vídeo',
  imagen: 'Imagen',
  '3d': '3D',
  sonido: 'Sonido',
  voz: 'Voz',
  ia: 'Modelos de IA',
  documentos: 'Documentos',
  codigo: 'Código y datos',
  captura: 'Grabar pantalla'
}

export const PROGRAM_CATALOG: readonly CatalogProgram[] = [
  // ---------- Vídeo ----------
  { id: 'ffmpeg', name: 'FFmpeg', what: 'Montar, convertir y comprimir vídeo y audio', tasks: ['video', 'sonido'], url: 'https://ffmpeg.org', sizeMB: 120, free: true, winget: 'Gyan.FFmpeg', brew: 'ffmpeg', linux: 'ffmpeg', bins: ['ffmpeg'] },
  { id: 'handbrake', name: 'HandBrake', what: 'Comprimir y convertir vídeos', tasks: ['video'], url: 'https://handbrake.fr', sizeMB: 80, free: true, winget: 'HandBrake.HandBrake', cask: 'handbrake-app', flatpak: 'fr.handbrake.ghb', macApp: 'HandBrake.app' },
  { id: 'kdenlive', name: 'Kdenlive', what: 'Editar vídeo con línea de tiempo', tasks: ['video'], url: 'https://kdenlive.org', sizeMB: 400, free: true, winget: 'KDE.Kdenlive', cask: 'kdenlive', flatpak: 'org.kde.kdenlive', macApp: 'kdenlive.app', bins: ['kdenlive'] },
  { id: 'shotcut', name: 'Shotcut', what: 'Editar vídeo sencillo y rápido', tasks: ['video'], url: 'https://shotcut.org', sizeMB: 300, free: true, winget: 'Meltytech.Shotcut', cask: 'shotcut', flatpak: 'org.shotcut.Shotcut', macApp: 'Shotcut.app' },
  { id: 'openshot', name: 'OpenShot', what: 'Editar vídeo para empezar', tasks: ['video'], url: 'https://www.openshot.org', sizeMB: 300, free: true, winget: 'OpenShot.OpenShot', cask: 'openshot-video-editor', flatpak: 'org.openshot.OpenShot', macApp: 'OpenShot Video Editor.app' },
  { id: 'losslesscut', name: 'LosslessCut', what: 'Cortar vídeos largos al momento sin perder calidad', tasks: ['video'], url: 'https://github.com/mifi/lossless-cut', sizeMB: 250, free: true, winget: 'mifi.losslesscut', cask: 'losslesscut', flatpak: 'no.mifi.losslesscut', macApp: 'LosslessCut.app' },
  { id: 'vlc', name: 'VLC', what: 'Ver cualquier vídeo o audio', tasks: ['video', 'sonido'], url: 'https://www.videolan.org', sizeMB: 150, free: true, winget: 'VideoLAN.VLC', cask: 'vlc', flatpak: 'org.videolan.VLC', macApp: 'VLC.app', bins: ['vlc'] },
  { id: 'mkvtoolnix', name: 'MKVToolNix', what: 'Juntar pistas, subtítulos e idiomas en un vídeo', tasks: ['video'], url: 'https://mkvtoolnix.download', sizeMB: 100, free: true, winget: 'MoritzBunkus.MKVToolNix', cask: 'mkvtoolnix', flatpak: 'org.bunkus.mkvtoolnix-gui', bins: ['mkvmerge'] },
  { id: 'yt-dlp', name: 'yt-dlp', what: 'Bajar vídeos y audios de webs para usarlos como referencia', tasks: ['video', 'sonido'], url: 'https://github.com/yt-dlp/yt-dlp', sizeMB: 30, free: true, winget: 'yt-dlp.yt-dlp', brew: 'yt-dlp', linux: 'yt-dlp', bins: ['yt-dlp'] },
  { id: 'synfig', name: 'Synfig Studio', what: 'Animación 2D por fotogramas clave', tasks: ['video', 'imagen'], url: 'https://www.synfig.org', sizeMB: 300, free: true, cask: 'synfigstudio', flatpak: 'org.synfig.SynfigStudio', macApp: 'SynfigStudio.app' },
  { id: 'pencil2d', name: 'Pencil2D', what: 'Animación 2D dibujada a mano', tasks: ['video', 'imagen'], url: 'https://www.pencil2d.org', sizeMB: 100, free: true, winget: 'Pencil2D.Pencil2D', cask: 'pencil2d', flatpak: 'org.pencil2d.Pencil2D', macApp: 'Pencil2D.app' },
  // ---------- Imagen ----------
  { id: 'krita', name: 'Krita', what: 'Pintar e ilustrar', tasks: ['imagen'], url: 'https://krita.org', sizeMB: 500, free: true, winget: 'KDE.Krita', cask: 'krita', flatpak: 'org.kde.krita', macApp: 'krita.app', bins: ['krita'] },
  { id: 'gimp', name: 'GIMP', what: 'Retocar fotos e imágenes', tasks: ['imagen'], url: 'https://www.gimp.org', sizeMB: 400, free: true, winget: 'GIMP.GIMP', cask: 'gimp', flatpak: 'org.gimp.GIMP', macApp: 'GIMP.app', bins: ['gimp'] },
  { id: 'inkscape', name: 'Inkscape', what: 'Dibujo vectorial, logotipos e iconos', tasks: ['imagen'], url: 'https://inkscape.org', sizeMB: 400, free: true, winget: 'Inkscape.Inkscape', cask: 'inkscape', flatpak: 'org.inkscape.Inkscape', macApp: 'Inkscape.app', bins: ['inkscape'] },
  { id: 'imagemagick', name: 'ImageMagick', what: 'Convertir, recortar y retocar muchas imágenes a la vez', tasks: ['imagen'], url: 'https://imagemagick.org', sizeMB: 60, free: true, winget: 'ImageMagick.ImageMagick', brew: 'imagemagick', linux: 'imagemagick', bins: ['magick', 'convert'] },
  { id: 'darktable', name: 'darktable', what: 'Revelar fotos RAW', tasks: ['imagen'], url: 'https://www.darktable.org', sizeMB: 300, free: true, winget: 'darktable.darktable', cask: 'darktable', flatpak: 'org.darktable.Darktable', macApp: 'darktable.app', bins: ['darktable'] },
  { id: 'rawtherapee', name: 'RawTherapee', what: 'Revelar fotos RAW', tasks: ['imagen'], url: 'https://www.rawtherapee.com', sizeMB: 300, free: true, cask: 'rawtherapee', flatpak: 'com.rawtherapee.RawTherapee', macApp: 'RawTherapee.app' },
  { id: 'scribus', name: 'Scribus', what: 'Maquetar revistas, carteles y folletos', tasks: ['imagen', 'documentos'], url: 'https://www.scribus.net', sizeMB: 300, free: true, winget: 'Scribus.Scribus', cask: 'scribus', flatpak: 'net.scribus.Scribus', macApp: 'Scribus.app' },
  { id: 'exiftool', name: 'ExifTool', what: 'Leer y limpiar los datos ocultos de fotos y vídeos', tasks: ['imagen', 'video'], url: 'https://exiftool.org', sizeMB: 20, free: true, winget: 'OliverBetz.ExifTool', brew: 'exiftool', linux: 'libimage-exiftool-perl', bins: ['exiftool'] },
  { id: 'paintdotnet', name: 'Paint.NET', what: 'Retocar imágenes de forma sencilla', tasks: ['imagen'], url: 'https://www.getpaint.net', sizeMB: 100, free: true, winget: 'dotPDN.PaintDotNet' },
  // ---------- 3D ----------
  { id: 'blender', name: 'Blender', what: 'Escenas, personajes y vídeos en 3D', tasks: ['3d', 'video'], url: 'https://www.blender.org', sizeMB: 400, free: true, winget: 'BlenderFoundation.Blender', cask: 'blender', flatpak: 'org.blender.Blender', macApp: 'Blender.app', bins: ['blender'] },
  { id: 'freecad', name: 'FreeCAD', what: 'Diseñar piezas en 3D con medidas', tasks: ['3d'], url: 'https://www.freecad.org', sizeMB: 800, free: true, winget: 'FreeCAD.FreeCAD', cask: 'freecad', flatpak: 'org.freecad.FreeCAD', macApp: 'FreeCAD.app' },
  { id: 'openscad', name: 'OpenSCAD', what: 'Piezas 3D a partir de código', tasks: ['3d', 'codigo'], url: 'https://openscad.org', sizeMB: 60, free: true, winget: 'OpenSCAD.OpenSCAD', cask: 'openscad', flatpak: 'org.openscad.OpenSCAD', macApp: 'OpenSCAD.app', bins: ['openscad'] },
  { id: 'meshlab', name: 'MeshLab', what: 'Arreglar y simplificar modelos 3D', tasks: ['3d'], url: 'https://www.meshlab.net', sizeMB: 200, free: true, cask: 'meshlab', flatpak: 'net.meshlab.MeshLab', macApp: 'MeshLab.app' },
  { id: 'prusaslicer', name: 'PrusaSlicer', what: 'Preparar modelos para la impresora 3D', tasks: ['3d'], url: 'https://www.prusa3d.com/prusaslicer', sizeMB: 300, free: true, winget: 'Prusa3D.PrusaSlicer', cask: 'prusaslicer', flatpak: 'com.prusa3d.PrusaSlicer', macApp: 'PrusaSlicer.app' },
  { id: 'cura', name: 'UltiMaker Cura', what: 'Preparar modelos para la impresora 3D', tasks: ['3d'], url: 'https://ultimaker.com/software/ultimaker-cura', sizeMB: 600, free: true, winget: 'Ultimaker.Cura', cask: 'ultimaker-cura', flatpak: 'com.ultimaker.cura', macApp: 'UltiMaker Cura.app' },
  { id: 'godot', name: 'Godot', what: 'Juegos y escenas interactivas en 2D y 3D', tasks: ['3d', 'codigo'], url: 'https://godotengine.org', sizeMB: 150, free: true, winget: 'GodotEngine.GodotEngine', cask: 'godot', flatpak: 'org.godotengine.Godot', macApp: 'Godot.app', bins: ['godot'] },
  // ---------- Sonido y voz ----------
  { id: 'audacity', name: 'Audacity', what: 'Grabar, limpiar y cortar audio', tasks: ['sonido', 'voz'], url: 'https://www.audacityteam.org', sizeMB: 100, free: true, winget: 'Audacity.Audacity', cask: 'audacity', flatpak: 'org.audacityteam.Audacity', macApp: 'Audacity.app', bins: ['audacity'] },
  { id: 'musescore', name: 'MuseScore', what: 'Escribir partituras y música', tasks: ['sonido'], url: 'https://musescore.org', sizeMB: 500, free: true, winget: 'Musescore.Musescore', cask: 'musescore', flatpak: 'org.musescore.MuseScore', macApp: 'MuseScore 4.app' },
  { id: 'lmms', name: 'LMMS', what: 'Hacer música con instrumentos virtuales', tasks: ['sonido'], url: 'https://lmms.io', sizeMB: 200, free: true, winget: 'LMMS.LMMS', cask: 'lmms', flatpak: 'io.lmms.LMMS', macApp: 'LMMS.app', bins: ['lmms'] },
  { id: 'reaper', name: 'REAPER', what: 'Estudio de grabación y mezcla (prueba gratis de 60 días)', tasks: ['sonido', 'voz'], url: 'https://www.reaper.fm', sizeMB: 50, free: false, winget: 'Cockos.REAPER', cask: 'reaper', macApp: 'REAPER.app' },
  { id: 'sox', name: 'SoX', what: 'Limpiar y convertir audio desde la terminal', tasks: ['sonido'], url: 'https://sourceforge.net/projects/sox', sizeMB: 10, free: true, winget: 'ChrisBagwell.SoX', brew: 'sox', linux: 'sox', bins: ['sox'] },
  { id: 'whisper-cpp', name: 'whisper.cpp', what: 'Pasar voz a texto en tu equipo, rápido y sin internet', tasks: ['voz'], url: 'https://github.com/ggml-org/whisper.cpp', sizeMB: 20, free: true, brew: 'whisper-cpp', bins: ['whisper-cli', 'whisper-cpp'] },
  { id: 'buzz', name: 'Buzz', what: 'Transcribir y traducir audios y vídeos en tu equipo', tasks: ['voz'], url: 'https://buzzcaptions.com', sizeMB: 300, free: true, cask: 'buzz', flatpak: 'io.github.chidiwilliams.Buzz', macApp: 'Buzz.app' },
  // ---------- Modelos de IA ----------
  { id: 'ollama', name: 'Ollama', what: 'Modelos de IA en tu equipo, gratis y privados', tasks: ['ia'], url: 'https://ollama.com', sizeMB: 1000, free: true, kywai: 'ollama', bins: ['ollama'], macApp: 'Ollama.app' },
  { id: 'lmstudio', name: 'LM Studio', what: 'Modelos de IA en tu equipo con una app sencilla', tasks: ['ia'], url: 'https://lmstudio.ai', sizeMB: 600, free: true, kywai: 'lmstudio', macApp: 'LM Studio.app' },
  { id: 'jan', name: 'Jan', what: 'Chat con modelos de IA en tu equipo', tasks: ['ia'], url: 'https://jan.ai', sizeMB: 400, free: true, cask: 'jan', macApp: 'Jan.app' },
  // ---------- Documentos ----------
  { id: 'libreoffice', name: 'LibreOffice', what: 'Documentos, hojas de cálculo y presentaciones (también pasar a PDF)', tasks: ['documentos'], url: 'https://www.libreoffice.org', sizeMB: 700, free: true, winget: 'TheDocumentFoundation.LibreOffice', cask: 'libreoffice', flatpak: 'org.libreoffice.LibreOffice', macApp: 'LibreOffice.app', bins: ['soffice', 'libreoffice'] },
  { id: 'pandoc', name: 'Pandoc', what: 'Convertir documentos entre Word, PDF, Markdown y más', tasks: ['documentos'], url: 'https://pandoc.org', sizeMB: 150, free: true, winget: 'JohnMacFarlane.Pandoc', brew: 'pandoc', linux: 'pandoc', bins: ['pandoc'] },
  { id: 'calibre', name: 'calibre', what: 'Libros electrónicos: convertir y ordenar', tasks: ['documentos'], url: 'https://calibre-ebook.com', sizeMB: 300, free: true, winget: 'calibre.calibre', cask: 'calibre', flatpak: 'com.calibre_ebook.calibre', macApp: 'calibre.app', bins: ['ebook-convert'] },
  { id: 'tesseract', name: 'Tesseract', what: 'Leer el texto de fotos y escaneos (OCR)', tasks: ['documentos', 'imagen'], url: 'https://github.com/tesseract-ocr/tesseract', sizeMB: 80, free: true, winget: 'UB-Mannheim.TesseractOCR', brew: 'tesseract', linux: 'tesseract-ocr', bins: ['tesseract'] },
  { id: 'qpdf', name: 'qpdf', what: 'Unir, partir y reparar PDF', tasks: ['documentos'], url: 'https://qpdf.sourceforge.io', sizeMB: 20, free: true, winget: 'QPDF.QPDF', brew: 'qpdf', linux: 'qpdf', bins: ['qpdf'] },
  { id: 'typst', name: 'Typst', what: 'Documentos y PDF bonitos a partir de texto', tasks: ['documentos'], url: 'https://typst.app', sizeMB: 40, free: true, winget: 'Typst.Typst', brew: 'typst', bins: ['typst'] },
  { id: 'obsidian', name: 'Obsidian', what: 'Notas enlazadas en tu equipo', tasks: ['documentos'], url: 'https://obsidian.md', sizeMB: 300, free: true, winget: 'Obsidian.Obsidian', cask: 'obsidian', flatpak: 'md.obsidian.Obsidian', macApp: 'Obsidian.app' },
  // ---------- Código y datos ----------
  { id: 'git', name: 'Git', what: 'Guardar versiones del código', tasks: ['codigo'], url: 'https://git-scm.com', sizeMB: 300, free: true, winget: 'Git.Git', brew: 'git', linux: 'git', bins: ['git'] },
  { id: 'vscode', name: 'Visual Studio Code', what: 'Editar código', tasks: ['codigo'], url: 'https://code.visualstudio.com', sizeMB: 400, free: true, winget: 'Microsoft.VisualStudioCode', cask: 'visual-studio-code', flatpak: 'com.visualstudio.code', macApp: 'Visual Studio Code.app', bins: ['code'] },
  { id: 'gh', name: 'GitHub CLI', what: 'Trabajar con GitHub desde la terminal', tasks: ['codigo'], url: 'https://cli.github.com', sizeMB: 50, free: true, winget: 'GitHub.cli', brew: 'gh', linux: 'gh', bins: ['gh'] },
  { id: 'jq', name: 'jq', what: 'Leer y transformar datos JSON', tasks: ['codigo'], url: 'https://jqlang.org', sizeMB: 5, free: true, winget: 'jqlang.jq', brew: 'jq', linux: 'jq', bins: ['jq'] },
  { id: 'sqlite', name: 'SQLite', what: 'Bases de datos en un archivo', tasks: ['codigo'], url: 'https://sqlite.org', sizeMB: 10, free: true, winget: 'SQLite.SQLite', brew: 'sqlite', linux: 'sqlite3', bins: ['sqlite3'] },
  { id: 'duckdb', name: 'DuckDB', what: 'Analizar hojas de datos grandes al momento', tasks: ['codigo', 'documentos'], url: 'https://duckdb.org', sizeMB: 50, free: true, winget: 'DuckDB.cli', brew: 'duckdb', bins: ['duckdb'] },
  { id: 'rclone', name: 'rclone', what: 'Copiar archivos a y desde la nube (Drive, Dropbox, S3…)', tasks: ['codigo'], url: 'https://rclone.org', sizeMB: 60, free: true, winget: 'Rclone.Rclone', brew: 'rclone', linux: 'rclone', bins: ['rclone'] },
  { id: '7zip', name: '7-Zip', what: 'Comprimir y abrir archivos zip, 7z y rar', tasks: ['codigo', 'documentos'], url: 'https://www.7-zip.org', sizeMB: 10, free: true, winget: '7zip.7zip', brew: 'sevenzip', linux: 'p7zip-full', bins: ['7z', '7zz'] },
  // ---------- Grabar pantalla ----------
  { id: 'obs', name: 'OBS Studio', what: 'Grabar la pantalla y emitir en directo', tasks: ['captura', 'video'], url: 'https://obsproject.com', sizeMB: 400, free: true, winget: 'OBSProject.OBSStudio', cask: 'obs', flatpak: 'com.obsproject.Studio', macApp: 'OBS.app', bins: ['obs'] },
  { id: 'flameshot', name: 'Flameshot', what: 'Capturas de pantalla con flechas y notas', tasks: ['captura', 'imagen'], url: 'https://flameshot.org', sizeMB: 50, free: true, winget: 'Flameshot.Flameshot', cask: 'flameshot', flatpak: 'org.flameshot.Flameshot', macApp: 'flameshot.app', bins: ['flameshot'] },
  { id: 'sharex', name: 'ShareX', what: 'Capturas y grabaciones de pantalla con un atajo', tasks: ['captura'], url: 'https://getsharex.com', sizeMB: 50, free: true, winget: 'ShareX.ShareX' }
]

export function catalogProgram(id: string): CatalogProgram | undefined {
  const q = id.trim().toLowerCase()
  return PROGRAM_CATALOG.find((p) => p.id === q || p.name.toLowerCase() === q)
}

/** Un paquete de fuera del catálogo, de un gestor de confianza: «winget:Id», «cask:nombre», «brew:nombre» o «flatpak:id». */
export interface PackageRef {
  manager: 'winget' | 'cask' | 'brew' | 'flatpak'
  name: string
}

const PACKAGE_RE: Record<PackageRef['manager'], RegExp> = {
  winget: /^[A-Za-z0-9][A-Za-z0-9.+_-]{1,100}$/,
  cask: /^[a-z0-9][a-z0-9.+@_-]{0,80}$/,
  brew: /^[a-z0-9][a-z0-9.+@_/-]{0,80}$/,
  flatpak: /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+){2,6}$/
}

/** Lee «winget:Id» y compañía (null si no es eso o el nombre trae algo raro: nada de espacios ni órdenes). */
export function parsePackageRef(raw: string): PackageRef | null {
  const m = /^(winget|cask|brew|flatpak):(.+)$/i.exec(raw.trim())
  if (!m) return null
  const manager = m[1].toLowerCase() as PackageRef['manager']
  const name = m[2].trim()
  return PACKAGE_RE[manager].test(name) ? { manager, name } : null
}

/** ¿Es algo que se puede pedir instalar? (un programa del catálogo o un paquete de un gestor de confianza) */
export function validProgramRef(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.length <= 140 && (!!catalogProgram(raw) || !!parsePackageRef(raw))
}

/** ¿Hay instalador de confianza de este programa para ese sistema? (si no, solo se enseña su web) */
export function installableOn(p: CatalogProgram, os: string): boolean {
  if (p.kywai) return true
  if (os === 'win32') return !!p.winget
  if (os === 'darwin') return !!(p.cask || p.brew)
  return !!(p.flatpak || p.linux)
}

/** Busca programas del catálogo por nombre o por tarea («blender», «vídeo», «ocr»…), los mejores primero. */
export function searchPrograms(query: string, limit = 8): CatalogProgram[] {
  const q = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
  if (!q) return []
  const words = q.split(/\s+/).filter((w) => w.length >= 2)
  const norm = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const scored = PROGRAM_CATALOG.map((p) => {
    const name = norm(p.name)
    const hay = `${p.id} ${name} ${norm(p.what)} ${p.tasks.join(' ')} ${p.tasks.map((t) => norm(PROGRAM_TASK_LABEL[t])).join(' ')}`
    let score = 0
    if (p.id === q || name === q) score += 100
    else if (name.startsWith(q) || p.id.startsWith(q)) score += 50
    for (const w of words) if (hay.includes(w)) score += 10
    return { p, score }
  }).filter((x) => x.score > 0)
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.p)
}

/** Lista de los programas del catálogo que manda el equipo (lo que no es del catálogo se descarta). */
export function parsePrograms(input: unknown): string[] | undefined {
  if (!Array.isArray(input)) return undefined
  const out: string[] = []
  for (const v of input.slice(0, 200)) if (typeof v === 'string' && catalogProgram(v) && !out.includes(catalogProgram(v)!.id)) out.push(catalogProgram(v)!.id)
  return out
}

/** Para quien coordina: el catálogo por tareas, una línea por tarea (nombre, id y para qué sirve). */
export function catalogForCoordinator(): string {
  return (Object.keys(PROGRAM_TASK_LABEL) as ProgramTask[])
    .map((t) => {
      const list = PROGRAM_CATALOG.filter((p) => p.tasks[0] === t)
      return list.length ? `  ${PROGRAM_TASK_LABEL[t]}: ${list.map((p) => `${p.name} («${p.id}»: ${p.what})`).join('; ')}` : ''
    })
    .filter(Boolean)
    .join('\n')
}
