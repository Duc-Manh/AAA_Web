import React, { useState, useMemo } from 'react';
import { Building2, User, List, Table2 } from 'lucide-react';
import { getDeviceIconById } from '../../../constants/deviceIcons';
export interface LabTelemetryRow {
  id?: number;
  device_id: number;
  device_code: string;
  device_name: string;
  device_type?: string;
  floor?: string;
  location_id?: number;
  project_name?: string;
  project_address?: string;
  customer_name?: string;
  gateway_sn?: string;
  gateway_ip?: string;
  gateway_status?: 'online' | 'offline';
  show?: any;
  meter?: string | null;
  control?: string | null;
  setup?: string | null; timer?: string | null; alarm?: string | null; icon?: string | null; device_groups?: string | null; units?: string | null; feedback?: string | null;
  recorded_at: string;
  history_rows?: LabTelemetryRow[];
}

export interface MainDashboardWidgetProps {
  projectName: string;
  customerName: string;
  devices: LabTelemetryRow[];
  isGwOnline?: boolean;
}

export const parseJsonMap = (raw: any): Record<string, any> => {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return { ...raw };
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const decoded = JSON.parse(raw.trim());
      if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) {
        return { ...decoded };
      }
    } catch {
      // ignore
    }
  }
  return {};
};

export const parseMeterMapping = (raw: any): Record<string, string> => {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const out: Record<string, string> = {};
    Object.entries(raw).forEach(([k, v]) => {
      const lk = String(k || '').trim().toLowerCase();
      if (/^m\d+$/i.test(lk)) {
        out[lk] = v !== null && v !== undefined ? String(v).trim() : '';
      }
    });
    return out;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const trimmed = raw.trim();
    try {
      const decoded = JSON.parse(trimmed);
      if (Array.isArray(decoded)) {
        const out: Record<string, string> = {};
        decoded.forEach((item) => {
          const lk = String(item || '').trim().toLowerCase();
          if (/^m\d+$/i.test(lk)) {
            out[lk] = '';
          }
        });
        return out;
      }
      if (decoded && typeof decoded === 'object') {
        const out: Record<string, string> = {};
        Object.entries(decoded).forEach(([k, v]) => {
          const lk = String(k || '').trim().toLowerCase();
          if (/^m\d+$/i.test(lk)) {
            out[lk] = v !== null && v !== undefined ? String(v).trim() : '';
          }
        });
        return out;
      }
    } catch {
      const out: Record<string, string> = {};
      trimmed.split(/[\r\n,;]+/).forEach((part) => {
        const line = part.trim();
        if (!line) return;
        const kv = line.match(/^\s*(m\d+)\s*[:=-]\s*(.*)\s*$/i);
        if (kv) {
          out[kv[1].toLowerCase()] = kv[2].trim();
        } else {
          line.split(/\s+/).forEach((token) => {
            const lk = token.trim().toLowerCase();
            if (/^m\d+$/i.test(lk) && !(lk in out)) {
              out[lk] = '';
            }
          });
        }
      });
      return out;
    }
  }
  return {};
};

export const extractMValuesFromRow = (row: any): Record<string, any> => {
  if (!row || typeof row !== 'object') return {};
  const showMap = parseJsonMap(row.show);
  const combined: Record<string, any> = {
    ...(showMap.values && typeof showMap.values === 'object' ? showMap.values : {}),
    ...(showMap.measurements && typeof showMap.measurements === 'object' ? showMap.measurements : {}),
    ...(showMap.data && typeof showMap.data === 'object' ? showMap.data : {}),
    ...showMap
  };

  const result: Record<string, any> = {};
  Object.entries(combined).forEach(([key, value]) => {
    const k = String(key || '').trim().toLowerCase();
    if (/^m\d+$/i.test(k) && value !== null && value !== undefined && String(value).trim() !== '') {
      result[k] = value;
    }
  });

  if (Object.keys(result).length === 0) {
    const ignored = new Set([
      'device_code',
      'device_id',
      'deviceid',
      'devicecode',
      'device_name',
      'device_type',
      'floor',
      'timestamp',
      'time',
      'status',
      'gateway',
      'values',
      'measurements',
      'data'
    ]);
    let autoIdx = 1;
    Object.entries(combined).forEach(([key, value]) => {
      const k = String(key || '').trim().toLowerCase();
      if (
        !ignored.has(k) &&
        value !== null &&
        value !== undefined &&
        String(value).trim() !== '' &&
        typeof value !== 'object'
      ) {
        result[/^m\d+$/i.test(k) ? k : `m${autoIdx}`] = value;
        autoIdx++;
      }
    });
  }

  return result;
};




export interface LabDeviceGroupDef {
  id: string;
  name: string;
  channels: string[];
}

export const parseLabDeviceGroups = (raw: any): LabDeviceGroupDef[] => {
  if (!raw) return [];
  let decoded: any = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '[]' || trimmed === '{}' || trimmed.toLowerCase() === 'null') {
      return [];
    }
    try {
      decoded = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(decoded)) return [];
  const result: LabDeviceGroupDef[] = [];
  decoded.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const id = String(entry.id || '').trim() || `group_${idx}`;
    const name = String(entry.name || '').trim() || `Nhóm ${idx + 1}`;
    const channels: string[] = [];
    const seen = new Set<string>();
    if (Array.isArray(entry.channels)) {
      entry.channels.forEach((ch: any) => {
        const lk = String(ch || '').trim().toLowerCase();
        if (/^m\d+$/i.test(lk) && !seen.has(lk)) {
          seen.add(lk);
          channels.push(lk);
        }
      });
    }
    result.push({ id, name, channels });
  });
  return result;
};

const channelIndex = (ch: string): number => parseInt(ch.replace(/[^0-9]/g, ''), 10) || 0;

const formatMeterValue = (rawVal: any): string => {
  if (rawVal === null || rawVal === undefined) return '--';
  if (typeof rawVal === 'number') {
    if (Number.isNaN(rawVal)) return '--';
    if (Number.isInteger(rawVal)) return String(rawVal);
    return rawVal.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }
  const str = String(rawVal).trim();
  if (!str || str.toLowerCase() === 'null') return '--';
  const parsed = Number(str);
  if (!Number.isNaN(parsed)) {
    if (Number.isInteger(parsed)) return String(parsed);
    return parsed.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }
  return str;
};

interface MeterCardItem {
  code: string;
  channel: string;
  displayName: string;
  unit: string;
  iconId: string;
  valueText: string;
}

interface MeterGroupSection {
  id: string;
  title: string;
  items: MeterCardItem[];
}

export const MainDashboardWidget: React.FC<MainDashboardWidgetProps> = ({
  projectName,
  customerName,
  devices
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Xây dựng các khung nhóm (device_groups) giống hệt meter_dashboard_screen.dart trên AAA_Mobile / AAA_Android
  const meterGroups = useMemo<MeterGroupSection[]>(() => {
    const sections: MeterGroupSection[] = [];

    devices.forEach((dev, idx) => {
      const devCode = String(dev.device_code || `DEV_${idx + 1}`).trim().toUpperCase();
      const devName = String(dev.device_name || devCode).trim();
      const areaName =
        String(dev.floor || '').trim() || String(dev.project_name || '').trim() || devName;
      const historyRows: LabTelemetryRow[] =
        Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];

      const meterMap: Record<string, string> = {};
      const unitsMap: Record<string, string> = {};
      const iconMap: Record<string, string> = {};
      let groupsRaw: any = dev.device_groups;

      const collectRowMeta = (r: LabTelemetryRow) => {
        Object.entries(parseMeterMapping(r.meter)).forEach(([k, v]) => {
          if (!(k in meterMap) || (meterMap[k] === '' && v !== '')) meterMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.units)).forEach(([k, v]) => {
          if (v && !unitsMap[k]) unitsMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.icon)).forEach(([k, v]) => {
          if (v && !iconMap[k]) iconMap[k] = v;
        });
        if (!groupsRaw && r.device_groups) groupsRaw = r.device_groups;
      };

      collectRowMeta(dev);
      historyRows.forEach(collectRowMeta);
      if (Object.keys(meterMap).length === 0) return;

      // Lấy giá trị mới nhất của từng kênh từ show (từ bản ghi mới nhất về cũ)
      const latestVals: Record<string, any> = {};
      [dev, ...historyRows.filter((r) => r !== dev)].forEach((r) => {
        const vals = extractMValuesFromRow(r);
        Object.entries(vals).forEach(([k, v]) => {
          const lk = k.toLowerCase();
          if (!(lk in latestVals)) {
            latestVals[lk] = v;
          }
        });
      });

      const cardByChannel: Record<string, MeterCardItem> = {};
      Object.keys(meterMap)
        .sort((a, b) => channelIndex(a) - channelIndex(b))
        .forEach((channel) => {
          const label = (meterMap[channel] || '').trim();
          cardByChannel[channel] = {
            code: `${devCode}_${channel}`,
            channel,
            displayName: label || channel,
            unit: (unitsMap[channel] || '').trim(),
            iconId: (iconMap[channel] || '').trim(),
            valueText: channel in latestVals ? formatMeterValue(latestVals[channel]) : '--'
          };
        });

      const deviceGroups = parseLabDeviceGroups(groupsRaw);
      const assigned = new Set<string>();

      deviceGroups.forEach((grp) => {
        const grpChannels = grp.channels
          .filter((ch) => ch in cardByChannel)
          .sort((a, b) => channelIndex(a) - channelIndex(b));
        if (grpChannels.length === 0) return;
        const items: MeterCardItem[] = [];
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
          title: deviceGroups.length === 0 ? areaName : 'Thông số chưa phân nhóm',
          items: ungrouped.map((ch) => cardByChannel[ch])
        });
      }
    });

    return sections;
  }, [devices]);

  const renderDeviceHistoryTable = (dev: LabTelemetryRow) => {
    const historyRows: LabTelemetryRow[] =
      Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];

    const mColSet = new Set<string>();
    const resolvedNotes: Record<string, string> = {};
    const resolvedIcons: Record<string, string> = {};
    const resolvedUnits: Record<string, string> = {};

    const collectFromRow = (r: LabTelemetryRow) => {
      Object.entries(parseMeterMapping(r.meter)).forEach(([lk, label]) => {
        mColSet.add(lk);
        if (label && !resolvedNotes[lk]) resolvedNotes[lk] = label;
      });
      Object.entries(parseMeterMapping(r.icon)).forEach(([lk, ic]) => {
        if (ic && !resolvedIcons[lk]) resolvedIcons[lk] = ic;
      });
      Object.entries(parseMeterMapping(r.units)).forEach(([lk, u]) => {
        if (u && !resolvedUnits[lk]) resolvedUnits[lk] = u;
      });
    };

    collectFromRow(dev);
    historyRows.forEach(collectFromRow);

    const mCols = Array.from(mColSet).sort((a, b) => channelIndex(a) - channelIndex(b));
    if (mCols.length === 0) return null;

    return (
      <div
        key={`${dev.device_id}-${dev.device_code}`}
        style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid #CBD5E1',
          borderRadius: '10px',
          overflowX: 'auto'
        }}
      >
        <div
          style={{
            padding: '7px 10px',
            backgroundColor: '#EFF6FF',
            borderBottom: '1px solid #DBEAFE',
            fontSize: '12px',
            fontWeight: 700,
            color: '#1D58BB'
          }}
        >
          {dev.device_name || dev.device_code}
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
          <thead>
            <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
              <th style={{ padding: '7px 8px', textAlign: 'center', color: '#475569', whiteSpace: 'nowrap' }}>
                Cập nhật lúc
              </th>
              {mCols.map((mKey) => {
                const iconDef = getDeviceIconById(resolvedIcons[mKey]);
                const IconComp = iconDef?.Icon;
                const label = resolvedNotes[mKey] || mKey;
                const unit = resolvedUnits[mKey] || '';
                return (
                  <th
                    key={mKey}
                    style={{
                      padding: '7px 8px',
                      textAlign: 'center',
                      color: '#1D58BB',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {IconComp && <IconComp size={12} />}
                      <span>{unit ? `${label} (${unit})` : label}</span>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {historyRows.slice(0, 8).map((row, rIdx) => {
              const mVals = extractMValuesFromRow(row);
              return (
                <tr
                  key={`${row.id || rIdx}-${row.recorded_at}`}
                  style={{
                    backgroundColor: rIdx === 0 ? '#F0FDF4' : '#FFFFFF',
                    borderBottom: '1px solid #F1F5F9'
                  }}
                >
                  <td
                    style={{
                      padding: '6px 8px',
                      textAlign: 'center',
                      fontFamily: 'monospace',
                      color: '#64748B',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {String(row.recorded_at || '--').trim()}
                  </td>
                  {mCols.map((mKey) => {
                    const val = mVals[mKey];
                    const hasVal = val !== null && val !== undefined && String(val).trim() !== '';
                    const unit = resolvedUnits[mKey] || '';
                    return (
                      <td
                        key={mKey}
                        style={{
                          padding: '6px 8px',
                          textAlign: 'center',
                          fontFamily: 'monospace',
                          fontWeight: hasVal ? 700 : 400,
                          color: hasVal ? '#0F172A' : '#CBD5E1',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {hasVal ? (unit ? `${formatMeterValue(val)} ${unit}` : formatMeterValue(val)) : '--'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* 1. Header Dự án (tương tự ProjectHeader trên AAA_Mobile) */}
      <div
        style={{
          width: '100%',
          padding: '12px 14px',
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 3px 10px rgba(0, 0, 0, 0.03)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          boxSizing: 'border-box'
        }}
      >
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #2563EB, #1D58BB)',
            boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}
        >
          <Building2 size={21} color="#FFFFFF" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            title={projectName}
            style={{
              fontSize: '14.5px',
              fontWeight: 700,
              color: '#0F172A',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {projectName}
          </div>
          <div
            style={{
              marginTop: '2px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11.5px',
              fontWeight: 500,
              color: '#64748B'
            }}
          >
            <User size={13} color="#64748B" />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Khách hàng: {customerName}
            </span>
          </div>
        </div>

        {/* Nút chuyển nhanh giữa giao diện thẻ Mobile & bảng lịch sử */}
        <div
          style={{
            display: 'inline-flex',
            borderRadius: '8px',
            border: '1px solid #E2E8F0',
            backgroundColor: '#F8FAFC',
            padding: '2px',
            flexShrink: 0
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            title="Hiển thị thẻ theo nhóm giống AAA_Mobile"
            style={{
              padding: '4px 7px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: viewMode === 'cards' ? '#1D58BB' : 'transparent',
              color: viewMode === 'cards' ? '#FFFFFF' : '#64748B',
              display: 'inline-flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
          >
            <List size={13} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            title="Hiển thị bảng lịch sử đo"
            style={{
              padding: '4px 7px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: viewMode === 'table' ? '#1D58BB' : 'transparent',
              color: viewMode === 'table' ? '#FFFFFF' : '#64748B',
              display: 'inline-flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
          >
            <Table2 size={13} />
          </button>
        </div>
      </div>

      {/* 2. Danh sách khung nhóm Đo lường giống meter_dashboard_screen.dart */}
      {meterGroups.length === 0 ? (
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
          <List size={34} color="#94A3B8" />
          <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
            Chưa có thông số đo lường
          </span>
          <span style={{ fontSize: '12px', color: '#64748B', textAlign: 'center' }}>
            Chưa có kênh nào được khai báo trong cột meter.
          </span>
        </div>
      ) : viewMode === 'table' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {devices.map((dev) => renderDeviceHistoryTable(dev))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {meterGroups.map((group) => (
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
                  gap: '6px',
                  boxSizing: 'border-box'
                }}
              >
                {group.items.map((item) => {
                  const hasCustomName =
                    item.displayName.trim() !== '' &&
                    item.displayName.toLowerCase() !== item.channel.toLowerCase();
                  const hasReading = item.valueText !== '--';
                  const displayValue = item.unit
                    ? `${item.valueText} ${item.unit}`
                    : item.valueText;
                  const iconDef = getDeviceIconById(item.iconId);
                  const CardIcon = iconDef?.Icon;

                  return (
                    <div
                      key={item.code}
                      style={{
                        padding: '10px',
                        backgroundColor: '#FFFFFF',
                        borderRadius: '11px',
                        border: '1px solid #E2E8F0',
                        boxShadow: '0 1.5px 5px rgba(0, 0, 0, 0.02)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '9px'
                      }}
                    >
                      {CardIcon && (
                        <div
                          title={iconDef?.label}
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '9px',
                            backgroundColor: '#EFF6FF',
                            border: '1px solid #BFDBFE',
                            color: '#1D58BB',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          <CardIcon size={18} />
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {hasCustomName ? (
                          <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                            <span>{item.displayName}</span>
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
                          </div>
                        ) : (
                          <div
                            style={{
                              fontSize: '13px',
                              fontWeight: 800,
                              color: '#0F172A',
                              fontFamily: 'monospace'
                            }}
                          >
                            {item.channel}
                          </div>
                        )}
                      </div>
                      <div
                        style={{
                          minWidth: '56px',
                          textAlign: 'center',
                          padding: '5px 10px',
                          borderRadius: '9px',
                          backgroundColor: hasReading ? '#EFF6FF' : '#F1F5F9',
                          border: `1px solid ${hasReading ? '#BFDBFE' : '#E2E8F0'}`,
                          color: hasReading ? '#1D58BB' : '#64748B',
                          fontSize: '12px',
                          fontWeight: 800,
                          whiteSpace: 'nowrap',
                          flexShrink: 0
                        }}
                      >
                        {displayValue}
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

export default MainDashboardWidget;
