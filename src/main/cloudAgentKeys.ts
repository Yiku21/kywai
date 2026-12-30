// Esto es de kywai Cloud, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
export const CLOUD: boolean = false
export function cloudEnsureProgram(_agentId: string): void {}
export const cloudForgetProgram = (_agentId: string): (() => void) => () => {}
