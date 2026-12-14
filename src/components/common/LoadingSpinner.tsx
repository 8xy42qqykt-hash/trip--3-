import React from 'react';

interface LoadingSpinnerProps {
  size?: number;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size = 56 }) => (
  <svg
    className="loading-spinner"
    width={size}
    height={size}
    viewBox="0 0 48 48"
    aria-hidden="true"
  >
    <circle className="loading-spinner-arc" cx="24" cy="24" r="20" pathLength="100" />
  </svg>
);
