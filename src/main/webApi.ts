// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import type { WebApiStatus, WebApiTryResult } from '@shared/webApi'

const APAGADO: WebApiStatus = { cloud: false, aceptado: false, sitios: [], propias: [], usoHoy: 0, tope: 0, navegador: false, aprendidasHoy: 0, topeAprender: 0 }

export function initWebApi(_dataDir: string): void {}
export const webApiToolsOn = (): boolean => false
export const webApiStatus = (): WebApiStatus => APAGADO
export const webApiSave = (_input: unknown): WebApiStatus => APAGADO
export const webApiSetFields = (_site: unknown, _campos: unknown): WebApiStatus => APAGADO
export const webApiLearnStart = (_input: unknown): WebApiStatus => APAGADO
export const webApiForget = (_site: unknown): WebApiStatus => APAGADO
export const webApiTry = async (_site: unknown): Promise<WebApiTryResult> => ({ ok: false, texto: '' })
export const webApiList = async (): Promise<string> => ''
export const webApiOperations = async (_site: unknown): Promise<string> => ''
export const webApiCall = async (_args: { sitio?: unknown; operacion?: unknown; argumentos?: unknown; campos?: unknown }): Promise<string> => ''
