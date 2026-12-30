// Ajustes → Conectores (1.18.0): las apps de Composio de la persona, con su estado, y conectar, desconectar o dar
// permiso con un clic. Lo sirve el portal de Mi cuenta.

export type ConnectorStatus = "active" | "broken" | "pending";

export interface ConnectorApp {
  slug: string;
  name: string;
  /** Logo de kywai.app (solo las marcas conocidas); sin logo, la interfaz pone la inicial. */
  logo: string | null;
}

export interface ConnectedConnector extends ConnectorApp {
  /** active: funciona; broken: hay que volver a conectarla (caducó o se quitó el permiso); pending: a medias. */
  status: ConnectorStatus;
  /** Los agentes también pueden crear y enviar (borrar está siempre bloqueado). */
  canAct: boolean;
  /** Cada cuenta conectada de la app, en las que admiten varias (Google Calendar). */
  accounts?: ConnectorAccount[];
}

/** Una de las cuentas de una app con varias: su id en Composio y su nombre ('' si Composio no lo sabe). */
export interface ConnectorAccount {
  id: string;
  name: string;
}

export type ConnectorsState =
  | { status: "none" }
  | {
      status: "error";
      reason: "offline" | "auth" | "disabled" | "failed";
      message?: string;
    }
  | {
      status: "ok";
      connected: ConnectedConnector[];
      /** Las más usadas (sin buscar) o lo que se buscó. */
      results: ConnectorApp[];
      /** Cuántas más hay que no caben en la lista. */
      more: number;
      /** Cuántas apps tiene el catálogo. */
      count: number;
      used: number;
      limit: number;
      extra: number;
      /** La cuenta tiene espacio en kywai Cloud. */
      cloud: boolean;
    };

/** El resultado de conectar: el enlace seguro de Composio que se abre en el navegador, o por qué no. */
export type ConnectorLink = { url: string } | { error: string };
