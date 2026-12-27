import React from 'react';

interface BrandLogoProps {
  /**
   * - `emblem`: Circular NCIT emblem only (transparent corners, zero cropping)
   * - `wordmark`: Horizontal NCIT blue text logo only (transparent background)
   * - `horizontal`: Emblem + Wordmark side-by-side (great for navbars, headers, print mark sheets)
   * - `full`: Stacked official NCIT logo (best on white auth cards / hero showcase)
   */
  variant?: 'emblem' | 'wordmark' | 'horizontal' | 'full';
  className?: string;
  emblemClassName?: string;
  wordmarkClassName?: string;
  alt?: string;
}

export function BrandLogo({
  variant = 'horizontal',
  className = '',
  emblemClassName = 'h-9 w-9 sm:h-10 sm:w-10',
  wordmarkClassName = 'h-4 sm:h-5 w-auto',
  alt = 'NCIT',
}: BrandLogoProps) {
  if (variant === 'emblem') {
    return (
      <img
        src="/ncit-icon.png"
        alt={alt}
        width={256}
        height={256}
        className={`object-contain shrink-0 select-none ${emblemClassName} ${className}`}
      />
    );
  }

  if (variant === 'wordmark') {
    return (
      <img
        src="/ncit-text.png"
        alt={alt}
        width={1477}
        height={385}
        className={`object-contain shrink-0 select-none ${wordmarkClassName} ${className}`}
      />
    );
  }

  if (variant === 'full') {
    return (
      <img
        src="/ncit-logo-full.jpeg"
        alt={alt}
        width={1477}
        height={1600}
        className={`object-contain shrink-0 select-none ${className}`}
      />
    );
  }

  // Horizontal pairing: Emblem + transparent NCIT Wordmark
  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <img
        src="/ncit-icon.png"
        alt=""
        width={256}
        height={256}
        className={`object-contain shrink-0 select-none ${emblemClassName}`}
      />
      <img
        src="/ncit-text.png"
        alt={alt}
        width={1477}
        height={385}
        className={`object-contain shrink-0 select-none ${wordmarkClassName}`}
      />
    </span>
  );
}
