import React, { useState } from 'react';
import { X, Download, Copy, Check, FileSpreadsheet, Cpu, Radio } from 'lucide-react';

export interface ChannelExportDevice {
  device_id: number;
  device_code: string;
  device_name: string;
  floor?: string;
  meterMap: Record<string, string>;
  controlMap: Record<string, string>;
  setupMap: Record<string, string>;
  timerMap?: Record<string, string>;
  alarmMap?: Record<string, string>;
  unitsMap?: Record<string, string>;
  feedbackMap?: Record<string, string>;
  allChannels: string[];
}

export interface ChannelExportProject {
  project_name: string;
  project_address?: string;
  gateway_sn?: string;
  gateway_ip?: string;
  devices: ChannelExportDevice[];
}

interface ChannelRowItem {
  stt: number;
  device_code: string;
  device_name: string;
  floor: string;
  channel: string;
  channelType: 'meter' | 'control' | 'setup' | 'timer' | 'alarm' | 'feedback' | 'unassigned';
  channelTypeLabel: string;
  channelName: string;
  unit: string;
  mqttTopic: string;
  direction: string;
}

interface ChannelExportModalProps {
  project: ChannelExportProject;
  onClose: () => void;
}

const escapeCsvField = (val: string | number | null | undefined): string => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

export const ChannelExportModal: React.FC<ChannelExportModalProps> = ({ project, onClose }) => {
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);

  const rows: ChannelRowItem[] = [];
  let stt = 1;

  project.devices.forEach((dev) => {
    const feedbackParentMap: Record<string, string> = {};
    Object.entries(dev.feedbackMap || {}).forEach(([ctrlCh, fbCh]) => {
      const lFb = String(fbCh || '').trim().toLowerCase();
      if (/^m\d+$/i.test(lFb)) {
        feedbackParentMap[lFb] = ctrlCh.toLowerCase();
      }
    });

    const channels = Array.from(
      new Set([
        ...dev.allChannels.map((c) => c.toLowerCase()),
        ...Object.keys(dev.meterMap).map((c) => c.toLowerCase()),
        ...Object.keys(dev.controlMap).map((c) => c.toLowerCase()),
        ...Object.keys(dev.setupMap).map((c) => c.toLowerCase()),
        ...Object.keys(dev.timerMap || {}).map((c) => c.toLowerCase()),
        ...Object.keys(dev.alarmMap || {}).map((c) => c.toLowerCase()),
        ...Object.keys(feedbackParentMap)
      ])
    )
      .filter((c) => /^m\d+$/i.test(c))
      .sort((a, b) => (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0));

    const devCode = dev.device_code || `DEV_${dev.device_id}`;

    channels.forEach((ch) => {
      let channelType: ChannelRowItem['channelType'] = 'unassigned';
      let channelTypeLabel = 'Chưa phân loại';
      let channelName = '';
      let mqttTopic = `3ahome/telemetry/${devCode}`;
      let direction = 'Gateway → Server (Publish)';

      if (ch in feedbackParentMap) {
        const parentCh = feedbackParentMap[ch];
        const parentName = (dev.controlMap[parentCh] || dev.timerMap?.[parentCh] || '').trim();
        channelType = 'feedback';
        channelTypeLabel = 'Phản hồi';
        channelName = parentName ? `Phản hồi: ${parentName} (${parentCh})` : `Phản hồi của ${parentCh}`;
        mqttTopic = `3ahome/telemetry/${devCode}`;
        direction = 'Gateway → Server (Publish)';
      } else if (dev.alarmMap && ch in dev.alarmMap) {
        channelType = 'alarm';
        channelTypeLabel = 'Cảnh báo';
        channelName = dev.alarmMap[ch] || '';
        mqttTopic = `3ahome/telemetry/${devCode}`;
        direction = 'Gateway → Server (Publish)';
      } else if (dev.timerMap && ch in dev.timerMap) {
        channelType = 'timer';
        channelTypeLabel = 'Hẹn giờ';
        channelName = dev.timerMap[ch] || '';
        mqttTopic = `3ahome/devices/${devCode}/set`;
        direction = '2 chiều (Publish / Subscribe)';
      } else if (ch in dev.setupMap) {
        channelType = 'setup';
        channelTypeLabel = 'Cài đặt / Dải nhiệt độ';
        channelName = dev.setupMap[ch] || '';
        mqttTopic = `3ahome/devices/${devCode}/set`;
        direction = '2 chiều (Publish / Subscribe)';
      } else if (ch in dev.controlMap) {
        channelType = 'control';
        channelTypeLabel = 'Bật tắt / Công tắc';
        channelName = dev.controlMap[ch] || '';
        mqttTopic = `3ahome/devices/${devCode}/set`;
        direction = '2 chiều (Publish / Subscribe)';
      } else if (ch in dev.meterMap) {
        channelType = 'meter';
        channelTypeLabel = 'Đo lường';
        channelName = dev.meterMap[ch] || '';
        mqttTopic = `3ahome/telemetry/${devCode}`;
        direction = 'Gateway → Server (Publish)';
      }

      const unit = dev.unitsMap?.[ch] || dev.unitsMap?.[ch.toUpperCase()] || '';

      rows.push({
        stt: stt++,
        device_code: devCode,
        device_name: dev.device_name || devCode,
        floor: dev.floor || 'Khu vực chính',
        channel: ch,
        channelType,
        channelTypeLabel,
        channelName,
        unit,
        mqttTopic,
        direction
      });
    });
  });

  const samplePayloads = project.devices.map((dev) => {
    const devCode = dev.device_code || `DEV_${dev.device_id}`;
    const devRows = rows.filter((r) => r.device_code === devCode);
    const payloadObj: Record<string, string | number> = {
      device_code: devCode
    };
    if (devRows.length === 0) {
      payloadObj.m1 = 0;
    } else {
      devRows.forEach((r) => {
        payloadObj[r.channel] = r.channelType === 'setup' ? 24 : 0;
      });
    }
    return {
      device_code: devCode,
      device_name: dev.device_name || devCode,
      telemetryTopic: `3ahome/telemetry/${devCode}`,
      commandTopic: `3ahome/devices/${devCode}/set`,
      jsonText: JSON.stringify(payloadObj, null, 2)
    };
  });

  const handleDownloadCsv = () => {
    const headerLines = [
      ['BẢNG CẤU HÌNH KÊNH IOT GATEWAY'],
      ['Dự án', project.project_name || ''],
      ['Địa chỉ', project.project_address || ''],
      ['IoT Gateway SN', project.gateway_sn || ''],
      ['IP Gateway', project.gateway_ip || ''],
      ['MQTT Broker', '103.68.85.209:1883'],
      [],
      [
        'STT',
        'Mã thiết bị (device_code)',
        'Tên thiết bị',
        'Khu vực / Tầng',
        'Mã kênh (Key JSON)',
        'Loại kênh',
        'Tên hiển thị / Chức năng',
        'Đơn vị',
        'Topic MQTT',
        'Chiều truyền',
        'Thanh ghi Modbus / Ghi chú công trường'
      ]
    ];

    const dataLines = rows.map((r) => [
      r.stt,
      r.device_code,
      r.device_name,
      r.floor,
      r.channel,
      r.channelTypeLabel,
      r.channelName || '',
      r.unit || '',
      r.mqttTopic,
      r.direction,
      ''
    ]);

    const csvContent =
      '\uFEFF' +
      [...headerLines, ...dataLines]
        .map((cols) => cols.map(escapeCsvField).join(','))
        .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (project.project_name || 'DuAn')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    a.href = url;
    a.download = `Bang_Kenh_IoTGateway_${safeName || '3AHOME'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyTable = async () => {
    const lines = [
      `Dự án: ${project.project_name} | Gateway: ${project.gateway_sn || '-'} (${project.gateway_ip || '-'}) | Broker: 103.68.85.209:1883`,
      ['STT', 'Mã thiết bị', 'Mã kênh', 'Loại kênh', 'Tên kênh', 'Đơn vị', 'Topic MQTT'].join('\t'),
      ...rows.map((r) =>
        [
          r.stt,
          r.device_code,
          r.channel,
          r.channelTypeLabel,
          r.channelName || '(Chưa đặt tên)',
          r.unit || '-',
          r.mqttTopic
        ].join('\t')
      )
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyJson = async () => {
    const fullText = samplePayloads
      .map(
        (p) =>
          `// Thiết bị: ${p.device_code} (${p.device_name})\n// Topic gửi lên (Telemetry): ${p.telemetryTopic}\n// Topic điều khiển (Control): ${p.commandTopic}\n${p.jsonText}`
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const getTypeBadgeStyle = (type: ChannelRowItem['channelType']): React.CSSProperties => {
    if (type === 'meter') {
      return {
        backgroundColor: '#eff6ff',
        color: '#1d4ed8',
        border: '1px solid #bfdbfe'
      };
    }
    if (type === 'control') {
      return {
        backgroundColor: '#fffbeb',
        color: '#b45309',
        border: '1px solid #fde68a'
      };
    }
    if (type === 'setup') {
      return {
        backgroundColor: '#ecfdf5',
        color: '#047857',
        border: '1px solid #a7f3d0'
      };
    }
    if (type === 'alarm') {
      return {
        backgroundColor: '#fef2f2',
        color: '#dc2626',
        border: '1px solid #fecaca'
      };
    }
    if (type === 'timer') {
      return {
        backgroundColor: '#faf5ff',
        color: '#7c3aed',
        border: '1px solid #ddd6fe'
      };
    }
    if (type === 'feedback') {
      return {
        backgroundColor: '#f0fdfa',
        color: '#0f766e',
        border: '1px solid #99f6e4'
      };
    }
    return {
      backgroundColor: '#f8fafc',
      color: '#475569',
      border: '1px solid #cbd5e1'
    };
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(3px)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '980px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
          border: '1px solid #e2e8f0'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                border: '1px solid #a7f3d0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                Bảng Cấu Hình Kênh IoTGateway — {project.project_name}
              </h3>
              <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                Xuất bảng ánh xạ kênh để gửi kỹ thuật công trường cấu hình trên IoT Gateway
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#64748b',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
          {/* Thông tin kết nối MQTT */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '10px',
              marginBottom: '16px',
              padding: '12px 14px',
              backgroundColor: '#f8fafc',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              fontSize: '0.8rem'
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>GATEWAY SERIAL</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                {project.gateway_sn || 'Chưa gán'}
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>ĐỊA CHỈ IP GATEWAY</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 600, color: '#0f172a', marginTop: '2px' }}>
                {project.gateway_ip || 'Chưa cập nhật'}
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>MQTT BROKER</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1D58BB', marginTop: '2px' }}>
                103.68.85.209 : 1883
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>TỔNG SỐ KÊNH ĐÃ KHAI BÁO</div>
              <div style={{ fontWeight: 700, color: '#059669', marginTop: '2px' }}>
                {rows.length} kênh / {project.devices.length} thiết bị
              </div>
            </div>
          </div>

          {/* Hàng thông tin Topic & xác thực MQTT */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '10px 18px',
              marginBottom: '16px',
              padding: '12px 14px',
              backgroundColor: '#f8fafc',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
              fontSize: '0.8rem'
            }}
          >
            <div style={{ minWidth: '210px', flex: '1.5 1 210px' }}>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>TOPIC TO PUBLISH</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1D58BB', marginTop: '2px', wordBreak: 'break-all' }}>
                {(project.devices.length > 0
                  ? project.devices.map((d) => d.device_code || `DEV_${d.device_id}`)
                  : ['[Mã thiết bị]']
                ).map((code) => (
                  <div key={`pub-${code}`}>3ahome/telemetry/{code}</div>
                ))}
              </div>
            </div>
            <div style={{ minWidth: '240px', flex: '1.8 1 240px' }}>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>TOPIC TO SUBSCRIBE</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f766e', marginTop: '2px', wordBreak: 'break-all' }}>
                {(project.devices.length > 0
                  ? project.devices.map((d) => d.device_code || `DEV_${d.device_id}`)
                  : ['[Mã thiết bị]']
                ).map((code) => (
                  <div key={`sub-${code}`}>3ahome/telemetry/{code}/cmd/#</div>
                ))}
              </div>
            </div>
            <div style={{ minWidth: '90px', flex: '0.7 1 90px' }}>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>PROTOCOL</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                mqtt / tcp
              </div>
            </div>
            <div style={{ minWidth: '120px', flex: '0.95 1 120px' }}>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>USERNAME</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                3ahome_gateway
              </div>
            </div>
            <div style={{ minWidth: '105px', flex: '0.85 1 105px' }}>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>PASSWORD</div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                3ahome@2026
              </div>
            </div>
          </div>

          {/* Bảng danh sách kênh */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
              <Cpu size={15} color="#1D58BB" />
              <span>Danh sách kênh truyền về & điều khiển</span>
            </div>

            {rows.length === 0 ? (
              <div
                style={{
                  padding: '28px 16px',
                  textAlign: 'center',
                  borderRadius: '10px',
                  border: '1px dashed #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  fontSize: '0.84rem'
                }}
              >
                Dự án này chưa khai báo kênh nào (<strong>m1, m2, ...</strong>). Hãy đóng hộp thoại và bấm nút{' '}
                <strong>+</strong> (Đo lường / Công tắc / Dải nhiệt độ / Hẹn giờ) rồi nhập tên ở cột{' '}
                <strong>Ghi chú</strong> trước khi xuất bảng cho công trường.
              </div>
            ) : (
              <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#eff6ff', color: '#1e3a8a', borderBottom: '1px solid #dbeafe' }}>
                      <th style={{ padding: '9px 10px', textAlign: 'center', width: '48px' }}>STT</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center' }}>Mã thiết bị</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center', width: '76px' }}>Mã kênh</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center' }}>Loại kênh</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center' }}>Tên hiển thị</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center', width: '80px' }}>Đơn vị</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center' }}>Topic MQTT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.device_code}-${r.channel}`} style={{ borderBottom: '1px solid #f1f5f9', color: '#0f172a' }}>
                        <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 600 }}>{r.stt}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>
                          {r.device_code}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #cbd5e1',
                              fontFamily: 'monospace',
                              fontWeight: 700
                            }}
                          >
                            {r.channel}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              ...getTypeBadgeStyle(r.channelType)
                            }}
                          >
                            {r.channelTypeLabel}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: r.channelName ? 600 : 400, color: r.channelName ? '#0f172a' : '#94a3b8' }}>
                          {r.channelName || '(Chưa đặt tên)'}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: r.unit ? 700 : 400, color: r.unit ? '#1D58BB' : '#94a3b8', whiteSpace: 'nowrap' }}>
                          {r.unit || '--'}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'center', fontFamily: 'monospace', fontSize: '0.75rem', color: '#334155' }}>
                          {r.mqttTopic}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* JSON payload mẫu để kỹ thuật công trường nạp vào IoTGateway */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                <Radio size={15} color="#059669" />
                <span>JSON mẫu để kỹ thuật công trường cấu hình trên IoT Gateway</span>
              </div>
              <button
                type="button"
                onClick={handleCopyJson}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '5px 10px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: copiedJson ? '#ecfdf5' : '#ffffff',
                  color: copiedJson ? '#059669' : '#334155',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedJson ? 'Đã sao chép JSON' : 'Sao chép JSON mẫu'}</span>
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
              {samplePayloads.map((p) => (
                <div
                  key={p.device_code}
                  style={{
                    backgroundColor: '#0f172a',
                    color: '#e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    fontFamily: 'monospace',
                    fontSize: '0.75rem'
                  }}
                >
                  <div style={{ color: '#93c5fd', marginBottom: '4px', fontWeight: 700 }}>
                    Publish Topic: {p.telemetryTopic}
                  </div>
                  <div style={{ color: '#86efac', marginBottom: '8px', fontSize: '0.72rem' }}>
                    Subscribe Topic: {p.commandTopic}
                  </div>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{p.jsonText}</pre>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            backgroundColor: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
            File CSV hỗ trợ UTF-8 mở trực tiếp bằng Excel, có sẵn cột ghi thanh ghi Modbus cho công trường.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleCopyTable}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: copiedTable ? '#ecfdf5' : '#ffffff',
                color: rows.length === 0 ? '#94a3b8' : copiedTable ? '#059669' : '#0f172a',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: rows.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              {copiedTable ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedTable ? 'Đã sao chép bảng' : 'Sao chép bảng'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid #059669',
                backgroundColor: '#059669',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Download size={14} />
              <span>Tải Excel (.csv)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '7px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#1D58BB',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
