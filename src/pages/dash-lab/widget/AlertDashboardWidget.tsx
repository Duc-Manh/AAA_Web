import React, { useMemo } from 'react';
import { BellRing, ShieldCheck, Bell, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { LabTelemetryRow } from './MainDashboardWidget';
import {
  parseMeterMapping,
  extractMValuesFromRow,
  parseLabDeviceGroups
} from './MainDashboardWidget';
import { getDeviceIconById } from '../../../constants/deviceIcons';

export interface AlertDashboardWidgetProps {
  devices: LabTelemetryRow[];
}

type AlarmStatus = 'triggered' | 'normal' | 'waiting';

interface AlarmChannelItem {
  code: string;
  channel: string;
  displayName: string;
  iconId: string;
  rawValue: any;
  status: AlarmStatus;
}

interface AlarmGroupSection {
  id: string;
  title: string;
  items: AlarmChannelItem[];
}

interface FeedbackAlertItem {
  code: string;
  controlChannel: string;
  feedbackChannel: string;
  displayName: string;
}

interface FeedbackGroupSection {
  id: string;
  title: string;
  items: FeedbackAlertItem[];
}

const channelIndex = (ch: string): number => parseInt(ch.replace(/[^0-9]/g, ''), 10) || 0;

const hasValidValue = (val: any): boolean => {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return s !== '' && s.toLowerCase() !== 'null' && s !== '--';
};

const evaluateAlarmStatus = (val: any): AlarmStatus => {
  if (!hasValidValue(val)) return 'waiting';
  if (typeof val === 'boolean') return val ? 'triggered' : 'normal';
  if (typeof val === 'number') return val !== 0 ? 'triggered' : 'normal';
  const s = String(val).trim().toLowerCase();
  const n = Number(s);
  if (!Number.isNaN(n)) return n !== 0 ? 'triggered' : 'normal';
  if (['true', 'on', 'alarm', 'alert', 'error', 'active'].includes(s)) return 'triggered';
  return 'normal';
};

export const countActiveLabAlerts = (devices: LabTelemetryRow[]): number => {
  let active = 0;
  devices.forEach((dev) => {
    const historyRows: LabTelemetryRow[] =
      Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];
    const alarmMap: Record<string, string> = {};
    const feedbackMap: Record<string, string> = {};
    [dev, ...historyRows].forEach((r) => {
      Object.entries(parseMeterMapping(r.alarm)).forEach(([k, v]) => {
        if (!(k in alarmMap)) alarmMap[k] = v;
      });
      Object.entries(parseMeterMapping(r.feedback)).forEach(([k, v]) => {
        if (v && !feedbackMap[k]) feedbackMap[k] = v;
      });
    });
    const latestVals: Record<string, any> = {};
    [dev, ...historyRows.filter((r) => r !== dev)].forEach((r) => {
      Object.entries(extractMValuesFromRow(r)).forEach(([k, v]) => {
        const lk = k.toLowerCase();
        if (!(lk in latestVals) && hasValidValue(v)) latestVals[lk] = v;
      });
    });
    Object.keys(alarmMap).forEach((ch) => {
      if (evaluateAlarmStatus(latestVals[ch]) === 'triggered') active++;
    });
    Object.values(feedbackMap).forEach((fbCh) => {
      const lfb = String(fbCh || '').trim().toLowerCase();
      if (/^m\d+$/i.test(lfb) && !hasValidValue(latestVals[lfb])) active++;
    });
  });
  return active;
};

export const AlertDashboardWidget: React.FC<AlertDashboardWidgetProps> = ({ devices }) => {
  const { alarmSections, feedbackSections, totalTriggeredAlarms, totalFeedbackAlerts } = useMemo(() => {
    const builtAlarmSections: AlarmGroupSection[] = [];
    const builtFeedbackSections: FeedbackGroupSection[] = [];
    let triggeredCount = 0;
    let missingFbCount = 0;

    devices.forEach((dev, idx) => {
      const devCode = String(dev.device_code || `DEV_${idx + 1}`).trim().toUpperCase();
      const devName = String(dev.device_name || devCode).trim();
      const areaName =
        String(dev.floor || '').trim() || String(dev.project_name || '').trim() || devName;
      const historyRows: LabTelemetryRow[] =
        Array.isArray(dev.history_rows) && dev.history_rows.length > 0 ? dev.history_rows : [dev];

      const alarmMap: Record<string, string> = {};
      const feedbackMap: Record<string, string> = {};
      const controlMap: Record<string, string> = {};
      const timerMap: Record<string, string> = {};
      const iconMap: Record<string, string> = {};
      let groupsRaw: any = dev.device_groups;

      const collectMeta = (r: LabTelemetryRow) => {
        Object.entries(parseMeterMapping(r.alarm)).forEach(([k, v]) => {
          if (!(k in alarmMap) || (alarmMap[k] === '' && v !== '')) alarmMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.feedback)).forEach(([k, v]) => {
          if (v && !feedbackMap[k]) feedbackMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.control)).forEach(([k, v]) => {
          if (v && !controlMap[k]) controlMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.timer)).forEach(([k, v]) => {
          if (v && !timerMap[k]) timerMap[k] = v;
        });
        Object.entries(parseMeterMapping(r.icon)).forEach(([k, v]) => {
          if (v && !iconMap[k]) iconMap[k] = v;
        });
        if (!groupsRaw && r.device_groups) groupsRaw = r.device_groups;
      };

      collectMeta(dev);
      historyRows.forEach(collectMeta);
      if (Object.keys(alarmMap).length === 0 && Object.keys(feedbackMap).length === 0) return;

      const latestVals: Record<string, any> = {};
      [dev, ...historyRows.filter((r) => r !== dev)].forEach((r) => {
        Object.entries(extractMValuesFromRow(r)).forEach(([k, v]) => {
          const lk = k.toLowerCase();
          if (!(lk in latestVals) && hasValidValue(v)) latestVals[lk] = v;
        });
      });

      const deviceGroups = parseLabDeviceGroups(groupsRaw);

      // 1. Thẻ cảnh báo từ cột alarm
      if (Object.keys(alarmMap).length > 0) {
        const alarmByCh: Record<string, AlarmChannelItem> = {};
        Object.keys(alarmMap)
          .sort((a, b) => channelIndex(a) - channelIndex(b))
          .forEach((ch) => {
            const liveVal = latestVals[ch];
            const status = evaluateAlarmStatus(liveVal);
            if (status === 'triggered') triggeredCount++;
            alarmByCh[ch] = {
              code: `${devCode}_alarm_${ch}`,
              channel: ch,
              displayName: (alarmMap[ch] || '').trim() || ch,
              iconId: (iconMap[ch] || '').trim(),
              rawValue: liveVal,
              status
            };
          });

        const assignedAlarm = new Set<string>();
        deviceGroups.forEach((grp) => {
          const items = grp.channels
            .filter((ch) => ch in alarmByCh && !assignedAlarm.has(ch))
            .map((ch) => {
              assignedAlarm.add(ch);
              return alarmByCh[ch];
            })
            .sort((a, b) => {
              const ap = a.status === 'triggered' ? 0 : 1;
              const bp = b.status === 'triggered' ? 0 : 1;
              return ap !== bp ? ap - bp : channelIndex(a.channel) - channelIndex(b.channel);
            });
          if (items.length > 0) {
            builtAlarmSections.push({ id: `${devCode}_alarm_${grp.id}`, title: grp.name, items });
          }
        });

        const ungroupedAlarms = Object.keys(alarmByCh)
          .filter((ch) => !assignedAlarm.has(ch))
          .map((ch) => alarmByCh[ch])
          .sort((a, b) => {
            const ap = a.status === 'triggered' ? 0 : 1;
            const bp = b.status === 'triggered' ? 0 : 1;
            return ap !== bp ? ap - bp : channelIndex(a.channel) - channelIndex(b.channel);
          });
        if (ungroupedAlarms.length > 0) {
          builtAlarmSections.push({
            id: `${devCode}_alarm___ungrouped__`,
            title: deviceGroups.length === 0 ? areaName : 'Thiết bị chưa phân nhóm',
            items: ungroupedAlarms
          });
        }
      }

      // 2. Cảnh báo mất phản hồi từ cột feedback
      if (Object.keys(feedbackMap).length > 0) {
        const missingByCtrl: Record<string, FeedbackAlertItem> = {};
        Object.entries(feedbackMap).forEach(([ctrlCh, rawFb]) => {
          const fbCh = String(rawFb || '').trim().toLowerCase();
          if (!/^m\d+$/i.test(fbCh)) return;
          if (hasValidValue(latestVals[fbCh])) return;
          missingFbCount++;
          const alias = (controlMap[ctrlCh] || timerMap[ctrlCh] || '').trim();
          missingByCtrl[ctrlCh] = {
            code: `${devCode}_fb_${ctrlCh}_${fbCh}`,
            controlChannel: ctrlCh,
            feedbackChannel: fbCh,
            displayName: alias || ctrlCh
          };
        });

        const assignedFb = new Set<string>();
        deviceGroups.forEach((grp) => {
          const items = Object.entries(missingByCtrl)
            .filter(
              ([ctrlCh, it]) =>
                !assignedFb.has(ctrlCh) &&
                (grp.channels.includes(ctrlCh) || grp.channels.includes(it.feedbackChannel))
            )
            .map(([ctrlCh, it]) => {
              assignedFb.add(ctrlCh);
              return it;
            })
            .sort((a, b) => channelIndex(a.controlChannel) - channelIndex(b.controlChannel));
          if (items.length > 0) {
            builtFeedbackSections.push({ id: `${devCode}_fb_${grp.id}`, title: grp.name, items });
          }
        });

        const ungroupedFb = Object.entries(missingByCtrl)
          .filter(([ctrlCh]) => !assignedFb.has(ctrlCh))
          .map(([, it]) => it)
          .sort((a, b) => channelIndex(a.controlChannel) - channelIndex(b.controlChannel));
        if (ungroupedFb.length > 0) {
          builtFeedbackSections.push({
            id: `${devCode}_fb___ungrouped__`,
            title: deviceGroups.length === 0 ? areaName : 'Thiết bị chưa phân nhóm',
            items: ungroupedFb
          });
        }
      }
    });

    return {
      alarmSections: builtAlarmSections,
      feedbackSections: builtFeedbackSections,
      totalTriggeredAlarms: triggeredCount,
      totalFeedbackAlerts: missingFbCount
    };
  }, [devices]);

  const totalActive = totalTriggeredAlarms + totalFeedbackAlerts;

  if (alarmSections.length === 0 && feedbackSections.length === 0) {
    return (
      <div
        style={{
          width: '100%',
          padding: '32px 16px',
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
        <CheckCircle2 size={38} color="#16A34A" />
        <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>
          Không có cảnh báo (0)
        </span>
        <span style={{ fontSize: '12px', color: '#64748B', textAlign: 'center' }}>
          Hệ thống đang vận hành ổn định, chưa có kênh cảnh báo hoặc mất phản hồi.
        </span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Tóm tắt trạng thái cảnh báo */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: '12px',
          backgroundColor: totalActive > 0 ? '#FEF2F2' : '#F0FDF4',
          border: `1px solid ${totalActive > 0 ? '#FCA5A5' : '#BBF7D0'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {totalActive > 0 ? (
            <AlertTriangle size={18} color="#DC2626" />
          ) : (
            <ShieldCheck size={18} color="#16A34A" />
          )}
          <span
            style={{
              fontSize: '12.5px',
              fontWeight: 800,
              color: totalActive > 0 ? '#DC2626' : '#16A34A'
            }}
          >
            {totalActive > 0 ? `Đang có ${totalActive} cảnh báo cần xử lý` : 'Tất cả kênh cảnh báo ổn định'}
          </span>
        </div>
      </div>

      {/* 1. Các thẻ Cảnh báo từ cột alarm */}
      {alarmSections.map((group) => {
        const hasTriggered = group.items.some((a) => a.status === 'triggered');
        const borderCol = hasTriggered ? '#FCA5A5' : '#BFDBFE';
        const titleCol = hasTriggered ? '#DC2626' : '#1D58BB';
        return (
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
                color: titleCol,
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
                border: `1.2px solid ${borderCol}`,
                backgroundColor: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                boxSizing: 'border-box'
              }}
            >
              {group.items.map((alarm) => {
                const isTriggered = alarm.status === 'triggered';
                const isNormal = alarm.status === 'normal';
                const bgColor = isTriggered ? '#FEF2F2' : '#FFFFFF';
                const cardBorder = isTriggered ? '#EF4444' : isNormal ? '#BBF7D0' : '#E2E8F0';
                const accent = isTriggered ? '#DC2626' : isNormal ? '#16A34A' : '#64748B';
                const badgeBg = isTriggered ? '#FEE2E2' : isNormal ? '#DCFCE7' : '#F1F5F9';
                const badgeLabel = isTriggered
                  ? 'CẢNH BÁO'
                  : isNormal
                    ? 'BÌNH THƯỜNG'
                    : 'CHỜ TÍN HIỆU';
                const subtitle = isTriggered
                  ? `Kênh cảnh báo: ${alarm.channel} · Đang kích hoạt (${alarm.rawValue})`
                  : isNormal
                    ? `Kênh cảnh báo: ${alarm.channel} · Ổn định (${alarm.rawValue})`
                    : `Kênh cảnh báo: ${alarm.channel} · Chưa nhận tín hiệu`;
                const hasCustomName =
                  alarm.displayName.trim() !== '' &&
                  alarm.displayName.toLowerCase() !== alarm.channel.toLowerCase();

                const iconDef = getDeviceIconById(alarm.iconId);
                const CardIcon =
                  iconDef?.Icon || (isTriggered ? BellRing : isNormal ? ShieldCheck : Bell);

                return (
                  <div
                    key={alarm.code}
                    style={{
                      padding: '10px',
                      backgroundColor: bgColor,
                      borderRadius: '11px',
                      border: `1px solid ${cardBorder}`,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
                    }}
                  >
                    <div
                      title={iconDef?.label || 'Cảnh báo'}
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '9px',
                        backgroundColor: badgeBg,
                        color: accent,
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
                        <span>{alarm.displayName}</span>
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
                            {alarm.channel}
                          </span>
                        )}
                      </div>
                      <div style={{ marginTop: '2px', fontSize: '10.5px', fontWeight: 600, color: accent }}>
                        {subtitle}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '4px 8px',
                        borderRadius: '8px',
                        backgroundColor: badgeBg,
                        border: `1px solid ${cardBorder}`,
                        color: accent,
                        fontSize: '10px',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* 2. Cảnh báo mất phản hồi từ cột feedback */}
      {feedbackSections.map((group) => (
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
              color: '#DC2626',
              lineHeight: '20px'
            }}
          >
            {group.title} (Mất phản hồi)
          </div>
          <div
            style={{
              width: '100%',
              padding: '16px 8px 8px 8px',
              borderRadius: '12px',
              border: '1.2px solid #FCA5A5',
              backgroundColor: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              boxSizing: 'border-box'
            }}
          >
            {group.items.map((alert) => {
              const hasCustomName =
                alert.displayName.trim() !== '' &&
                alert.displayName.toLowerCase() !== alert.controlChannel.toLowerCase();
              return (
                <div
                  key={alert.code}
                  style={{
                    padding: '10px',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '11px',
                    border: '1px solid #FCA5A5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                      <span>{alert.displayName}</span>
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
                          {alert.controlChannel}
                        </span>
                      )}
                    </div>
                    <div style={{ marginTop: '2px', fontSize: '10.5px', fontWeight: 600, color: '#DC2626' }}>
                      Kênh phản hồi: {alert.feedbackChannel} · Chưa có phản hồi
                    </div>
                  </div>
                  <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#DC2626', whiteSpace: 'nowrap' }}>
                    CẢNH BÁO
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

export default AlertDashboardWidget;
