import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  Radio,
  Sparkles,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import type { LabTelemetryRow, LabDeviceGroupDef } from './MainDashboardWidget';
import {
  getDeviceIconsByCategory,
  getDeviceIconById,
  type DeviceIconCategory
} from '../../../constants/deviceIcons';

export interface SandboxChannelDef {
  channel: string;
  type: DeviceIconCategory;
  label: string;
  unit: string;
  iconId: string;
  feedbackChannel?: string;
  groupId: string;
}

export interface SandboxConfig {
  deviceCode: string;
  groups: LabDeviceGroupDef[];
  channels: SandboxChannelDef[];
}

export interface SandboxLogEntry {
  id: string;
  direction: 'IN' | 'OUT';
  topic: string;
  payload: string;
  time: string;
}

export const SANDBOX_STORAGE_KEY = 'aaa_lab_sandbox_config_v1';

export const DEFAULT_SANDBOX_CONFIG: SandboxConfig = {
  deviceCode: '',
  groups: [
    {
      id: 'g_sandbox_1',
      name: 'Nhóm test IoTGateway',
      channels: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']
    }
  ],
  channels: [
    {
      channel: 'm1',
      type: 'meter',
      label: 'Nhiệt độ phòng',
      unit: '°C',
      iconId: 'thermometer',
      groupId: 'g_sandbox_1'
    },
    {
      channel: 'm2',
      type: 'control',
      label: 'Đèn chiếu sáng',
      unit: '',
      iconId: 'lightbulb',
      groupId: 'g_sandbox_1'
    },
    {
      channel: 'm3',
      type: 'control',
      label: 'Bơm nước (có phản hồi)',
      unit: '',
      iconId: 'droplet',
      feedbackChannel: 'm4',
      groupId: 'g_sandbox_1'
    },
    {
      channel: 'm5',
      type: 'setup',
      label: 'Cài đặt nhiệt độ',
      unit: '°C',
      iconId: 'thermometer_sun',
      groupId: 'g_sandbox_1'
    },
    {
      channel: 'm6',
      type: 'timer',
      label: 'Lịch bơm tưới',
      unit: '',
      iconId: 'calendar_clock',
      groupId: 'g_sandbox_1'
    },
    {
      channel: 'm7',
      type: 'alarm',
      label: 'Cảnh báo quá nhiệt',
      unit: '',
      iconId: 'alert_triangle',
      groupId: 'g_sandbox_1'
    }
  ]
};

export const loadSandboxConfig = (): SandboxConfig => {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return DEFAULT_SANDBOX_CONFIG;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.deviceCode === 'string' &&
      Array.isArray(parsed.groups) &&
      Array.isArray(parsed.channels)
    ) {
      return {
        ...parsed,
        deviceCode: parsed.deviceCode === 'LAB_GATEWAY_01' ? '' : parsed.deviceCode
      } as SandboxConfig;
    }
  } catch {
    // ignore
  }
  return DEFAULT_SANDBOX_CONFIG;
};

export const saveSandboxConfig = (cfg: SandboxConfig) => {
  try {
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
};

export const normalizeSandboxDeviceCode = (raw: string): string =>
  String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, 50);

export const buildSandboxLabDevice = (
  config: SandboxConfig,
  liveShow: Record<string, any>,
  historySnapshots: Array<{ show: Record<string, any>; recorded_at: string }>
): LabTelemetryRow => {
  const meterMap: Record<string, string> = {};
  const controlMap: Record<string, string> = {};
  const setupMap: Record<string, string> = {};
  const timerMap: Record<string, string> = {};
  const alarmMap: Record<string, string> = {};
  const unitsMap: Record<string, string> = {};
  const feedbackMap: Record<string, string> = {};
  const iconMap: Record<string, string> = {};

  config.channels.forEach((ch) => {
    const k = ch.channel.toLowerCase();
    if (ch.type === 'meter') meterMap[k] = ch.label;
    else if (ch.type === 'control') controlMap[k] = ch.label;
    else if (ch.type === 'setup') setupMap[k] = ch.label;
    else if (ch.type === 'timer') timerMap[k] = ch.label;
    else if (ch.type === 'alarm') alarmMap[k] = ch.label;

    if (ch.unit) unitsMap[k] = ch.unit;
    if (ch.iconId) iconMap[k] = ch.iconId;
    if (ch.feedbackChannel && /^m\d+$/i.test(ch.feedbackChannel)) {
      feedbackMap[k] = ch.feedbackChannel.toLowerCase();
    }
  });

  const groupsWithChannels: LabDeviceGroupDef[] = config.groups.map((g) => {
    const chSet = new Set<string>();
    config.channels.forEach((c) => {
      if (c.groupId === g.id) {
        chSet.add(c.channel.toLowerCase());
        if (c.feedbackChannel) chSet.add(c.feedbackChannel.toLowerCase());
      }
    });
    return {
      id: g.id,
      name: g.name,
      channels: Array.from(chSet)
    };
  });

  const serialize = (obj: Record<string, string>) =>
    Object.keys(obj).length > 0 ? JSON.stringify(obj) : null;

  const baseMeta = {
    device_id: -999,
    device_code: config.deviceCode || 'LAB_GATEWAY_01',
    device_name: `Sandbox Gateway (${config.deviceCode || 'LAB_GATEWAY_01'})`,
    device_type: 'sandbox_gateway',
    floor: 'Phòng thử nghiệm Sandbox',
    project_name: 'Sandbox Lab (Giả lập IoTGateway)',
    project_address: 'Chế độ thử nghiệm độc lập • Không ghi DB • Không trừ kho',
    customer_name: 'Kỹ thuật viên 3AHOME (Sandbox)',
    gateway_sn: config.deviceCode || 'LAB_GATEWAY_01',
    gateway_status: 'online' as const,
    meter: serialize(meterMap),
    control: serialize(controlMap),
    setup: serialize(setupMap),
    timer: serialize(timerMap),
    alarm: serialize(alarmMap),
    units: serialize(unitsMap),
    feedback: serialize(feedbackMap),
    icon: serialize(iconMap),
    device_groups: groupsWithChannels.length > 0 ? JSON.stringify(groupsWithChannels) : null
  };

  const nowStr =
    historySnapshots[0]?.recorded_at ||
    new Date().toISOString().replace('T', ' ').slice(0, 19);

  const historyRows: LabTelemetryRow[] =
    historySnapshots.length > 0
      ? historySnapshots.map((snap, idx) => ({
          ...baseMeta,
          id: -1000 - idx,
          show: snap.show,
          recorded_at: snap.recorded_at
        }))
      : [
          {
            ...baseMeta,
            id: -1000,
            show: liveShow,
            recorded_at: nowStr
          }
        ];

  return {
    ...baseMeta,
    id: -1000,
    show: liveShow,
    recorded_at: nowStr,
    history_rows: historyRows
  };
};

interface LabSandboxPanelProps {
  config: SandboxConfig;
  isRegistered: boolean;
  logs: SandboxLogEntry[];
  onChangeConfig: (next: SandboxConfig) => void;
  onApplyDeviceCode: (code: string) => void;
  onSimulateSamplePacket: () => void;
  onClearLiveValues: () => void;
  onResetDefault: () => void;
}

const METER_UNITS = ['°C', '%', 'V', 'A', 'W', 'kW', 'kWh', 'bar', 'Pa', 'lít', 'm3', 'giây', 'phút'];

const TYPE_META: Record<
  DeviceIconCategory,
  { label: string; color: string; bg: string; border: string }
> = {
  meter: { label: 'Đo lường', color: '#1D58BB', bg: '#EFF6FF', border: '#BFDBFE' },
  control: { label: 'Công tắc', color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
  setup: { label: 'Dải nhiệt độ', color: '#047857', bg: '#ECFDF5', border: '#A7F3D0' },
  timer: { label: 'Hẹn giờ', color: '#7C3AED', bg: '#FAF5FF', border: '#DDD6FE' },
  alarm: { label: 'Cảnh báo', color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' }
};

export const LabSandboxPanel: React.FC<LabSandboxPanelProps> = ({
  config,
  isRegistered,
  logs,
  onChangeConfig,
  onApplyDeviceCode,
  onSimulateSamplePacket,
  onClearLiveValues,
  onResetDefault
}) => {
  const [deviceCodeDraft, setDeviceCodeDraft] = useState(config.deviceCode || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState<boolean>(true);

  useEffect(() => {
    setDeviceCodeDraft(config.deviceCode || '');
  }, [config.deviceCode]);

  // Form thêm nhóm & kênh nhanh
  const [newGroupName, setNewGroupName] = useState('');
  const [newChGroupId, setNewChGroupId] = useState(config.groups[0]?.id || '');
  const [newChType, setNewChType] = useState<DeviceIconCategory>('meter');
  const [newChLabel, setNewChLabel] = useState('');
  const [newChUnit, setNewChUnit] = useState('°C');
  const [newChWithFeedback, setNewChWithFeedback] = useState(false);
  const [newChIconId, setNewChIconId] = useState('thermometer');

  const copyText = (key: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      // ignore
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  const getNextChannelIndex = (): number => {
    let maxIdx = 0;
    config.channels.forEach((c) => {
      const n1 = parseInt(c.channel.replace(/[^0-9]/g, ''), 10) || 0;
      if (n1 > maxIdx) maxIdx = n1;
      if (c.feedbackChannel) {
        const n2 = parseInt(c.feedbackChannel.replace(/[^0-9]/g, ''), 10) || 0;
        if (n2 > maxIdx) maxIdx = n2;
      }
    });
    return maxIdx + 1;
  };

  const handleAddGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    const newGrp: LabDeviceGroupDef = {
      id: `g_sb_${Date.now()}`,
      name: trimmed,
      channels: []
    };
    const next = { ...config, groups: [...config.groups, newGrp] };
    onChangeConfig(next);
    setNewChGroupId(newGrp.id);
    setNewGroupName('');
  };

  const handleDeleteGroup = (groupId: string) => {
    const nextGroups = config.groups.filter((g) => g.id !== groupId);
    const nextChannels = config.channels.filter((c) => c.groupId !== groupId);
    onChangeConfig({ ...config, groups: nextGroups, channels: nextChannels });
    if (newChGroupId === groupId) setNewChGroupId(nextGroups[0]?.id || '');
  };

  const handleAddChannel = () => {
    const nextIdx = getNextChannelIndex();
    const chKey = `m${nextIdx}`;
    const hasFb = (newChType === 'control' || newChType === 'timer') && newChWithFeedback;
    const fbKey = hasFb ? `m${nextIdx + 1}` : undefined;
    const targetGroupId = newChGroupId || config.groups[0]?.id || '';

    const item: SandboxChannelDef = {
      channel: chKey,
      type: newChType,
      label: newChLabel.trim() || `${TYPE_META[newChType].label} ${chKey}`,
      unit: newChType === 'meter' || newChType === 'setup' ? newChUnit.trim() : '',
      iconId: newChIconId || getDeviceIconsByCategory(newChType)[0]?.id || '',
      feedbackChannel: fbKey,
      groupId: targetGroupId
    };
    onChangeConfig({
      ...config,
      channels: [...config.channels, item]
    });
    setNewChLabel('');
  };

  const handleDeleteChannel = (channelKey: string) => {
    onChangeConfig({
      ...config,
      channels: config.channels.filter((c) => c.channel !== channelKey)
    });
  };

  const activeCodeForTopic = config.deviceCode.trim() || '[Mã thiết bị]';
  const pubTopic = `3ahome/telemetry/${activeCodeForTopic}`;
  const subTopic = `3ahome/telemetry/${activeCodeForTopic}/cmd/#`;
  const categoryIcons = getDeviceIconsByCategory(newChType);
  const totalDeclaredChannels = config.channels.reduce(
    (sum, c) => sum + 1 + (c.feedbackChannel ? 1 : 0),
    0
  );

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '16px',
        border: '1.5px solid #93C5FD',
        boxShadow: '0 6px 20px rgba(29, 88, 187, 0.08)',
        marginBottom: '18px',
        flexShrink: 0,
        width: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      {/* Header Sandbox */}
      <div
        style={{
          padding: '12px 16px',
          background: 'linear-gradient(135deg, #EFF6FF 0%, #F8FAFC 100%)',
          borderBottom: '1px solid #DBEAFE',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              backgroundColor: '#1D58BB',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Cpu size={18} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span>Chế độ Sandbox Lab — Giả lập IoTGateway độc lập</span>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  backgroundColor: isRegistered ? '#DCFCE7' : '#FEF3C7',
                  color: isRegistered ? '#15803D' : '#B45309',
                  border: `1px solid ${isRegistered ? '#86EFAC' : '#FDE68A'}`
                }}
              >
                {isRegistered ? '● Đang lắng nghe MQTT thật' : 'Đang kết nối Sandbox...'}
              </span>
            </div>
            <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
              Tương tác 2 chiều trực tiếp với IoTGateway thật qua MQTT Broker • Không tạo dự án • Không trừ kho vật tư • Không ghi rác DB
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onSimulateSamplePacket}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: '1px solid #A7F3D0',
              backgroundColor: '#ECFDF5',
              color: '#047857',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Sparkles size={13} />
            <span>Gửi gói đo mẫu</span>
          </button>
          <button
            type="button"
            onClick={onClearLiveValues}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Trash2 size={13} />
            <span>Xoá dữ liệu đo</span>
          </button>
          <button
            type="button"
            onClick={onResetDefault}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: '1px solid #FECACA',
              backgroundColor: '#FEF2F2',
              color: '#DC2626',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <RotateCcw size={13} />
            <span>Khôi phục mẫu</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBuilder((p) => !p)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid #BFDBFE',
              backgroundColor: '#FFFFFF',
              color: '#1D58BB',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <span>{showBuilder ? 'Thu gọn cấu hình' : 'Mở cấu hình kênh'}</span>
            {showBuilder ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* 2 HÀNG THÔNG TIN IOTGATEWAY & MQTT GIỐNG OPERATELIST */}
      <div
        style={{
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          borderBottom: showBuilder ? '1px solid #E2E8F0' : 'none',
          backgroundColor: '#FFFFFF'
        }}
      >
        {/* Hàng 1: Mã thiết bị | MQTT Broker | Tổng số kênh */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
            padding: '12px 14px',
            backgroundColor: '#f8fafc',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            fontSize: '0.8rem',
            alignItems: 'center'
          }}
        >
          <div>
            <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
              MÃ THIẾT BỊ (DEVICE CODE)
            </div>
            <div style={{ display: 'flex', gap: '5px', marginTop: '4px' }}>
              <input
                type="text"
                value={deviceCodeDraft}
                onChange={(e) => setDeviceCodeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const norm = normalizeSandboxDeviceCode(deviceCodeDraft);
                    if (norm && norm.length >= 2) {
                      setDeviceCodeDraft(norm);
                      onApplyDeviceCode(norm);
                    }
                  }
                }}
                placeholder="Nhập Mã thiết bị"
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  outline: 'none'
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const norm = normalizeSandboxDeviceCode(deviceCodeDraft);
                  if (!norm || norm.length < 2) return;
                  setDeviceCodeDraft(norm);
                  onApplyDeviceCode(norm);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#1D58BB',
                  color: '#ffffff',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                Áp dụng
              </button>
            </div>
          </div>

          <div>
            <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
              MQTT BROKER
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '4px'
              }}
            >
              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1D58BB' }}>
                103.68.85.209 : 1883
              </span>
              <button
                type="button"
                onClick={() => copyText('broker', '103.68.85.209:1883')}
                style={{
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  borderRadius: '5px',
                  padding: '2px 5px',
                  cursor: 'pointer',
                  color: '#334155',
                  display: 'inline-flex',
                  alignItems: 'center'
                }}
                title="Sao chép MQTT Broker"
              >
                {copiedKey === 'broker' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
              </button>
            </div>
          </div>

          <div>
            <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
              TỔNG SỐ KÊNH ĐÃ KHAI BÁO
            </div>
            <div style={{ fontWeight: 700, color: '#059669', marginTop: '4px' }}>
              {totalDeclaredChannels} kênh / 1 thiết bị
            </div>
          </div>
        </div>

        {/* Khung thông số MQTT: Hàng trên (Protocol | Username | Password), Hàng dưới (Topic to Publish | Topic to Subscribe) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            padding: '12px 14px',
            backgroundColor: '#f8fafc',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            fontSize: '0.8rem'
          }}
        >
          {/* Hàng trên: Protocol | Username | Password */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px'
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
                PROTOCOL
              </div>
              <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
                mqtt / tcp
              </div>
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
                USERNAME
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '3px'
                }}
              >
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                  3ahome_gateway
                </span>
                <button
                  type="button"
                  onClick={() => copyText('user', '3ahome_gateway')}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    borderRadius: '5px',
                    padding: '2px 5px',
                    cursor: 'pointer',
                    color: '#334155',
                    display: 'inline-flex',
                    alignItems: 'center'
                  }}
                  title="Sao chép Username"
                >
                  {copiedKey === 'user' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                </button>
              </div>
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
                PASSWORD
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '3px'
                }}
              >
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                  3ahome@2026
                </span>
                <button
                  type="button"
                  onClick={() => copyText('pass', '3ahome@2026')}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    borderRadius: '5px',
                    padding: '2px 5px',
                    cursor: 'pointer',
                    color: '#334155',
                    display: 'inline-flex',
                    alignItems: 'center'
                  }}
                  title="Sao chép Password"
                >
                  {copiedKey === 'pass' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                </button>
              </div>
            </div>
          </div>

          {/* Hàng dưới: Topic to Publish | Topic to Subscribe */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '12px',
              paddingTop: '10px',
              borderTop: '1px solid #e2e8f0'
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
                TOPIC TO PUBLISH
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '3px'
                }}
              >
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    color: '#1D58BB',
                    wordBreak: 'break-all'
                  }}
                >
                  {pubTopic}
                </span>
                <button
                  type="button"
                  onClick={() => copyText('pub', pubTopic)}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    borderRadius: '5px',
                    padding: '2px 5px',
                    cursor: 'pointer',
                    color: '#334155',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0
                  }}
                  title="Sao chép Topic to Publish"
                >
                  {copiedKey === 'pub' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                </button>
              </div>
            </div>

            <div>
              <div style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: 600 }}>
                TOPIC TO SUBSCRIBE
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginTop: '3px'
                }}
              >
                <span
                  style={{
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    color: '#0f766e',
                    wordBreak: 'break-all'
                  }}
                >
                  {subTopic}
                </span>
                <button
                  type="button"
                  onClick={() => copyText('sub', subTopic)}
                  style={{
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    borderRadius: '5px',
                    padding: '2px 5px',
                    cursor: 'pointer',
                    color: '#334155',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0
                  }}
                  title="Sao chép Topic to Subscribe"
                >
                  {copiedKey === 'sub' ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hàng 2: Cấu hình nhanh nhóm + thêm/xoá kênh + nhật ký MQTT */}
      {showBuilder && (
        <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '12px', backgroundColor: '#F8FAFC' }}>
          {/* Quản lý nhóm nhanh */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Nhóm thử nghiệm:</span>
            {config.groups.map((g) => (
              <span
                key={g.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#1D58BB'
                }}
              >
                <span>{g.name}</span>
                {config.groups.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(g.id)}
                    style={{ border: 'none', background: 'transparent', color: '#DC2626', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                    title={`Xoá nhóm ${g.name}`}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </span>
            ))}
            <div style={{ display: 'inline-flex', gap: '5px', alignItems: 'center' }}>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddGroup();
                }}
                placeholder="Tên nhóm mới..."
                style={{
                  padding: '4px 8px',
                  borderRadius: '7px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12px',
                  width: '140px',
                  outline: 'none'
                }}
              />
              <button
                type="button"
                onClick={handleAddGroup}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '4px 9px',
                  borderRadius: '7px',
                  border: '1px solid #1D58BB',
                  backgroundColor: '#FFFFFF',
                  color: '#1D58BB',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Plus size={13} />
                <span>Thêm nhóm</span>
              </button>
            </div>
          </div>

          {/* Form thêm kênh nhanh (Đủ 5 loại + Đơn vị + Phản hồi + Icon) */}
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E2E8F0',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              <select
                value={newChGroupId}
                onChange={(e) => setNewChGroupId(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: '7px', border: '1px solid #CBD5E1', fontSize: '12px', fontWeight: 600 }}
              >
                {config.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              <select
                value={newChType}
                onChange={(e) => {
                  const t = e.target.value as DeviceIconCategory;
                  setNewChType(t);
                  setNewChIconId(getDeviceIconsByCategory(t)[0]?.id || '');
                  if (t === 'setup') setNewChUnit('°C');
                }}
                style={{
                  padding: '6px 8px',
                  borderRadius: '7px',
                  border: `1px solid ${TYPE_META[newChType].border}`,
                  backgroundColor: TYPE_META[newChType].bg,
                  color: TYPE_META[newChType].color,
                  fontSize: '12px',
                  fontWeight: 700
                }}
              >
                <option value="meter">Đo lường</option>
                <option value="control">Công tắc</option>
                <option value="setup">Dải nhiệt độ</option>
                <option value="timer">Hẹn giờ</option>
                <option value="alarm">Cảnh báo</option>
              </select>

              <input
                type="text"
                value={newChLabel}
                onChange={(e) => setNewChLabel(e.target.value)}
                placeholder={`Tên kênh (m${getNextChannelIndex()})...`}
                style={{ flex: 1, minWidth: '150px', padding: '6px 9px', borderRadius: '7px', border: '1px solid #CBD5E1', fontSize: '12px', outline: 'none' }}
              />

              {(newChType === 'meter' || newChType === 'setup') && (
                <select
                  value={newChUnit}
                  onChange={(e) => setNewChUnit(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: '7px', border: '1px solid #CBD5E1', fontSize: '12px', fontWeight: 600 }}
                >
                  {(newChType === 'setup' ? ['°C'] : METER_UNITS).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              )}

              {(newChType === 'control' || newChType === 'timer') && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 600, color: '#0F766E', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={newChWithFeedback}
                    onChange={(e) => setNewChWithFeedback(e.target.checked)}
                  />
                  <span>Có phản hồi (+m{getNextChannelIndex() + 1})</span>
                </label>
              )}

              <button
                type="button"
                onClick={handleAddChannel}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '7px',
                  border: 'none',
                  backgroundColor: '#1D58BB',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Plus size={14} />
                <span>Thêm kênh m{getNextChannelIndex()}</span>
              </button>
            </div>

            {/* Chọn icon trực quan (chỉ hiển thị icon) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748B' }}>Icon:</span>
              {categoryIcons.map((ic) => {
                const IcComp = ic.Icon;
                const active = newChIconId === ic.id;
                const theme = TYPE_META[newChType];
                return (
                  <button
                    key={ic.id}
                    type="button"
                    title={ic.label}
                    aria-label={ic.label}
                    onClick={() => setNewChIconId(ic.id)}
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '7px',
                      border: active ? `2px solid ${theme.color}` : `1px solid ${theme.border}`,
                      backgroundColor: active ? theme.bg : '#FFFFFF',
                      color: theme.color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <IcComp size={15} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Danh sách kênh đã khai báo trong Sandbox */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {config.channels.map((ch) => {
              const meta = TYPE_META[ch.type];
              const icDef = getDeviceIconById(ch.iconId);
              const IcComp = icDef?.Icon;
              return (
                <div
                  key={ch.channel}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 8px',
                    borderRadius: '8px',
                    backgroundColor: '#FFFFFF',
                    border: `1px solid ${meta.border}`,
                    fontSize: '11.5px'
                  }}
                >
                  <span style={{ fontWeight: 700, color: meta.color, backgroundColor: meta.bg, padding: '1px 5px', borderRadius: '4px', fontSize: '10.5px' }}>
                    {meta.label}
                  </span>
                  {IcComp && <IcComp size={13} color={meta.color} />}
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0F172A' }}>
                    {ch.channel}
                    {ch.feedbackChannel ? `+${ch.feedbackChannel}` : ''}
                  </span>
                  <span style={{ color: '#334155', fontWeight: 600 }}>{ch.label}</span>
                  {ch.unit && (
                    <span style={{ color: '#64748B', fontSize: '10.5px' }}>({ch.unit})</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteChannel(ch.channel)}
                    style={{ border: 'none', background: 'transparent', color: '#DC2626', cursor: 'pointer', padding: '0 2px', display: 'inline-flex' }}
                    title={`Xoá kênh ${ch.channel}`}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Nhật ký gói MQTT Sandbox realtime (5 gói gần nhất) */}
          {logs.length > 0 && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '9px',
                backgroundColor: '#0F172A',
                color: '#E2E8F0',
                fontFamily: 'monospace',
                fontSize: '11px',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#38BDF8', fontWeight: 700, marginBottom: '2px' }}>
                <Radio size={12} />
                <span>Nhật ký MQTT Sandbox realtime (mới nhất)</span>
              </div>
              {logs.slice(0, 5).map((log) => (
                <div key={log.id} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span style={{ color: '#94A3B8' }}>[{log.time}]</span>{' '}
                  <span style={{ color: log.direction === 'IN' ? '#4ADE80' : '#FBBF24', fontWeight: 700 }}>
                    {log.direction === 'IN' ? '← NHẬN' : '→ GỬI'}
                  </span>{' '}
                  <span style={{ color: '#93C5FD' }}>{log.topic}</span>{' '}
                  <span>{log.payload}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LabSandboxPanel;
