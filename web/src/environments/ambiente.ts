/** Forma do ambiente do web. Cada build tem o seu arquivo (`environment.ts`, `environment.prod.ts`). */
export interface AmbienteWeb {
  producao: boolean;
  /** Configuração pública do Firebase para desenvolvimento e testes; `null` em produção (vem do Hosting). */
  firebase: { apiKey: string; authDomain: string; projectId: string } | null;
  /** URL do emulador do Auth; `null` em produção. */
  emuladorAuth: string | null;
}
