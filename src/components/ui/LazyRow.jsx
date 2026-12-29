import React, { useRef, useState, useEffect, memo } from 'react';

/**
 * LazyRow: A horizontal scroll row that only renders its children 
 * when visible in the viewport (IntersectionObserver-based).
 * This prevents hundreds of off-screen ChannelCards from mounting/rendering.
 */
const LazyRow = memo(function LazyRow({ children, className = '', placeholderHeight = 220, aspect = 'video' }) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect(); // Once visible, keep it rendered forever
        }
      },
      {
        rootMargin: '200px 0px', // Start rendering 200px before it enters viewport
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!isVisible) {
    const aspectClass = aspect === 'poster' ? 'aspect-[2/3]' : 'aspect-video';
    return (
      <div ref={ref} style={{ minHeight: placeholderHeight }} className={className}>
        {/* Lightweight skeleton placeholder matching card aspect ratio */}
        <div className="flex gap-3 md:gap-4 overflow-hidden pb-3 md:pb-4 -mx-3.5 sm:-mx-6 md:-mx-8 px-3.5 sm:px-6 md:px-8">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="w-[125px] min-[420px]:w-[145px] sm:w-[170px] md:w-[200px] lg:w-[220px] shrink-0">
              <div className={`${aspectClass} rounded-2xl bg-white/[0.04] border border-white/[0.04] animate-skeleton`} />
              <div className="h-3 w-3/4 mt-2.5 rounded bg-white/[0.04] animate-skeleton" />
              <div className="h-2.5 w-1/2 mt-1.5 rounded bg-white/[0.03] animate-skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return <div ref={ref} className={className}>{children}</div>;
});

export default LazyRow;
