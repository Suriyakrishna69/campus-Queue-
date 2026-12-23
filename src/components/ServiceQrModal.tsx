import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, Printer, X } from 'lucide-react';
import type { ServiceRecord } from '../types';
import { buildServiceJoinUrl } from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';

interface ServiceQrModalProps {
  service: ServiceRecord;
  onClose: () => void;
}

export function ServiceQrModal({ service, onClose }: ServiceQrModalProps) {
  const [copied, setCopied] = useState(false);
  const svgWrapRef = useRef<HTMLDivElement>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const joinUrl = buildServiceJoinUrl(origin, service.id);
  const theme = getServiceTheme(service);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted in some frames
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadSvg = () => {
    const svgEl = svgWrapRef.current?.querySelector('svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgEl);
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campusqueue-${service.code.toLowerCase()}-qr.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0D1E]/70 backdrop-blur-xs p-4 qr-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-qr-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFCF5] border border-[#D4C4A5] rounded-2xl overflow-hidden shadow-xl qr-print-area"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-6 py-4 flex items-center justify-between gap-3 text-white"
          style={{ backgroundColor: theme.headerBg }}
        >
          <div>
            <p className="font-mono text-[13px] font-semibold text-white/90">CampusQueue · {service.code}</p>
            <h2 id="service-qr-title" className="text-2xl font-extrabold mt-0.5">
              {service.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR code dialog"
            className="no-print inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl text-white/90 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DFD2BA] bg-[#FBF4E4] p-6">
            <div ref={svgWrapRef} className="bg-white p-4 rounded-xl border border-[#D4C4A5]">
              <QRCodeSVG
                value={joinUrl}
                size={208}
                level="M"
                includeMargin={false}
                bgColor="#ffffff"
                fgColor="#14142B"
              />
            </div>
            <p className="text-sm font-semibold text-[#14142B] mt-4 text-center">
              Scan to join the {service.name} queue
            </p>
            <p className="text-[13px] text-[#4A4A68] mt-1 text-center">
              Opens CampusQueue directly to your {service.code} token screen.
            </p>
          </div>

          <div className="no-print rounded-xl border border-[#DFD2BA] bg-[#FFF8EC] px-3 py-2 flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-[#4A4A68] truncate" title={joinUrl}>
              {joinUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#D4C4A5] bg-[#FFFCF5] text-xs font-semibold text-[#14142B] hover:bg-[#F3E9D7] shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#065F46]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>

          <div className="no-print grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D4C4A5] bg-[#FFFCF5] text-[#14142B] text-sm font-semibold hover:bg-[#F3E9D7] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              Save SVG
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              Print poster
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
