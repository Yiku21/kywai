// Piezas que comparten las partes de Ajustes → Conectores: el logo de cada app y la etiqueta de su estado.
import { useState, type ReactNode } from "react";
import type { ConnectorApp } from "@shared/connectors";
import { cx } from "../common/util";
import { logoDeApp } from "./logosApps";
import s from "./ConnectorsTab.module.css";

/** El logo de la app (el suyo o el que trae kywai) o, si no hay, su inicial sobre un color sacado del nombre. */
export function Logo({ app, small }: { app: ConnectorApp; small?: boolean }) {
  const [broken, setBroken] = useState<string[]>([]);
  const src = [app.logo, logoDeApp(app.slug)].find((l) => l && !broken.includes(l));
  if (src) {
    return (
      <span
        className={cx(s.logo, s.logoImg, small && s.logoSm)}
        aria-hidden="true"
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setBroken((b) => [...b, src])}
        />
      </span>
    );
  }
  let hue = 0;
  for (const ch of app.slug) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span
      className={cx(s.logo, small && s.logoSm)}
      style={{ background: `hsl(${hue} 55% 42%)` }}
      aria-hidden="true"
    >
      {app.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Pill({
  kind,
  children,
}: {
  kind: "ok" | "warn" | "off";
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        s.pill,
        kind === "ok" ? s.pillOk : kind === "warn" ? s.pillWarn : s.pillOff,
      )}
    >
      {children}
    </span>
  );
}
