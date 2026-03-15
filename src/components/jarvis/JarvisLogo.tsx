import React from 'react';
import jarvisIcon from '../../assets/jarvis-icon.png';

export const JarvisLogo = ({ className = "size-12", isDarkMode = true }: { className?: string, isDarkMode?: boolean }) => (
  <img src={jarvisIcon} alt="JARVIS" className={`${className} rounded-lg`} />
);
