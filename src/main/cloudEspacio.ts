// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
export const cloudApps = (): Array<{ slug: string; canAct: boolean }> => []
export function registerCloudSpace(_deps: object): void {}
export function startCloudSpaceToken(): void {}
export async function placeCloudMoves(): Promise<void> {}
export function adoptCloudKeys(_ids: string[]): void {}
export function startCloudPlan(): void {}
export function startCloudRuntime(): void {}
export function startCloudAgents(): void {}
