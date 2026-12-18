/**
 * ═══════════════════════════════════════════════════════════════════
 * Animux - Configuración de Aviso de Mantenimiento
 * ═══════════════════════════════════════════════════════════════════
 * Cambia `enabled` a `false` cuando los servidores estén activos
 * nuevamente para ocultar automáticamente tanto el pop-up como
 * el banner de mantenimiento.
 * ═══════════════════════════════════════════════════════════════════
 */

export const MAINTENANCE_CONFIG = {
  // Cambia a `false` para desactivar el aviso por completo
  enabled: false,

  // Mostrar pop-up al abrir la aplicación (se muestra el de updateNotice para no duplicar modales)
  showPopupOnStart: false,

  // Mostrar banner informativo en la página de Inicio
  showHomeBanner: false,

  // Textos del aviso
  badge: 'MANTENIMIENTO TEMPORAL',
  title: 'Aplicación en Mantenimiento',
  subtitle: 'Volveremos pronto con todo el catálogo al 100%',
  message:
    'En estos momentos nuestros servidores principales se encuentran en mantenimiento temporal. Mientras restablecemos el servicio, algunas secciones no podrán reproducirse:',

  // Estado de los servicios
  affectedServices: [
    'Películas y Series (VOD)',
    'Canales Privados / Premium',
  ],
  workingServices: [
    'Canales de TV Abierta en Vivo (funcionando con normalidad)',
  ],

  // Botón de acceso rápido a la sección que sí funciona
  ctaText: 'Ver TV Abierta Ahora',
  targetCategory: 'TV Abierta',
};
