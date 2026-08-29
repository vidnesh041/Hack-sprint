import React from 'react';
import { Wifi, WifiOff } from 'lucide-react';

interface ConnectionStatusProps {
  isConnected: boolean;
}

export const ConnectionStatus: React.FC<ConnectionStatusProps> = ({ isConnected }) => {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border glass-panel transition-all">
      {isConnected ? (
        <>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-emerald-300 font-medium">LIVE SSE</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-amber-300 font-medium">CONNECTING</span>
        </>
      )}
    </div>
  );
};
