import { Component, type ReactNode } from 'react'

/**
 * Si una respuesta interactiva falla (su archivo no llega o una pieza se rompe al dibujarse), se enseña lo de siempre:
 * el bloque de código tal cual, con su botón de copiar. Nunca deja el mensaje en blanco.
 */
export class BlockGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
