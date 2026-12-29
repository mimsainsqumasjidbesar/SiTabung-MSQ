import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DEFAULT_MADRASAH_LOGO } from '../utils/formatters';

interface BrandLogoProps {
  logoUrl?: string;
  schoolName?: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  schoolName = "MI Muhammadiyah Sains Qur'an",
  className = 'w-10 h-10',
}) => {
  const [hasError, setHasError] = useState(false);
  const effectiveSrc = logoUrl?.trim() || DEFAULT_MADRASAH_LOGO;

  useEffect(() => {
    setHasError(false);
  }, [effectiveSrc]);

  if (hasError || !effectiveSrc) {
    return (
      <div
        className={`${className} rounded-lg bg-[#E1F5FE] border border-[#004aad]/20 flex items-center justify-center text-[#004aad] shrink-0`}
        title={schoolName}
      >
        <ShieldCheck className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={`Logo ${schoolName}`}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${className} rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0`}
    />
  );
};
