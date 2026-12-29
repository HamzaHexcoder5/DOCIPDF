import React from 'react';

export const GoogleDriveIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M8.5 3.5H15.5L21.5 14H14.5L8.5 3.5Z" fill="#FFBA00" />
    <path d="M2.5 14L8.5 3.5L12 9.5L6 20L2.5 14Z" fill="#00AC47" />
    <path d="M6 20L9.5 14H21.5L18 20H6Z" fill="#2684FC" />
  </svg>
);

export const DropboxIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M7.2 3.5L2 6.8L7.2 10.1L12 6.8L7.2 3.5Z" fill="#0061FF" />
    <path d="M16.8 3.5L12 6.8L16.8 10.1L22 6.8L16.8 3.5Z" fill="#0061FF" />
    <path d="M2 13.4L7.2 16.7L12 13.4L7.2 10.1L2 13.4Z" fill="#0061FF" />
    <path d="M16.8 10.1L12 13.4L16.8 16.7L22 13.4L16.8 10.1Z" fill="#0061FF" />
    <path d="M7.2 17.8L12 21L16.8 17.8L12 14.5L7.2 17.8Z" fill="#0061FF" />
  </svg>
);

export const OneDriveIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M9.6 7.5C11.9 7.5 13.9 8.9 14.7 10.9C15.3 10.6 16 10.4 16.8 10.4C19.3 10.4 21.4 12.4 21.4 14.9C21.4 17.4 19.3 19.4 16.8 19.4H6.8C4.4 19.4 2.6 17.5 2.6 15.2C2.6 13.1 4.1 11.4 6.1 11C6.7 8.9 8.1 7.5 9.6 7.5Z"
      fill="#0364B8"
    />
    <path
      d="M14.7 10.9C15.3 10.6 16 10.4 16.8 10.4C19.3 10.4 21.4 12.4 21.4 14.9C21.4 17.4 19.3 19.4 16.8 19.4H11.2L14.7 10.9Z"
      fill="#28A8EA"
    />
    <path
      d="M6.8 19.4H16.8C18.5 19.4 20 18.5 20.8 17.1C19.5 15.7 17.6 14.8 15.5 14.8H8.6C6.4 14.8 4.4 16 3.3 17.7C4.1 18.7 5.4 19.4 6.8 19.4Z"
      fill="#1490DF"
    />
  </svg>
);
