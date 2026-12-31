/**
 * Destinos dos links do site institucional. Os que ainda não foram definidos pelo
 * Vinicius/cliente contêm `placeholder`, para ficarem fáceis de achar e trocar.
 */
export const LINKS_SITE = {
  /**
   * Sistema no mesmo domínio do site. Sem sessão, `/sistema` leva a `/sistema/entrar`
   * (`inicioSistemaGuard`); com sessão, ao painel do papel.
   */
  sistema: '/sistema',
  /** Link do WhatsApp (https://wa.me/<número>), número a definir. */
  whatsapp: '#placeholder-whatsapp',
  privacidade: '#placeholder-privacidade',
  individual: '#placeholder-individual',
  grupos: '#placeholder-grupos',
  sobre: '#placeholder-sobre',
} as const;
