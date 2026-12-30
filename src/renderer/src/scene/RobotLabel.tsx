import { useEffect, useMemo, useState } from "react";
import { effectiveRuntime, runningTaskOf } from "@/lib/agentBusy";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  Bell,
  Brain,
  Check,
  Hourglass,
  Loader,
  Moon,
  Music2,
  PowerOff,
  Sparkles,
} from "lucide-react";
import type { AgentConfig } from "@shared/types";
import { useCowork, useData } from "@/store/cowork";
import { useLabelOverrides } from "./labelStore";
import { coordinatorName, modelLabelFor } from "@/ui/common/agents";
import { useSceneHover } from "./anchors";
import { restAfterFor } from "./personality";
import { useBubbles } from "./bubbleStore";
import { registry } from "./registry";
import {
  progressHint,
  isSilent,
  progressText,
  taskProgress,
} from "@/lib/progress";
import s from "./labels.module.css";
import { t } from "@/lib/i18n";
import { useInboxAlert } from "@/lib/inboxAlert";

/** Mismo umbral que el cerebro de animación (según su carácter + desfase por agente). */
const restAfterMs = (agent: AgentConfig) => restAfterFor(agent) * 1000;

interface Props {
  agent: AgentConfig;
}

/** Tarjeta flotante sobre cada robot: nombre, modelo, estado y progreso. */
export function RobotLabel({ agent }: Props) {
  const hovered = useSceneHover((st) => st.agentId === agent.id);
  // Con su tarea aún en marcha (kywai monta el vídeo, graba las voces…), se le ve trabajando como en el chat.
  const rawRt = useData((d) => d.runtimes[agent.id]);
  const running = useData((d) => (!rawRt || rawRt.activity === "idle" ? runningTaskOf(agent.id, d.tasks) : undefined));
  const rt = useMemo(() => (running ? effectiveRuntime(agent.id, rawRt, { [running.id]: running }) : rawRt), [agent.id, rawRt, running]);
  const task = useData((d) => (rt?.taskId ? d.tasks[rt.taskId] : undefined));
  const allTasks = useData((d) => d.tasks);
  const waitingName = useData((d) =>
    rt?.waitingFor ? d.agents[rt.waitingFor]?.name : undefined,
  );
  const override = useLabelOverrides((st) => st.map[agent.id]);
  const selected = useCowork(
    (st) => st.selection?.type === "agent" && st.selection.id === agent.id,
  );
  const reduced = useCowork((st) => st.reducedEffects);
  const select = useCowork((st) => st.select);
  const bubble = useBubbles((st) => st.map[agent.id]);
  // El coordinador te llama: campanita dorada que palpita sobre su etiqueta mientras no abras «Te necesita».
  const ringing = useInboxAlert((st) => st.ringing);
  const isCoordinator = useCowork((st) => st.config.plannerOrder?.[0] === agent.id);
  const callIn3d = useInboxAlert((st) => st.callIn3d);
  const calledAt = useInboxAlert((st) => st.calledAt);
  const calling = ringing && isCoordinator && callIn3d && !agent.isSubagent;
  // El coordinador se llama «kywai / <agente>» (y en el 3D ya es la cotorra de kywai).
  const shownName = isCoordinator && !agent.isSubagent ? coordinatorName(agent.name) : agent.name;
  const open = (): void => {
    if (calling) useInboxAlert.getState().requestOpen();
    else select({ type: "agent", id: agent.id });
  };

  // Reposo: se evalúa cada pocos segundos (no en cada fotograma).
  const [, tick] = useState(0);
  const [mountedAt] = useState(() => Date.now());
  const lastAt = rt?.lastActivityAt ?? 0;
  const restMs = restAfterMs(agent);
  useEffect(() => {
    const activityNow = rt?.activity ?? "idle";
    // Trabajando: cada segundo y medio (el tiempo de la tarea avanza). Desconectado o con error no cambia nada solo.
    if (activityNow === "thinking" || activityNow === "working") {
      const id = window.setInterval(() => tick((n) => n + 1), 1500);
      return () => window.clearInterval(id);
    }
    if (activityNow !== "idle") return;
    // Libre: se mira cada 3 s si se ha puesto a bailar con la música, y se despierta justo cuando le toca descansar
    // (antes se repintaba cada segundo cada etiqueta aunque no cambiara nada).
    const id = window.setInterval(() => tick((n) => n + 1), 3000);
    const restIn = Math.max(lastAt, mountedAt) + restMs - Date.now();
    const rest = restIn > 0 ? window.setTimeout(() => tick((n) => n + 1), restIn + 50) : undefined;
    return () => {
      window.clearInterval(id);
      window.clearTimeout(rest);
    };
  }, [rt?.activity, lastAt, mountedAt, restMs]);

  const activity = rt?.activity ?? "idle";
  const dancing = activity === "idle" && !override && !reduced && registry.brains.get(agent.id)?.social?.music === true;
  const resting =
    activity === "idle" &&
    !dancing &&
    !override &&
    Date.now() - Math.max(lastAt, mountedAt) > restAfterMs(agent);

  let icon = <Sparkles size={12} />;
  let text = t("Disponible");
  switch (activity) {
    case "thinking":
      icon = <Brain size={12} />;
      text = rt?.lastActivity || t("Pensando");
      break;
    case "working":
      icon = <Loader size={12} />;
      text = isSilent(rt)
        ? t("Razonando…")
        : rt?.lastActivity || t("Trabajando");
      break;
    case "waiting":
      icon = <Hourglass size={12} />;
      // El servidor dice a qué espera («Esperando a Gemini», «Esperando la revisión de Codex»).
      text =
        rt?.lastActivity ||
        (waitingName
          ? t("Esperando a {waitingName}", { waitingName })
          : t("En espera"));
      break;
    case "error":
      icon = <AlertTriangle size={12} />;
      text = t("Bloqueado");
      break;
    case "offline":
      icon = <PowerOff size={12} />;
      text = t("No disponible");
      break;
    default:
      if (dancing) {
        icon = <Music2 size={12} />;
        text = t("Bailando");
      } else if (resting) {
        icon = <Moon size={12} />;
        text = t("En reposo");
      }
  }
  if (override) {
    text = override.text;
    icon =
      override.tone === "send" ? (
        <ArrowUpRight size={12} />
      ) : override.tone === "receive" ? (
        <ArrowDownToLine size={12} />
      ) : (
        <Check size={12} />
      );
  }

  const busy = activity === "thinking" || activity === "working";
  // Modelo de la tarea en curso (fácil, normal o difícil); si no hay tarea, el habitual.
  const modelText =
    (busy && task?.model ? modelLabelFor(task.model, agent) : undefined) ??
    agent.modelLabel;
  const prog =
    busy && task ? taskProgress(task, Object.values(allTasks)) : null;

  // Sin nada que contar (libre, en reposo, bailando o apagado), la ficha se queda en el nombre: el espacio respira y
  // destaca quien trabaja, espera o tiene un problema. Al pasar el ratón o al elegirlo vuelve la ficha entera.
  const quiet =
    (activity === "idle" || activity === "offline") &&
    !override &&
    !calling &&
    !hovered &&
    !selected;

  const cls = [
    s.robot,
    quiet && s.quiet,
    selected && s.selected,
    hovered && s.hovered,
    (activity === "offline" || resting) && s.dim,
    activity === "error" && s.error,
    reduced && s.static,
    override && s[`tone-${override.tone}`],
    calling && s.calling,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={s.robotWrap}>
      {bubble && (
        <div
          key={bubble.until}
          data-bubble=""
          className={[
            s.bubble,
            reduced && s.static,
            bubble.event === "error" && s.bubbleError,
            bubble.event === "call" && s.bubbleCall,
          ]
            .filter(Boolean)
            .join(" ")}
          aria-live="polite"
        >
          {bubble.text}
        </div>
      )}
      <div
        className={cls}
        style={{ ["--agent" as string]: agent.color }}
        role="button"
        tabIndex={0}
        aria-label={calling ? `${shownName}: ${t("Te necesita")}` : `${shownName}, ${modelText}: ${text}`}
        onClick={(e) => {
          e.stopPropagation();
          // Con la campanita encima, tocar la etiqueta abre «Te necesita» (no la ficha); sin ella, la ficha del agente.
          open();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") open();
        }}
      >
        {calling && (
          <button
            key={calledAt}
            type="button"
            className={s.callBell}
            title={t("Te necesita")}
            aria-label={t("Te necesita")}
            // La campanita abre solo «Te necesita»: el clic no llega a la etiqueta (que abriría la ficha del agente).
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              useInboxAlert.getState().requestOpen();
            }}
          >
            <Bell size={13} />
          </button>
        )}
        <div className={s.head}>
          <span className={s.dot} />
          <span className={s.name}>{shownName}</span>
          <span className={s.model}>{modelText}</span>
        </div>
        <div className={s.status}>
          {icon}
          <span className={s.statusText}>{text}</span>
          {prog && (
            <span
              className={s.pct}
              title={progressHint(prog)}
            >
              {progressText(prog)}
            </span>
          )}
        </div>
        {activity === "error" && rt?.reason && (
          <div className={s.reason}>{rt.reason}</div>
        )}
        {activity === "offline" && rt?.reason && (
          <div className={s.reason} style={{ color: "#9aa8bf" }}>
            {rt.reason}
          </div>
        )}
        {busy && (
          <div className={s.bar} aria-hidden="true">
            {prog ? (
              <div
                className={s.barFill}
                style={{ width: `${prog.pct}%`, opacity: prog.real ? 1 : 0.6 }}
              />
            ) : (
              <div className={s.barIndeterminate} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
