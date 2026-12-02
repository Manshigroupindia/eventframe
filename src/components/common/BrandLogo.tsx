import React from 'react';

interface BrandLogoProps {
  variant?: 'default' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'default',
  size = 'md',
  showTagline = true,
}) => {
  const isLight = variant === 'light';
  const iconDims =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const titleClass =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
        ? 'text-2xl'
        : 'text-[22px]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Camera & Red Aperture Shutter Emblem */}
      <svg
        viewBox="0 0 64 56"
        className={`${iconDims} shrink-0`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Outer Camera Body */}
        <path
          d="M19 10C20.2 6.8 22.8 5 26 5H38C41.2 5 43.8 6.8 45 10L47 13H54C57.866 13 61 16.134 61 20V44C61 47.866 57.866 51 54 51H10C6.13401 51 3 47.866 3 44V20C3 16.134 6.13401 13 10 13H17L19 10Z"
          stroke={isLight ? '#FAF7F2' : '#0F1E3D'}
          strokeWidth="3.8"
          strokeLinejoin="round"
        />
        {/* Viewfinder Flash Dot */}
        <circle cx="51" cy="20.5" r="2.2" fill={isLight ? '#F5B82E' : '#0F1E3D'} />
        {/* Lens Outer Ring */}
        <circle
          cx="32"
          cy="32"
          r="13.5"
          fill={isLight ? '#132342' : '#FAF7F2'}
          stroke={isLight ? '#FAF7F2' : '#0F1E3D'}
          strokeWidth="2.8"
        />
        {/* Red Aperture Blades */}
        <path
          d="M32 20.5L36.5 29.2L27 25.5L32 20.5Z"
          fill="#B81D24"
        />
        <path
          d="M42.8 28L35 33.8L37.8 23.8L42.8 28Z"
          fill="#D1262D"
        />
        <path
          d="M39.5 40.2L30.2 37.5L38.8 32L39.5 40.2Z"
          fill="#B81D24"
        />
        <path
          d="M24.8 40.2L25.5 31.8L33.5 38.2L24.8 40.2Z"
          fill="#D1262D"
        />
        <path
          d="M21.2 28.2L29 24.5L26 34.5L21.2 28.2Z"
          fill="#B81D24"
        />
        {/* Lens Inner Center */}
        <circle
          cx="32"
          cy="32"
          r="3.8"
          fill={isLight ? '#132342' : '#FAF7F2'}
          stroke="#B81D24"
          strokeWidth="1.5"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <div className={`font-serif font-bold tracking-tight ${titleClass}`}>
          <span className={isLight ? 'text-white' : 'text-[#0F1E3D]'}>Event</span>
          <span className={isLight ? 'text-[#F5B82E]' : 'text-[#B81D24]'}>Frame</span>
        </div>
        {showTagline && (
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-[0.14em] uppercase ${
              isLight ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Capture • Find • Download
          </span>
        )}
      </div>
    </div>
  );
};
