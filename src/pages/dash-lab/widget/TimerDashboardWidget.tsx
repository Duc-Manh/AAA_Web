import React, { useState, useMemo, useEffect } from 'react';
import { CalendarClock, Clock } from 'lucide-react';
import type { LabTelemetryRow } from './MainDashboardWidget';
import {
  parseMeterMapping,
  extractMValuesFromRow,
  parseLabDeviceGroups
} from './MainDashboardWidget';
import { getDeviceIconById } from '../../../constants/deviceIcons';

export interface TimerDashboardWidgetProps {
  devices: LabTelemetryRow[];
  sandboxMode?: boolean;
  onSandboxCommand?: (channel: string, value: number) => void;
  onCommandSent?: (msg: string) => void;
  onRefreshData?: () => void;
}

interface TimerCardItem {
  code: string;
  targetDeviceCode: string;
  channel: string;
  displayName: string;
  iconId: string;
  initialEnabled: boolean;
}

interface TimerGroupSection {
  id: string;
  title: string;
  items: TimerCardItem[];
}

const channelIndex = (ch: string): number => parseInt(ch.replace(/[^0-9]/g, ''), 10) || 0;

export const TimerDashboardWidget: React.FC<TimerDashboardWidgetProps> = ({
  devices,
  sandboxMode = false,
  onSandboxCommand,
  onCommandSent,
  onRefreshData
}) => {
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>({});

  // Xây dựng các khung nhóm Lịch vận hành giống hệt calendar_dashboard_screen.dart
  const timerGroups = useMemo<TimerGroupSection[]>(() => {
    const sections: TimerGroupSection[] = [];

    devices.forEach((dev, idx) => {
      const devCode = String(dev.device_code || `DEV_${idx + 1}`).trim().toUpperCase();
      const devName = String(dev.device_name || devCode).trim();
      const areaName =
        String(dev.floor || '').trim() || String(dev.project_name || '').trim() || devName;
      const historyRows: LabTelemetryRow[] =
        Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];

      const timerMap: Record<string, string> = {};
      const iconMap: Record<string, string> = {};
      let groupsRaw: any = dev.device_groups;

      const collectMeta = (r: LabTelemetryRow) => {
        Object.entries(parseMeterMapping(r.timer)).forEach(([k, v]) => {
          if (!(k in timerMap) || (timerMap[k] === '' && v !== '')) timerMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.icon)).forEach(([k, v]) => {
          if (v && !iconMap[k]) iconMap[k] = v;
        });
        if (!groupsRaw && r.device_groups) groupsRaw = r.device_groups;
      };

      collectMeta(dev);
      historyRows.forEach(collectMeta);
      if (Object.keys(timerMap).length === 0) return;

      const latestVals: Record<string, any> = {};
      [dev, ...historyRows.filter((r) => r !== dev)].forEach((r) => {
        const vals = extractMValuesFromRow(r);
        Object.entries(vals).forEach(([k, v]) => {
          const lk = k.toLowerCase();
          if (!(lk in latestVals)) latestVals[lk] = v;
        });
      });

      const cardByChannel: Record<string, TimerCardItem> = {};
      Object.keys(timerMap)
        .sort((a, b) => channelIndex(a) - channelIndex(b))
        .forEach((channel) => {
          const label = (timerMap[channel] || '').trim();
          const rawVal = latestVals[channel];
          const numVal = rawVal !== undefined && rawVal !== null ? Number(rawVal) : 0;
          cardByChannel[channel] = {
            code: `${devCode}_${channel}`,
            targetDeviceCode: devCode,
            channel,
            displayName: label || channel,
            iconId: (iconMap[channel] || '').trim(),
            initialEnabled: !Number.isNaN(numVal) && numVal > 0
          };
        });

      const deviceGroups = parseLabDeviceGroups(groupsRaw);
      const assigned = new Set<string>();

      deviceGroups.forEach((grp) => {
        const grpChannels = grp.channels
          .filter((ch) => ch in cardByChannel)
          .sort((a, b) => channelIndex(a) - channelIndex(b));
        if (grpChannels.length === 0) return;
        const items: TimerCardItem[] = [];
        grpChannels.forEach((ch) => {
          assigned.add(ch);
          items.push(cardByChannel[ch]);
        });
        sections.push({
          id: `${devCode}_${grp.id}`,
          title: grp.name,
          items
        });
      });

      const ungrouped = Object.keys(cardByChannel)
        .filter((ch) => !assigned.has(ch))
        .sort((a, b) => channelIndex(a) - channelIndex(b));
      if (ungrouped.length > 0) {
        sections.push({
          id: `${devCode}___ungrouped__`,
          title: deviceGroups.length === 0 ? areaName : 'Lịch vận hành chưa phân nhóm',
          items: ungrouped.map((ch) => cardByChannel[ch])
        });
      }
    });

    return sections;
  }, [devices]);

  useEffect(() => {
    setEnabledMap((prev) => {
      const next = { ...prev };
      timerGroups.forEach((g) => {
        g.items.forEach((it) => {
          if (!(it.code in next)) {
            next[it.code] = it.initialEnabled;
          }
        });
      });
      return next;
    });
  }, [timerGroups]);

  const handleToggleTimer = async (item: TimerCardItem) => {
    const current = enabledMap[item.code] ?? item.initialEnabled;
    const nextVal = !current;
    const numericVal = nextVal ? 1 : 0;
    setEnabledMap((prev) => ({ ...prev, [item.code]: nextVal }));

    if (sandboxMode && onSandboxCommand) {
      onSandboxCommand(item.channel, numericVal);
    }

    const endpoint = sandboxMode ? '/api/lab-sandbox/command' : '/api/device-control';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_code: item.targetDeviceCode,
          channel: item.channel,
          value: numericVal
        })
      });
      if (res.ok) {
        if (onCommandSent) {
          onCommandSent(`Đã ${nextVal ? 'BẬT' : 'TẮT'} lịch vận hành ${item.displayName} (${item.channel})`);
        }
        if (!sandboxMode && onRefreshData) onRefreshData();
      }
    } catch {
      // ignore
    }
  };

  if (timerGroups.length === 0) {
    return (
      <div
        style={{
          width: '100%',
          padding: '30px 16px',
          backgroundColor: '#FFFFFF',
          borderRadius: '13px',
          border: '1px solid #E2E8F0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px',
          boxSizing: 'border-box'
        }}
      >
        <CalendarClock size={34} color="#94A3B8" />
        <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
          Chưa có lịch vận hành
        </span>
        <span style={{ fontSize: '12px', color: '#64748B', textAlign: 'center' }}>
          Chưa có kênh nào được khai báo trong cột timer.
        </span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {timerGroups.map((group) => (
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
            {group.items.map((item) => {
              const isEnabled = enabledMap[item.code] ?? item.initialEnabled;
              const hasCustomName =
                item.displayName.trim() !== '' &&
                item.displayName.toLowerCase() !== item.channel.toLowerCase();
              const iconDef = getDeviceIconById(item.iconId);
              const CardIcon = iconDef?.Icon || Clock;

              return (
                <div
                  key={item.code}
                  style={{
                    padding: '10px',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '11px',
                    border: `1px solid ${isEnabled ? '#93C5FD' : '#E2E8F0'}`,
                    boxShadow: '0 1.5px 5px rgba(0, 0, 0, 0.02)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px'
                  }}
                >
                  <div
                    title={iconDef?.label || 'Hẹn giờ'}
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      backgroundColor: '#FAF5FF',
                      border: '1px solid #DDD6FE',
                      color: '#7C3AED',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <CardIcon size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                      <span>{item.displayName}</span>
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
                          {item.channel}
                        </span>
                      )}
                    </div>
                    <div style={{ marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: '#EFF6FF',
                          border: '1px solid #BFDBFE',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          color: '#1D58BB'
                        }}
                      >
                        Kênh lịch: {item.channel}
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      color: isEnabled ? '#DC2626' : '#1D58BB',
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}
                  >
                    {isEnabled ? 'BẬT' : 'TẮT'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    onClick={() => handleToggleTimer(item)}
                    style={{
                      width: '44px',
                      height: '25px',
                      borderRadius: '13px',
                      border: 'none',
                      padding: '2.5px',
                      backgroundColor: isEnabled ? 'rgba(124, 58, 237, 0.35)' : '#CBD5E1',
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
                        backgroundColor: isEnabled ? '#7C3AED' : '#FFFFFF',
                        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
                        transform: isEnabled ? 'translateX(19px)' : 'translateX(0)',
                        transition: 'transform 0.2s ease, background-color 0.2s ease'
                      }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

export default TimerDashboardWidget;
