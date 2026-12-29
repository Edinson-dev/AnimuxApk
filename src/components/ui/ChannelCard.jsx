import React, { memo, useState, useCallback, useRef } from 'react';
import { Play, Heart, Film, Tv, Eye } from 'lucide-react';
import { getItemYear } from '../../utils/filters';

const ChannelCard = memo(function ChannelCard({ channel, onPlay, isFavorite, onToggleFavorite, channelNumber }) {
  const [imgError, setImgError] = useState(false);
  const [progress, setProgress] = useState(null);

  const isVOD = channel?.isVOD === true;

  // Cargar progreso y escuchar actualizaciones
  React.useEffect(() => {
    const checkProgress = () => {
      if (isVOD) {
        let targetId = channel.id;
        if (channel.isGroupRepresentative && channel.groupId) {
          const lastEpisodeId = localStorage.getItem(`animux_last_episode_${channel.groupId}`);
          if (lastEpisodeId) targetId = lastEpisodeId;
        }

        const saved = localStorage.getItem(`animux_progress_${targetId}`);
        if (saved) {
          try {
            setProgress(JSON.parse(saved));
          } catch (e) {}
        } else {
          setProgress(null);
        }
      }
    };

    checkProgress();

    // Escuchar actualizaciones globales de progreso solo para esta tarjeta
    const handleUpdate = (e) => {
      if (!isVOD) return;
      const updatedId = e?.detail?.channelId;
      if (!updatedId) {
        checkProgress();
        return;
      }
      if (String(updatedId) === String(channel.id)) {
        checkProgress();
        return;
      }
      if (channel.isGroupRepresentative && channel.groupId) {
        const lastEpisodeId = localStorage.getItem(`animux_last_episode_${channel.groupId}`);
        if (lastEpisodeId && String(updatedId) === String(lastEpisodeId)) {
          checkProgress();
        }
      }
    };

    window.addEventListener('animux_progress_updated', handleUpdate);
    return () => window.removeEventListener('animux_progress_updated', handleUpdate);
  }, [channel.id, channel.groupId, channel.isGroupRepresentative, isVOD]);

  // Obtenemos un nombre corto para la etiqueta (badge)
  const badgeText = isVOD 
    ? (channel.isGroupRepresentative ? 'SERIE VOD' : (channel.category || 'FILM').toUpperCase()) 
    : 'LIVE';

  const displayName = channel.displayName || channel.title || channel.name;

  const handlePlay = useCallback(() => onPlay(channel), [onPlay, channel]);
  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter') { e.preventDefault(); onPlay(channel); }
  }, [onPlay, channel]);
  const handleToggleFav = useCallback((e) => {
    e.stopPropagation(); onToggleFavorite(channel.id);
  }, [onToggleFavorite, channel.id]);
  const handleFavKey = useCallback((e) => {
    if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(channel.id); }
  }, [onToggleFavorite, channel.id]);
  const handleImgError = useCallback(() => setImgError(true), []);
  const favBtnRef = useRef(null);

  // Deterministic "viewer count" based on channel id (stable, no re-renders)
  const viewerCount = !isVOD ? ((channel.id?.toString().split('').reduce((a, c) => a + c.charCodeAt(0), 0) || 100) % 400) + 50 : 0;

  // Category color helper
  const getCatColor = () => {
    const cat = (channel.category || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (cat.includes('deporte')) return '#22c55e';
    if (cat.includes('infantil') || cat.includes('kids')) return '#facc15';
    if (cat.includes('cine') || cat.includes('pelicul')) return '#e11d48';
    if (cat.includes('musica')) return '#a855f7';
    if (cat.includes('anime')) return '#3b82f6';
    if (cat.includes('serie')) return '#f97316';
    if (cat.includes('noticias') || cat.includes('news')) return '#06b6d4';
    if (cat.includes('document')) return '#14b8a6';
    return '#6b7280';
  };

  if (!channel) return null;

  return (
    <div 
      tabIndex={0}
      className="group relative flex flex-col gap-2 cursor-pointer transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-95 focus:outline-none focus:ring-4 focus:ring-rose-500/80 rounded-2xl will-change-transform ripple-touch"
      onClick={handlePlay}
      onKeyDown={handleKeyDown}
      onFocus={(e) => {
        try {
          e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        } catch {}
      }}
      style={{ contain: 'layout style paint' }}
    >
      <div className={`relative overflow-hidden rounded-2xl bg-[#0a0a0f] border border-white/[0.07] transition-all duration-200 group-hover:border-rose-500/40 group-hover:shadow-[0_12px_28px_rgba(0,0,0,0.65)] ${isVOD ? 'aspect-[2/3]' : 'aspect-video'}`}>
        {/* Fondo oscuro base optimizado */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/[0.04] via-[#0d0d14] to-black z-0" />
        
        {imgError ? (
          <div
            className="relative z-10 w-full h-full flex flex-col items-center justify-center gap-2 px-3 text-center"
            style={{ background: `radial-gradient(circle at 50% 35%, ${getCatColor()}28, #0c0c12 75%)` }}
          >
            {isVOD ? (
              <Film className="w-7 h-7 text-white/35" />
            ) : (
              <Tv className="w-7 h-7 text-white/35" />
            )}
            <span className="text-[10px] font-black text-white/60 uppercase tracking-wider line-clamp-2 leading-tight">
              {displayName}
            </span>
          </div>
        ) : (
          <img 
            src={channel.logo || channel.poster} 
            alt={displayName} 
            className={`relative z-10 w-full h-full shadow-[inset_0_0_20px_rgba(0,0,0,0.5)] transition-transform duration-300 group-hover:scale-[1.03] ${isVOD ? 'object-cover' : 'object-contain p-2 md:p-3'}`}
            loading="lazy"
            decoding="async"
            onError={handleImgError}
          />
        )}

        {/* Viñeta sutil inferior para que barra de progreso y metadatos resalten */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none z-10" />
        
        {/* Hover Overlay (Solo visible en hover/desktop) */}
        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center z-20">
          <div className="w-12 h-12 md:w-14 md:h-14 bg-rose-600/95 rounded-full flex items-center justify-center shadow-[0_0_24px_rgba(225,29,72,0.55)] scale-75 group-hover:scale-100 transition-transform duration-200">
            <Play className="w-5 h-5 md:w-6 md:h-6 text-white fill-current ml-0.5" />
          </div>
        </div>

        {/* Progress Bar (Solo VOD) */}
        {isVOD && progress && progress.percent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-[4px] bg-black/75 z-30 overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-rose-600 to-rose-400 progress-glow transition-all duration-300 rounded-r-full" 
              style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }} 
            />
          </div>
        )}

        {/* Quality/Type Badge */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 z-30">
          <div className="flex items-center gap-1">
            {!isVOD && typeof channelNumber === 'number' && (
              <span className="px-1.5 py-0.5 rounded-md bg-black/75 border border-white/15 backdrop-blur-md text-[8px] font-black text-white/90 tabular-nums">
                {String(channelNumber).padStart(2, '0')}
              </span>
            )}
            <div className={`px-2 py-0.5 rounded-md flex items-center gap-1.5 backdrop-blur-md border border-white/10 badge-premium ${isVOD ? '' : 'bg-rose-600/90'}`}>
              {!isVOD && (
                <span className="w-1.5 h-1.5 bg-white rounded-full shadow-[0_0_6px_rgba(255,255,255,0.95)]" />
              )}
              <span className="text-[7px] font-black text-white uppercase tracking-widest">
                {badgeText}
              </span>
            </div>
          </div>
          
          {isVOD && progress && progress.percent >= 90 && (
            <span className="px-2 py-0.5 w-fit rounded-md bg-emerald-600/90 border border-emerald-400/30 text-white text-[7px] font-black uppercase tracking-wider shadow-md">
              ✓ VISTO
            </span>
          )}

          {channel.isNew && (
            <span className="px-2 py-0.5 w-fit text-white rounded-md text-[7px] font-black uppercase tracking-tighter top-10-badge shadow-md">
              TOP 10
            </span>
          )}
        </div>

        {/* Favorite Button */}
        {onToggleFavorite && (
          <button 
            ref={favBtnRef}
            tabIndex={0}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
            onClick={(e) => {
              e.stopPropagation();
              // Trigger heart burst
              if (favBtnRef.current) {
                favBtnRef.current.classList.remove('heart-burst');
                void favBtnRef.current.offsetWidth; // force reflow
                favBtnRef.current.classList.add('heart-burst');
              }
              onToggleFavorite(channel.id);
            }}
            onKeyDown={handleFavKey}
            className={`absolute top-2.5 right-2.5 p-2 rounded-full border backdrop-blur-md transition-all duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-white z-30 ${isFavorite ? 'bg-rose-600 border-rose-500 text-white shadow-[0_0_12px_rgba(225,29,72,0.5)]' : 'bg-black/55 border-white/15 text-white/75 hover:text-white hover:bg-black/75'}`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      <div className="px-1 py-1">
        <h4 className="text-[11px] md:text-sm font-black text-white/90 truncate uppercase tracking-tight transition-colors duration-300 group-hover:text-rose-400">
          {displayName}
        </h4>
        <div className="flex items-center gap-1.5 mt-0.5 opacity-60 flex-wrap">
           <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: getCatColor() }} />
           {isVOD ? <Film className="w-3 h-3 text-gray-400 shrink-0" /> : <Tv className="w-3 h-3 text-gray-400 shrink-0" />}
           <p className="text-[8px] md:text-[10px] font-bold text-gray-400 uppercase tracking-widest truncate max-w-[85px] md:max-w-[110px]">
             {(channel.category || '').toLowerCase().includes('documentary') ? 'Documentales' : 
              (channel.category || '').toLowerCase().includes('religious') ? 'Religioso' : 
              channel.category}
           </p>
           {getItemYear(channel) && (
             <span className="text-[8px] md:text-[9px] font-bold text-gray-400 shrink-0">
               • {getItemYear(channel)}
             </span>
           )}
           {channel.rating && Number(channel.rating) > 0 && (
             <span className="flex items-center text-[8px] md:text-[9px] font-black text-amber-400 shrink-0 ml-auto">
               ⭐ {Number(channel.rating).toFixed(1)}
             </span>
           )}
           {!isVOD && viewerCount > 0 && (!channel.rating || Number(channel.rating) <= 0) && (
             <span className="flex items-center gap-0.5 text-[7px] font-black text-green-500/70 ml-auto shrink-0">
               <Eye className="w-2.5 h-2.5" />
               {viewerCount}
             </span>
           )}
        </div>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparator: only re-render if these specific props changed
  return (
    prevProps.channel?.id === nextProps.channel?.id &&
    prevProps.isFavorite === nextProps.isFavorite &&
    prevProps.channelNumber === nextProps.channelNumber &&
    prevProps.onPlay === nextProps.onPlay &&
    prevProps.onToggleFavorite === nextProps.onToggleFavorite
  );
});

export default ChannelCard;
