import React, { useState, useEffect } from 'react';
import { Wrench, Tv, X, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';
import { MAINTENANCE_CONFIG } from '../../config/maintenance';

const SESSION_KEY = 'animux_maintenance_dismissed';

/**
 * Pop-up estilo anuncio para informar mantenimiento temporal
 * permitiendo redirigir directamente a TV Abierta.
 */
export function MaintenanceModal({ onGoToLiveTv }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!MAINTENANCE_CONFIG.enabled || !MAINTENANCE_CONFIG.showPopupOnStart) return;
    const dismissed = sessionStorage.getItem(SESSION_KEY);
    if (!dismissed) {
      setIsOpen(true);
    }
  }, []);

  const handleClose = () => {
    sessionStorage.setItem(SESSION_KEY, 'true');
    setIsOpen(false);
  };

  const handleGoToTv = () => {
    handleClose();
    onGoToLiveTv?.(MAINTENANCE_CONFIG.targetCategory);
  };

  if (!MAINTENANCE_CONFIG.enabled || !isOpen) return null;

  return (
    <div className="fixed inset-0 z-[290] flex items-center justify-center p-4 sm:p-6 animate-fade-in">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/90 backdrop-blur-xl"
        onClick={handleClose}
      />

      {/* Tarjeta Pop-up */}
      <div className="relative w-full max-w-lg bg-[#0a0a0f] border border-amber-500/40 rounded-[2.2rem] shadow-[0_25px_90px_rgba(0,0,0,0.95)] overflow-hidden animate-slide-up">
        {/* Barra superior animada */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-400 animate-loading-bar" />

        {/* Resplandor */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-24 bg-amber-500/15 blur-[60px] pointer-events-none" />

        <div className="relative p-6 sm:p-8 space-y-5">
          {/* Botón cerrar */}
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 p-2.5 bg-white/5 hover:bg-white/10 active:bg-white/20 rounded-full text-gray-400 hover:text-white transition-all cursor-pointer"
            title="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Encabezado */}
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-amber-500/25 to-orange-600/10 border border-amber-500/40 flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.3)] shrink-0">
              <Wrench className="w-7 h-7 sm:w-8 sm:h-8 text-amber-400 animate-pulse" />
            </div>

            <div className="space-y-1 flex-1 min-w-0 pr-6">
              <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 bg-amber-500/15 border border-amber-500/35 rounded-full text-amber-400">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block" />
                {MAINTENANCE_CONFIG.badge}
              </span>

              <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white leading-tight pt-1">
                {MAINTENANCE_CONFIG.title}
              </h3>
              <p className="text-[11px] sm:text-xs font-bold text-amber-300/90">
                {MAINTENANCE_CONFIG.subtitle}
              </p>
            </div>
          </div>

          {/* Mensaje principal */}
          <p className="text-xs sm:text-sm text-gray-200 leading-relaxed font-medium bg-[#12121a] p-3.5 rounded-2xl border border-white/10">
            {MAINTENANCE_CONFIG.message}
          </p>

          {/* Estado de servicios */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Afectados */}
            <div className="p-3 rounded-2xl bg-[#181014] border border-rose-500/25 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-rose-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>En mantenimiento</span>
              </div>
              <ul className="space-y-1">
                {MAINTENANCE_CONFIG.affectedServices.map((item, idx) => (
                  <li key={idx} className="text-[11px] text-gray-300 font-medium leading-snug">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Disponibles */}
            <div className="p-3 rounded-2xl bg-[#0e1914] border border-emerald-500/25 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Disponible ahora</span>
              </div>
              <ul className="space-y-1">
                {MAINTENANCE_CONFIG.workingServices.map((item, idx) => (
                  <li key={idx} className="text-[11px] text-gray-200 font-medium leading-snug">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Acciones */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              onClick={handleGoToTv}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl shadow-amber-500/25 active:scale-95 transition-all cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              <span>{MAINTENANCE_CONFIG.ctaText}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={handleClose}
              className="px-5 py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 rounded-2xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 cursor-pointer text-center"
            >
              Entendido
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Banner compacto para mostrar en el Inicio mientras dure el mantenimiento.
 */
export function MaintenanceBanner({ onGoToLiveTv }) {
  if (!MAINTENANCE_CONFIG.enabled || !MAINTENANCE_CONFIG.showHomeBanner) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent backdrop-blur-xl animate-fade-in">
      <div className="relative p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4">
        <div className="flex items-center gap-3.5 flex-1 min-w-0">
          <div className="w-10 h-10 md:w-11 md:h-11 bg-amber-500/20 border border-amber-500/30 rounded-xl flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5 text-amber-400" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Mantenimiento
              </span>
              <h2 className="text-xs md:text-sm font-black text-white uppercase tracking-tight">
                {MAINTENANCE_CONFIG.title} — Volveremos pronto
              </h2>
            </div>
            <p className="text-[11px] md:text-xs text-gray-300 font-medium mt-0.5">
              Series, Películas (VOD) y canales privados están en pausa temporal. Los canales de <strong className="text-emerald-400">TV Abierta</strong> funcionan con normalidad.
            </p>
          </div>
        </div>

        <button
          onClick={() => onGoToLiveTv?.(MAINTENANCE_CONFIG.targetCategory)}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-black rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Tv className="w-3.5 h-3.5" />
          <span>{MAINTENANCE_CONFIG.ctaText}</span>
        </button>
      </div>
    </div>
  );
}
