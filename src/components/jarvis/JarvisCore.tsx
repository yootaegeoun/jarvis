import React from 'react';

interface JarvisCoreProps {
  children: React.ReactNode;
}

/**
 * JarvisCore acts as the root container for Jarvis-specific features.
 * In the future, this will manage autonomous context and task orchestration.
 */
export const JarvisCore: React.FC<JarvisCoreProps> = ({ children }) => {
  return (
    <div className="jarvis-core-container h-full w-full relative">
      {children}
    </div>
  );
};
