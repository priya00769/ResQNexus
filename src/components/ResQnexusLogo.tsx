import React, {useState} from 'react';

export const RESQNEXUS_LOGO_URL = '/src/assets/images/resqnexus_logo_1797850306571.jpg';

interface ResQnexusLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<ResQnexusLogoProps['size']>, string> = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
  xl: 'h-28 w-28 sm:h-32 sm:w-32 rounded-3xl',
};

export const ResQnexusLogo: React.FC<ResQnexusLogoProps> = ({
  size = 'sm',
  className = '',
  alt = 'ResQnexus maritime rescue logo',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#0B1221] border border-sky-400/25 ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={RESQNEXUS_LOGO_URL}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 128 128"
          className="h-full w-full"
          role="img"
          aria-label={alt}
          fill="none"
        >
          <rect width="128" height="128" fill="#0B1221" />
          <path d="M64 16 A48 48 0 0 1 111 56" stroke="#38BDF8" strokeWidth="5" />
          <path d="M111 72 A48 48 0 0 1 72 111" stroke="#38BDF8" strokeWidth="5" />
          <path d="M56 111 A48 48 0 0 1 17 72" stroke="#38BDF8" strokeWidth="5" />
          <path d="M17 56 A48 48 0 0 1 56 17" stroke="#38BDF8" strokeWidth="5" />
          <circle cx="64" cy="64" r="33" stroke="#EF4444" strokeWidth="12" />
          <path d="M64 24 V104 M24 64 H104 M36 36 L92 92 M92 36 L36 92" stroke="#0B1221" strokeWidth="5" />
          <circle cx="64" cy="64" r="24" fill="#0B1221" />
          <polygon points="64,24 70,58 64,64 58,58" fill="#FFFFFF" />
          <polygon points="104,64 70,70 64,64 70,58" fill="#FFFFFF" />
          <polygon points="64,104 58,70 64,64 70,70" fill="#FFFFFF" />
          <polygon points="24,64 58,58 64,64 58,70" fill="#FFFFFF" />
          <circle cx="64" cy="64" r="4" fill="#38BDF8" />
        </svg>
      )}
    </div>
  );
};
