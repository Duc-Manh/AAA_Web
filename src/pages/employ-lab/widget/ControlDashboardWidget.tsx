import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MapPin,
  Minus,
  Plus,
  Sliders
} from 'lucide-react';
import type { LabTelemetryRow } from './MainDashboardWidget';
import {
  parseMeterMapping,
  extractMValuesFromRow,
  parseLabDeviceGroups
} from './MainDashboardWidget';
import { getDeviceIconById } from '../../../constants/deviceIcons';

export interface ControlDashboardWidgetProps {
  projectName: string;
  address: string;
  isGwOnline: boolean;
  devices: LabTelemetryRow[];
  sandboxMode?: boolean;
  onSandboxCommand?: (channel: string, value: number) => void;
  onCommandSent?: (msg: string) => void;
  onRefreshData?: () => void;
}

interface ControlCardItem {
  code: string;
  targetDeviceCode: string;
  channel: string;
  name: string;
  room: string;
  groupId: string;
  groupTitle: string;
  category: 'fan' | 'temp';
  unit: string;
  iconId?: string;
  feedbackChannel: string;
  feedbackOn: boolean | null;
  inControl: boolean;
  initialBool: boolean;
  initialTemp: number;
}

const channelIndex = (ch: string): number => parseInt(ch.replace(/[^0-9]/g, ''), 10) || 0;

export const ControlDashboardWidget: React.FC<ControlDashboardWidgetProps> = ({
  projectName,
  address,
  isGwOnline,
  devices,
  sandboxMode = false,
  onSandboxCommand,
  onCommandSent,
  onRefreshData
}) => {
  const [deviceStates, setDeviceStates] = useState<Record<string, boolean>>({});
  const [deviceTemps, setDeviceTemps] = useState<Record<string, number>>({});
  const userCommandLockRef = useRef<
    Record<string, { boolVal?: boolean; tempVal?: number; until: number }>
  >({});

  // Dựng danh sách thẻ điều khiển từ cột control, setup, feedback, units, icon & device_groups bảng telemetry_data
  const controlCards = useMemo<ControlCardItem[]>(() => {
    const cards: ControlCardItem[] = [];

    devices.forEach((dev, idx) => {
      const devCode = String(dev.device_code || `DEV_${idx + 1}`).trim().toUpperCase();
      const areaName = String(dev.floor || dev.project_name || 'Khu vực chính').trim();

      const historyRows: LabTelemetryRow[] =
        Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];

      const controlMap: Record<string, string> = {};
      const collectCtrl = (rawControl: any) => {
        const parsed = parseMeterMapping(rawControl);
        Object.entries(parsed).forEach(([k, v]) => {
          if (!(k in controlMap) || (controlMap[k] === '' && v !== '')) {
            controlMap[k] = v;
          }
        });
      };
      collectCtrl(dev.control);
      historyRows.forEach((r) => collectCtrl(r.control));

      const setupMap: Record<string, string> = {};
      const collectSetup = (rawSetup: any) => {
        const parsed = parseMeterMapping(rawSetup);
        Object.entries(parsed).forEach(([k, v]) => {
          if (!(k in setupMap) || (setupMap[k] === '' && v !== '')) {
            setupMap[k] = v;
          }
        });
        if (Object.keys(parsed).length === 0 && typeof rawSetup === 'string') {
          const trimmed = rawSetup.trim();
          if (
            trimmed !== '' &&
            trimmed !== '{}' &&
            trimmed !== '[]' &&
            trimmed.toLowerCase() !== 'null' &&
            trimmed.toLowerCase() !== 'undefined'
          ) {
            if (!('m1' in setupMap)) {
              setupMap['m1'] = trimmed;
            }
          }
        }
      };
      collectSetup(dev.setup);
      historyRows.forEach((r) => collectSetup(r.setup));

      const iconMap: Record<string, string> = {};
      const unitsMap: Record<string, string> = {};
      const feedbackMap: Record<string, string> = {};
      let groupsRaw: any = dev.device_groups;

      const collectExtra = (r: LabTelemetryRow) => {
        Object.entries(parseMeterMapping(r.icon)).forEach(([k, v]) => {
          if (v && !iconMap[k]) iconMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.units)).forEach(([k, v]) => {
          if (v && !unitsMap[k]) unitsMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.feedback)).forEach(([k, v]) => {
          if (v && !feedbackMap[k]) feedbackMap[k] = v;
        });
        if (!groupsRaw && r.device_groups) groupsRaw = r.device_groups;
      };
      collectExtra(dev);
      historyRows.forEach(collectExtra);

      const deviceGroups = parseLabDeviceGroups(groupsRaw);
      const resolveGroupForChannel = (ch: string): { id: string; title: string } => {
        const lk = ch.toLowerCase();
        const found = deviceGroups.find((g) => g.channels.includes(lk));
        if (found) return { id: `${devCode}_${found.id}`, title: found.name };
        return {
          id: `${devCode}___ungrouped__`,
          title: deviceGroups.length === 0 ? areaName : 'Thiết bị chưa phân nhóm'
        };
      };

      // Gộp giá trị kênh từ hàng mới nhất về cũ để giữ nguyên trạng thái ON/OFF đã chốt
      const allRowsToScan: LabTelemetryRow[] = [dev, ...historyRows.filter((r) => r !== dev)];
      const mergedChannelNums: Record<string, number> = {};
      allRowsToScan.forEach((row) => {
        const rowVals = extractMValuesFromRow(row);
        Object.entries(rowVals).forEach(([k, rv]) => {
          const lk = k.trim().toLowerCase();
          if (lk in mergedChannelNums) return;
          const n =
            typeof rv === 'number'
              ? rv
              : rv !== null && rv !== undefined && String(rv).trim() !== ''
                ? Number(String(rv).trim())
                : NaN;
          if (!Number.isNaN(n)) {
            mergedChannelNums[lk] = n;
          }
        });
      });

      const sortedChannels = Object.keys(controlMap).sort((a, b) => channelIndex(a) - channelIndex(b));

      sortedChannels.forEach((channel) => {
        const validNum = channel in mergedChannelNums ? mergedChannelNums[channel] : null;
        const label = (controlMap[channel] || '').trim();
        const lowerLabel = label.toLowerCase();

        const isExplicitFan =
          lowerLabel.includes('điều khiển quạt') ||
          lowerLabel.includes('on/off') ||
          lowerLabel.includes('quạt') ||
          lowerLabel.includes('công tắc') ||
          lowerLabel.includes('bật') ||
          lowerLabel.includes('tắt') ||
          lowerLabel.includes('đèn') ||
          lowerLabel.includes('van') ||
          lowerLabel.includes('bơm') ||
          lowerLabel.includes('rèm') ||
          lowerLabel.includes('cửa') ||
          lowerLabel.includes('khóa');

        const isExplicitTemp =
          lowerLabel.includes('cài đặt nhiệt độ') ||
          lowerLabel.includes('nhiệt độ') ||
          lowerLabel.includes('temp') ||
          lowerLabel.includes('°c') ||
          lowerLabel.includes('độ c');

        const isTempCtrl =
          isExplicitTemp || (!isExplicitFan && validNum !== null && validNum !== 0 && validNum !== 1);

        const rawFb = (feedbackMap[channel] || '').trim().toLowerCase();
        const feedbackChannel = /^m\d+$/i.test(rawFb) ? rawFb : '';
        const feedbackOn =
          feedbackChannel && feedbackChannel in mergedChannelNums
            ? mergedChannelNums[feedbackChannel] > 0
            : null;

        const grp = resolveGroupForChannel(channel);
        const cardCode = `${devCode}_${channel}`;
        const displayLabel = label !== '' ? label : channel;

        cards.push({
          code: cardCode,
          targetDeviceCode: devCode,
          channel,
          name: displayLabel,
          room: areaName,
          groupId: grp.id,
          groupTitle: grp.title,
          category: isTempCtrl ? 'temp' : 'fan',
          unit: (unitsMap[channel] || '').trim(),
          iconId: iconMap[channel] || '',
          feedbackChannel,
          feedbackOn,
          inControl: true,
          initialBool: (validNum ?? 0) > 0,
          initialTemp: Math.min(Math.max(Math.round(validNum ?? 24), 0), 50)
        });
      });

      const sortedSetupChannels = Object.keys(setupMap).sort((a, b) => channelIndex(a) - channelIndex(b));

      sortedSetupChannels.forEach((channel) => {
        const validNum = channel in mergedChannelNums ? mergedChannelNums[channel] : null;
        const label = (setupMap[channel] || '').trim();
        const displayLabel = label !== '' ? label : channel;
        const grp = resolveGroupForChannel(channel);
        const cardCode =
          channel in controlMap ? `${devCode}_setup_${channel}` : `${devCode}_${channel}`;

        cards.push({
          code: cardCode,
          targetDeviceCode: devCode,
          channel,
          name: displayLabel,
          room: areaName,
          groupId: grp.id,
          groupTitle: grp.title,
          category: 'temp',
          unit: (unitsMap[channel] || '').trim() || '°C',
          iconId: iconMap[channel] || '',
          feedbackChannel: '',
          feedbackOn: null,
          inControl: true,
          initialBool: true,
          initialTemp: Math.min(Math.max(Math.round(validNum ?? 24), 0), 50)
        });
      });
    });

    return cards.filter((c) => c.inControl);
  }, [devices]);

  // Lắng nghe sự kiện lệnh điều khiển thực sự (is_control_command === true) qua WebSocket để đồng bộ 2 chiều giữa EmployLab / DashLab / AAA_Mobile
  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      const isLocal =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = isLocal
        ? `ws://${window.location.hostname}:5000/ws`
        : `${wsProtocol}//${window.location.host}/ws`;
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const isValidEvent = sandboxMode
            ? msg.type === 'LAB_SANDBOX_TELEMETRY' && msg.is_control_command === true && msg.device_code
            : msg.type === 'TELEMETRY_DATA_SAVED' && msg.is_control_command === true && msg.device_code;
          if (isValidEvent) {
            const devCode = String(msg.device_code).trim().toUpperCase();
            if (msg.control_channel !== undefined && msg.control_value !== undefined) {
              const lk = String(msg.control_channel).trim().toLowerCase();
              const num = Number(msg.control_value);
              if (/^m\d+$/i.test(lk) && !Number.isNaN(num)) {
                const key = `${devCode}_${lk}`;
                const setupKey = `${devCode}_setup_${lk}`;
                const clampedTemp = Math.min(Math.max(Math.round(num), 0), 50);
                setDeviceStates((prev) => ({ ...prev, [key]: num > 0 }));
                setDeviceTemps((prev) => ({
                  ...prev,
                  [key]: clampedTemp,
                  [setupKey]: clampedTemp
                }));
              }
              return;
            }
            const showMap = typeof msg.show === 'object' && msg.show ? msg.show : {};
            setDeviceStates((prev) => {
              const next = { ...prev };
              Object.entries(showMap).forEach(([ch, val]) => {
                const lk = ch.trim().toLowerCase();
                if (/^m\d+$/i.test(lk)) {
                  const num = Number(val);
                  if (!Number.isNaN(num)) {
                    next[`${devCode}_${lk}`] = num > 0;
                  }
                }
              });
              return next;
            });
            setDeviceTemps((prev) => {
              const next = { ...prev };
              Object.entries(showMap).forEach(([ch, val]) => {
                const lk = ch.trim().toLowerCase();
                if (/^m\d+$/i.test(lk)) {
                  const num = Number(val);
                  if (!Number.isNaN(num)) {
                    const clampedTemp = Math.min(Math.max(Math.round(num), 0), 50);
                    next[`${devCode}_${lk}`] = clampedTemp;
                    next[`${devCode}_setup_${lk}`] = clampedTemp;
                  }
                }
              });
              return next;
            });
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
    return () => {
      if (ws) ws.close();
    };
  }, [sandboxMode]);

  // Đồng bộ giá trị từ dữ liệu telemetry_data nhưng tôn trọng khoá thao tác của người dùng
  useEffect(() => {
    const now = Date.now();
    setDeviceStates((prev) => {
      const next = { ...prev };
      controlCards.forEach((c) => {
        const lock = userCommandLockRef.current[c.code];
        if (lock && lock.until > now && typeof lock.boolVal === 'boolean') {
          next[c.code] = lock.boolVal;
          return;
        }
        next[c.code] = c.category === 'fan' ? c.initialBool : true;
      });
      return next;
    });
    setDeviceTemps((prev) => {
      const next = { ...prev };
      controlCards.forEach((c) => {
        const lock = userCommandLockRef.current[c.code];
        if (lock && lock.until > now && typeof lock.tempVal === 'number') {
          next[c.code] = lock.tempVal;
          return;
        }
        if (c.category === 'temp') {
          next[c.code] = c.initialTemp;
        }
      });
      return next;
    });
  }, [controlCards]);

  // Gửi lệnh điều khiển kiểu number (0/1 hoặc 0..50) qua API /api/device-control (hoặc /api/lab-sandbox/command khi ở chế độ Sandbox)
  const sendControlCommand = async (
    targetDeviceCode: string,
    channel: string,
    value: number,
    toastLabel: string
  ) => {
    const endpoint = sandboxMode ? '/api/lab-sandbox/command' : '/api/device-control';
    if (sandboxMode && onSandboxCommand) {
      onSandboxCommand(channel.trim().toLowerCase(), value);
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_code: targetDeviceCode.trim().toUpperCase(),
          channel: channel.trim().toLowerCase(),
          value
        })
      });
      if (res.ok) {
        if (onCommandSent) onCommandSent(toastLabel);
        if (!sandboxMode && onRefreshData) onRefreshData();
      }
    } catch {
      if (onCommandSent) onCommandSent(toastLabel);
    }
  };

  const handleToggleDevice = (card: ControlCardItem) => {
    const currentVal = deviceStates[card.code] ?? card.initialBool;
    const nextVal = !currentVal;
    const numericPayload = nextVal ? 1 : 0;

    userCommandLockRef.current[card.code] = {
      boolVal: nextVal,
      until: Date.now() + 6000
    };
    setDeviceStates((prev) => ({ ...prev, [card.code]: nextVal }));
    sendControlCommand(
      card.targetDeviceCode,
      card.channel,
      numericPayload,
      `Đã gửi [${card.targetDeviceCode}/${card.channel}] = ${numericPayload} (${nextVal ? 'ON' : 'OFF'} - ${card.name})`
    );
  };

  const handleSetTemperature = (card: ControlCardItem, newTemp: number, commit: boolean) => {
    const clamped = Math.min(Math.max(Math.round(newTemp), 0), 50);
    userCommandLockRef.current[card.code] = {
      tempVal: clamped,
      until: Date.now() + 6000
    };
    setDeviceTemps((prev) => ({ ...prev, [card.code]: clamped }));
    if (commit) {
      sendControlCommand(
        card.targetDeviceCode,
        card.channel,
        clamped,
        `Đã gửi [${card.targetDeviceCode}/${card.channel}] = ${clamped} (${card.name}: ${clamped}${card.unit || '°C'})`
      );
    }
  };

  // Nhóm các thẻ điều khiển theo device_groups giống hệt control_dashboard_screen.dart
  const groupedSections = useMemo(() => {
    const map = new Map<string, { id: string; title: string; items: ControlCardItem[] }>();
    controlCards.forEach((c) => {
      if (!map.has(c.groupId)) {
        map.set(c.groupId, { id: c.groupId, title: c.groupTitle, items: [] });
      }
      map.get(c.groupId)!.items.push(c);
    });
    return Array.from(map.values());
  }, [controlCards]);

  const activeCount = controlCards.filter((c) =>
    c.category === 'temp' ? true : (deviceStates[c.code] ?? c.initialBool)
  ).length;
  const offCount = Math.max(0, controlCards.length - activeCount);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* 1. Banner thông tin dự án & trạng thái Gateway */}
      <div
        style={{
          width: '100%',
          padding: '14px 16px',
          borderRadius: '16px',
          background: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 55%, #1D58BB 100%)',
          boxShadow: '0 6px 14px rgba(29, 88, 187, 0.25)',
          boxSizing: 'border-box',
          color: '#FFFFFF'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px'
          }}
        >
          <span
            title={projectName}
            style={{
              fontSize: '14.5px',
              fontWeight: 700,
              color: '#FFFFFF',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {projectName}
          </span>
          <div
            style={{
              padding: '3px 9px',
              borderRadius: '20px',
              backgroundColor: isGwOnline
                ? 'rgba(22, 163, 74, 0.2)'
                : 'rgba(239, 68, 68, 0.2)',
              border: `1px solid ${
                isGwOnline ? 'rgba(22, 163, 74, 0.4)' : 'rgba(239, 68, 68, 0.4)'
              }`,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: isGwOnline ? '#22C55E' : '#EF4444'
              }}
            />
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                color: isGwOnline ? '#86EFAC' : '#FCA5A5'
              }}
            >
              {isGwOnline ? 'Gateway Online' : 'Gateway Offline'}
            </span>
          </div>
        </div>

        <div
          style={{
            marginTop: '5px',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11.5px',
            color: '#CBD5E1'
          }}
        >
          <MapPin size={12} color="#93C5FD" />
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {address}
          </span>
        </div>

        <div
          style={{
            margin: '11px 0 9px',
            height: '1px',
            backgroundColor: 'rgba(255, 255, 255, 0.12)'
          }}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11.5px'
          }}
        >
          <span style={{ color: '#E2E8F0' }}>Tổng: {controlCards.length} thiết bị</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#4ADE80' }} />
              {activeCount} Đang bật
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#94A3B8' }} />
              {offCount} Đang tắt
            </span>
          </div>
        </div>
      </div>

      {/* 2. Khung nhóm Điều khiển giống hệt control_dashboard_screen.dart */}
      {groupedSections.length === 0 ? (
        <div
          style={{
            width: '100%',
            padding: '28px 16px',
            backgroundColor: '#FFFFFF',
            borderRadius: '13px',
            border: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            boxSizing: 'border-box'
          }}
        >
          <Sliders size={36} color="#94A3B8" />
          <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
            Chưa có thiết bị điều khiển
          </span>
          <span style={{ fontSize: '12px', color: '#64748B', textAlign: 'center' }}>
            Chưa có kênh nào được khai báo trong cột control hoặc setup.
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {groupedSections.map((group) => (
            <div key={group.id} style={{ position: 'relative', paddingTop: '10px' }}>
              <div
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '0px',
                  zIndex: 1,
                  backgroundColor: '#F8FAFC',
                  padding: '0 6px',
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#1D58BB',
                  lineHeight: '20px'
                }}
              >
                {group.title}
              </div>
              <div
                style={{
                  width: '100%',
                  padding: '16px 8px 8px 8px',
                  borderRadius: '12px',
                  border: '1.2px solid #93C5FD',
                  backgroundColor: '#F8FAFC',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  boxSizing: 'border-box'
                }}
              >
                {group.items.map((card) => {
                  const activeColor = '#1D58BB';
                  const hasCustomName =
                    card.name.trim() !== '' &&
                    card.name.toLowerCase() !== card.channel.toLowerCase();

                  // Thẻ 1: Công tắc ON/OFF (Switch + trạng thái phản hồi feedback)
                  if (card.category === 'fan') {
                    const isOn = deviceStates[card.code] ?? card.initialBool;
                    const hasFeedback = Boolean(card.feedbackChannel);
                    const fbOn = card.feedbackOn;
                    const lock = userCommandLockRef.current[card.code];
                    const isLocked = Boolean(lock && lock.until > Date.now());
                    const isMismatch = hasFeedback && fbOn !== null && !isLocked && isOn !== fbOn;

                    const badgeLabel = hasFeedback
                      ? isMismatch
                        ? 'LỖI PHẢN HỒI'
                        : fbOn === true
                          ? 'ĐANG CHẠY'
                          : fbOn === false
                            ? 'ĐANG DỪNG'
                            : 'CHỜ PHẢN HỒI'
                      : isOn
                        ? 'BẬT'
                        : 'TẮT';
                    const badgeColor =
                      isMismatch || badgeLabel === 'BẬT' ? '#DC2626' : '#1D58BB';

                    const iconDef = getDeviceIconById(card.iconId);
                    const CardIcon = iconDef?.Icon;

                    return (
                      <div
                        key={card.code}
                        style={{
                          width: '100%',
                          padding: '10px',
                          backgroundColor: '#FFFFFF',
                          borderRadius: '11px',
                          border: `1px solid ${
                            isMismatch ? '#FCA5A5' : isOn ? '#93C5FD' : '#E2E8F0'
                          }`,
                          boxShadow: '0 1.5px 5px rgba(0, 0, 0, 0.02)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          boxSizing: 'border-box'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                          {CardIcon && (
                            <div
                              title={iconDef?.label}
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '9px',
                                backgroundColor: isMismatch
                                  ? '#FEF2F2'
                                  : isOn
                                    ? '#FEF3C7'
                                    : '#F1F5F9',
                                border: `1px solid ${
                                  isMismatch ? '#FCA5A5' : isOn ? '#FDE68A' : '#E2E8F0'
                                }`,
                                color: isMismatch
                                  ? '#DC2626'
                                  : isOn
                                    ? '#D97706'
                                    : '#64748B',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              <CardIcon size={18} />
                            </div>
                          )}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                              <span>{card.name}</span>
                              {hasCustomName && (
                                <span
                                  style={{
                                    marginLeft: '6px',
                                    fontSize: '11.5px',
                                    fontWeight: 500,
                                    color: '#94A3B8',
                                    fontFamily: 'monospace'
                                  }}
                                >
                                  {card.channel}
                                </span>
                              )}
                            </div>
                            {hasFeedback && (
                              <div
                                style={{
                                  marginTop: '2px',
                                  fontSize: '10.5px',
                                  fontWeight: isMismatch ? 700 : 500,
                                  color: isMismatch ? '#DC2626' : '#475569'
                                }}
                              >
                                Phản hồi: {card.feedbackChannel}
                              </div>
                            )}
                          </div>
                        </div>

                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            color: badgeColor,
                            whiteSpace: 'nowrap',
                            flexShrink: 0
                          }}
                        >
                          {badgeLabel}
                        </span>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          onClick={() => handleToggleDevice(card)}
                          style={{
                            width: '44px',
                            height: '25px',
                            borderRadius: '13px',
                            border: 'none',
                            padding: '2.5px',
                            backgroundColor: isOn ? 'rgba(29, 88, 187, 0.35)' : '#CBD5E1',
                            cursor: 'pointer',
                            position: 'relative',
                            transition: 'background-color 0.2s ease',
                            flexShrink: 0
                          }}
                        >
                          <span
                            style={{
                              display: 'block',
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              backgroundColor: isOn ? activeColor : '#FFFFFF',
                              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
                              transform: isOn ? 'translateX(19px)' : 'translateX(0)',
                              transition: 'transform 0.2s ease, background-color 0.2s ease'
                            }}
                          />
                        </button>
                      </div>
                    );
                  }

                  // Thẻ 2: Thanh trượt Cài đặt dải nhiệt độ (0°C - 50°C)
                  const currentTemp = Math.min(
                    Math.max(deviceTemps[card.code] ?? card.initialTemp, 0),
                    50
                  );
                  const unitSuffix = card.unit || '°C';
                  const tempIconDef = getDeviceIconById(card.iconId);
                  const TempCardIcon = tempIconDef?.Icon;

                  return (
                    <div
                      key={card.code}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        backgroundColor: '#FFFFFF',
                        borderRadius: '11px',
                        border: '1px solid #BFDBFE',
                        boxShadow: '0 1.5px 5px rgba(0, 0, 0, 0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        boxSizing: 'border-box'
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                          {TempCardIcon && (
                            <div
                              title={tempIconDef?.label}
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '9px',
                                backgroundColor: '#ECFDF5',
                                border: '1px solid #A7F3D0',
                                color: '#059669',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              <TempCardIcon size={18} />
                            </div>
                          )}
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A', minWidth: 0 }}>
                            <span>{card.name}</span>
                            {hasCustomName && (
                              <span
                                style={{
                                  marginLeft: '6px',
                                  fontSize: '11.5px',
                                  fontWeight: 500,
                                  color: '#94A3B8',
                                  fontFamily: 'monospace'
                                }}
                              >
                                {card.channel}
                              </span>
                            )}
                          </div>
                        </div>
                        <div
                          style={{
                            padding: '4px 9px',
                            borderRadius: '9px',
                            backgroundColor: '#EFF6FF',
                            border: '1px solid #BFDBFE',
                            color: activeColor,
                            fontSize: '12px',
                            fontWeight: 800,
                            flexShrink: 0
                          }}
                        >
                          {currentTemp}{unitSuffix}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          disabled={currentTemp <= 0}
                          onClick={() => handleSetTemperature(card, currentTemp - 1, true)}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '7px',
                            border: '1px solid #E2E8F0',
                            backgroundColor: '#F8FAFC',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: currentTemp > 0 ? 'pointer' : 'not-allowed',
                            color: currentTemp > 0 ? activeColor : '#CBD5E1',
                            flexShrink: 0
                          }}
                        >
                          <Minus size={13} />
                        </button>
                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#64748B', flexShrink: 0 }}>
                          0{unitSuffix}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={50}
                          step={1}
                          value={currentTemp}
                          onChange={(e) => handleSetTemperature(card, Number(e.target.value), false)}
                          onMouseUp={(e) =>
                            handleSetTemperature(card, Number((e.target as HTMLInputElement).value), true)
                          }
                          onTouchEnd={(e) =>
                            handleSetTemperature(card, Number((e.target as HTMLInputElement).value), true)
                          }
                          style={{ flex: 1, accentColor: activeColor, cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#64748B', flexShrink: 0 }}>
                          50{unitSuffix}
                        </span>
                        <button
                          type="button"
                          disabled={currentTemp >= 50}
                          onClick={() => handleSetTemperature(card, currentTemp + 1, true)}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '7px',
                            border: '1px solid #E2E8F0',
                            backgroundColor: '#F8FAFC',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: currentTemp < 50 ? 'pointer' : 'not-allowed',
                            color: currentTemp < 50 ? activeColor : '#CBD5E1',
                            flexShrink: 0
                          }}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ControlDashboardWidget;
