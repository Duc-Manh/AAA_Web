import React, { useEffect } from 'react';
import { Download, X } from 'lucide-react';

interface HomeProfileProps {
  isOpen: boolean;
  onClose: () => void;
  videoSrc?: string;
  pdfSrc?: string;
  pdfFileName?: string;
}

export const HomeProfile: React.FC<HomeProfileProps> = ({
  isOpen,
  onClose,
  videoSrc = '/profile/3AH.mp4',
  pdfSrc = '/profile/3AH.pdf',
  pdfFileName = 'Ho-so-nang-luc-3AHOME.pdf'
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hồ sơ năng lực 3AHOME"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '880px',
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
          border: '1px solid rgba(226, 232, 240, 0.9)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.02rem', fontWeight: 700, color: '#105ca8' }}>
              Hồ sơ năng lực{' '}
              <span className="brand-name-green" style={{ color: '#0b8645' }}>
                3A
              </span>
              HOME Việt Nam
            </span>
          </div>
          <button
            type="button"
            aria-label="Đóng khung hồ sơ năng lực"
            onClick={onClose}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Khung chiếu Video */}
        <div
          style={{
            width: '100%',
            aspectRatio: '16 / 9',
            maxHeight: '70vh',
            backgroundColor: '#020617',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <video
            src={videoSrc}
            controls
            autoPlay
            playsInline
            style={{
              width: '100%',
              height: '100%',
              display: 'block',
              objectFit: 'contain'
            }}
          />
        </div>

        {/* Footer với nút Tải PDF */}
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <a
            href={pdfSrc}
            download={pdfFileName}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px 24px',
              borderRadius: '10px',
              backgroundColor: '#105ca8',
              color: '#ffffff',
              fontSize: '0.92rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 6px 16px rgba(16, 92, 168, 0.25)',
              cursor: 'pointer'
            }}
          >
            <Download size={17} />
            <span>Tải PDF</span>
          </a>
        </div>
      </div>
    </div>
  );
};

export default HomeProfile;
