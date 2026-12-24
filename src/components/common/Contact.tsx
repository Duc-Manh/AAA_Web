import React, { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Phone, X } from 'lucide-react';
import QRCode from 'qrcode';
import './Contact.css';

interface ContactProps {
  phoneNumber?: string;
  zaloNumber?: string;
  androidDownloadUrl?: string;
  appStoreUrl?: string;
}

interface AndroidLatestInfo {
  available: boolean;
  fileName: string;
  version: string;
  sizeBytes: number;
  downloadUrl: string;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://3ahome.vn';
const DEFAULT_APP_STORE_URL = 'https://apps.apple.com/vn/app/smart-iot/id6847690206';
const DEFAULT_ANDROID_INFO: AndroidLatestInfo = {
  available: true,
  fileName: 'Smart_IOT_3AHOME_v1.1.0.apk',
  version: 'v1.1.0',
  sizeBytes: 0,
  downloadUrl: '/download/android'
};

function resolvePublicAndroidQrUrl(customUrl?: string): string {
  if (customUrl && customUrl.trim()) {
    return customUrl.trim();
  }
  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    const isLocalHost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.endsWith('.local');
    if (!isLocalHost && /^https?:\/\//i.test(origin)) {
      return `${origin.replace(/\/+$/, '')}/download/android`;
    }
  }
  return `${DEFAULT_PUBLIC_ORIGIN}/download/android`;
}

function formatFileSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const Contact: React.FC<ContactProps> = ({
  phoneNumber = '0901994998',
  zaloNumber = '0901994998',
  androidDownloadUrl,
  appStoreUrl = DEFAULT_APP_STORE_URL
}) => {
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [androidInfo, setAndroidInfo] = useState<AndroidLatestInfo>(DEFAULT_ANDROID_INFO);
  const [androidQrDataUrl, setAndroidQrDataUrl] = useState<string>('');
  const [iosQrDataUrl, setIosQrDataUrl] = useState<string>('');

  const androidQrTargetUrl = useMemo(
    () => resolvePublicAndroidQrUrl(androidDownloadUrl),
    [androidDownloadUrl]
  );

  const androidDirectHref = useMemo(() => {
    if (androidDownloadUrl && androidDownloadUrl.trim()) {
      return androidDownloadUrl.trim();
    }
    return androidInfo.downloadUrl || '/download/android';
  }, [androidDownloadUrl, androidInfo.downloadUrl]);

  useEffect(() => {
    if (!showDownloadModal) return;

    let isCancelled = false;

    // 1. Lấy thông tin phiên bản .apk mới nhất từ máy chủ (tự động cập nhật khi có bản mới hơn v1.1.0)
    fetch('/api/app/android-latest')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isCancelled && data && typeof data.fileName === 'string') {
          setAndroidInfo({
            available: Boolean(data.available),
            fileName: data.fileName || DEFAULT_ANDROID_INFO.fileName,
            version: data.version || DEFAULT_ANDROID_INFO.version,
            sizeBytes: Number(data.sizeBytes) || 0,
            downloadUrl: data.downloadUrl || '/download/android'
          });
        }
      })
      .catch(() => {
        // Giữ thông tin mặc định Smart_IOT_3AHOME_v1.1.0.apk nếu offline
      });

    // 2. Tạo mã QR sắc nét hoàn toàn phía client (không phụ thuộc API bên thứ 3)
    Promise.all([
      QRCode.toDataURL(androidQrTargetUrl, {
        width: 220,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' }
      }),
      QRCode.toDataURL(appStoreUrl, {
        width: 220,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' }
      })
    ])
      .then(([androidQr, iosQr]) => {
        if (!isCancelled) {
          setAndroidQrDataUrl(androidQr);
          setIosQrDataUrl(iosQr);
        }
      })
      .catch(() => {
        // ignore QR generation errors
      });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowDownloadModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      isCancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showDownloadModal, androidQrTargetUrl, appStoreUrl]);

  const sizeLabel = formatFileSizeMb(androidInfo.sizeBytes);

  return (
    <>
      <aside className="floating-contact-container" aria-label="Kênh liên hệ nhanh">
        {/* 1. BONG BÓNG ICON TẢI ỨNG DỤNG (Xếp ngay trên Zalo) */}
        <button
          type="button"
          className="contact-bubble download-bubble"
          onClick={() => setShowDownloadModal(true)}
          aria-label="Tải ứng dụng Smart IOT cho Android và iOS"
          title="Tải ứng dụng Smart IOT"
        >
          <div className="download-icon-inner">
            <Download size={24} strokeWidth={2.4} />
          </div>
          <span className="contact-tooltip">Tải ứng dụng Smart IOT</span>
        </button>

        {/* 2. BONG BÓNG LOGO ZALO */}
        <a
          href={`https://zalo.me/${zaloNumber}`}
          target="_blank"
          rel="noopener noreferrer"
          className="contact-bubble zalo-bubble"
          aria-label={`Chat Zalo: ${zaloNumber}`}
          title={`Chat qua Zalo: ${zaloNumber}`}
        >
          <svg
            viewBox="0 0 24 24"
            width="28"
            height="28"
            fill="#ffffff"
            role="img"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M12.49 10.2722v-.4496h1.3467v6.3218h-.7704a.576.576 0 01-.5763-.5729l-.0006.0005a3.273 3.273 0 01-1.9372.6321c-1.8138 0-3.2844-1.4697-3.2844-3.2823 0-1.8125 1.4706-3.2822 3.2844-3.2822a3.273 3.273 0 011.9372.6321l.0006.0005zM6.9188 7.7896v.205c0 .3823-.051.6944-.2995 1.0605l-.03.0343c-.0542.0615-.1815.206-.2421.2843L2.024 14.8h4.8948v.7682a.5764.5764 0 01-.5767.5761H0v-.3622c0-.4436.1102-.6414.2495-.8476L4.8582 9.23H.1922V7.7896h6.7266zm8.5513 8.3548a.4805.4805 0 01-.4803-.4798v-7.875h1.4416v8.3548H15.47zM20.6934 9.6C22.52 9.6 24 11.0807 24 12.9044c0 1.8252-1.4801 3.306-3.3066 3.306-1.8264 0-3.3066-1.4808-3.3066-3.306 0-1.8237 1.4802-3.3044 3.3066-3.3044zm-10.1412 5.253c1.0675 0 1.9324-.8645 1.9324-1.9312 0-1.065-.865-1.9295-1.9324-1.9295s-1.9324.8644-1.9324 1.9295c0 1.0667.865 1.9312 1.9324 1.9312zm10.1412-.0033c1.0737 0 1.945-.8707 1.945-1.9453 0-1.073-.8713-1.9436-1.945-1.9436-1.0753 0-1.945.8706-1.945 1.9436 0 1.0746.8697 1.9453 1.945 1.9453z" />
          </svg>
          <span className="contact-tooltip">Chat Zalo: 0901.994.998</span>
        </a>

        {/* 3. BONG BÓNG LOGO ĐIỆN THOẠI (Xếp ở dưới Zalo) */}
        <a
          href={`tel:${phoneNumber}`}
          className="contact-bubble phone-bubble"
          aria-label={`Gọi điện thoại: ${phoneNumber}`}
          title={`Hotline tư vấn: 0901.994.998`}
        >
          <div className="phone-icon-inner">
            <Phone size={24} fill="#ffffff" strokeWidth={0} />
          </div>
          <span className="contact-tooltip">Hotline: 0901.994.998</span>
        </a>
      </aside>

      {/* KHUNG MODAL QUÉT MÃ QR TẢI ỨNG DỤNG SMART IOT (ANDROID & APP STORE) */}
      {showDownloadModal && (
        <div
          className="app-download-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-download-modal-title"
          onClick={() => setShowDownloadModal(false)}
        >
          <div className="app-download-modal" onClick={(e) => e.stopPropagation()}>
            <div className="app-download-header">
              <div>
                <h3 id="app-download-modal-title" className="app-download-title">
                  Tải ứng dụng <span className="app-download-brand-green">3A</span>
                  <span className="app-download-brand-blue">HOME</span> Smart IOT
                </h3>
                <p className="app-download-subtitle">
                  Quét mã QR bằng camera điện thoại hoặc bấm nút bên dưới để tải bản mới nhất
                </p>
              </div>
              <button
                type="button"
                className="app-download-close"
                onClick={() => setShowDownloadModal(false)}
                aria-label="Đóng khung tải ứng dụng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="app-download-grid">
              {/* KHUNG BÊN TRÁI: ANDROID (.APK) */}
              <div className="app-download-card app-download-card-android">
                <div className="app-download-card-head">
                  <span className="app-platform-icon app-platform-android" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.463 11.463 0 00-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C4.09 10.75 2.5 13.09 2.25 15.84h19.5c-.25-2.75-1.84-5.09-4.15-6.36zM8.5 13.25a1 1 0 110-2 1 1 0 010 2zm7 0a1 1 0 110-2 1 1 0 010 2zM6 17v3.5A1.5 1.5 0 007.5 22h1a1.5 1.5 0 001.5-1.5V17H6zm8 0v3.5a1.5 1.5 0 001.5 1.5h1a1.5 1.5 0 001.5-1.5V17h-4z" />
                    </svg>
                  </span>
                  <div className="app-platform-meta">
                    <div className="app-platform-name">Android (APK)</div>
                    <span className="app-version-badge app-version-android">
                      {androidInfo.version} {sizeLabel ? `• ${sizeLabel}` : '• Mới nhất'}
                    </span>
                  </div>
                </div>

                <div className="app-qr-frame">
                  {androidQrDataUrl ? (
                    <img
                      src={androidQrDataUrl}
                      alt={`Mã QR tải ${androidInfo.fileName}`}
                      className="app-qr-image"
                    />
                  ) : (
                    <div className="app-qr-placeholder">Đang tạo mã QR...</div>
                  )}
                </div>

                <div className="app-file-caption" title={androidInfo.fileName}>
                  {androidInfo.fileName}
                </div>

                <a
                  href={androidDirectHref}
                  download={androidInfo.fileName}
                  className="app-download-btn app-download-btn-android"
                >
                  <Download size={16} />
                  <span>Tải bản .APK mới nhất</span>
                </a>
              </div>

              {/* KHUNG BÊN PHẢI: iOS (APP STORE) */}
              <div className="app-download-card app-download-card-ios">
                <div className="app-download-card-head">
                  <span className="app-platform-icon app-platform-ios" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.67-.81 1.12-1.94 1-3.07-.97.04-2.14.65-2.83 1.46-.61.71-1.15 1.86-1 2.96 1.08.08 2.17-.54 2.83-1.35z" />
                    </svg>
                  </span>
                  <div className="app-platform-meta">
                    <div className="app-platform-name">iOS (App Store)</div>
                    <span className="app-version-badge app-version-ios">Chính thức trên App Store</span>
                  </div>
                </div>

                <div className="app-qr-frame">
                  {iosQrDataUrl ? (
                    <img
                      src={iosQrDataUrl}
                      alt="Mã QR tải ứng dụng Smart IOT trên App Store"
                      className="app-qr-image"
                    />
                  ) : (
                    <div className="app-qr-placeholder">Đang tạo mã QR...</div>
                  )}
                </div>

                <div className="app-file-caption">Smart IOT • iPhone &amp; iPad</div>

                <a
                  href={appStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="app-download-btn app-download-btn-ios"
                >
                  <ExternalLink size={16} />
                  <span>Mở trên App Store</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Contact;
