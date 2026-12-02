/**
 * ═══════════════════════════════════════════════════════════════════
 * Animux - Configuración de Avisos de Actualización de la Plataforma
 * ═══════════════════════════════════════════════════════════════════
 * Este archivo gestiona el comportamiento del Pop-up que avisa
 * a los usuarios cada vez que compilas o se aplica una actualización.
 * ═══════════════════════════════════════════════════════════════════
 */

export const UPDATE_NOTICE_CONFIG = {
  // Activa o desactiva completamente el sistema de avisos
  enabled: true,

  // Si está en true, fuerza la aparición del Pop-up (útil para pruebas o mantenimientos)
  forceNotice: false,

  // Avisar a los usuarios activos cuando detectan que se compiló/desplegó una nueva versión
  notifyOnLiveDeploy: true,

  // Avisar al abrir la app tras una compilación reciente
  notifyOnFirstOpen: true,

  // Intervalo de comprobación en vivo en segundos (comprueba si hay nueva compilación)
  checkIntervalSeconds: 30,

  // Títulos y textos por defecto
  title: 'Aviso Importante de la Plataforma',
  statusBadge: 'ESTADO DEL SERVICIO',
  liveMessage: 'Todo el contenido en vivo funciona con normalidad, excepto las secciones de Películas (VOD) y Series que se encuentran en mantenimiento temporal y pronto se retomarán.',
  welcomeMessage: 'Todo funciona con normalidad (TV Abierta y canales en vivo), excepto Películas (VOD) y Series que pronto se retomarán. ¡Gracias por tu paciencia!',

  // Puntos clave de la actualización que se muestran en el Pop-up
  highlights: [
    { icon: 'ShieldCheck', text: 'TV Abierta y canales en vivo funcionando al 100%' },
    { icon: 'Film', text: 'Películas (VOD) y Series en pausa temporal — volverán pronto' },
    { icon: 'Zap', text: 'Anuncios deshabilitados para mayor fluidez y rendimiento' }
  ]
};
