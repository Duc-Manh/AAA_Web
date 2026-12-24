import React, { useState, useEffect, useRef, useMemo } from 'react';
import '../dash/Dash.css';
import { DashAside } from '../../components/common/DashAside';
import { DashHeader } from '../../components/common/DashHeader';
import {
  RefreshCw,
  CheckCircle2,
  LayoutDashboard,
  Sliders,
  BarChart3,
  CalendarClock,
  BellRing
} from 'lucide-react';
import { MainDashboardWidget } from './widget/MainDashboardWidget';
import { ControlDashboardWidget } from './widget/ControlDashboardWidget';
import { TimerDashboardWidget } from './widget/TimerDashboardWidget';
import { AlertDashboardWidget, countActiveLabAlerts } from './widget/AlertDashboardWidget';
import { DiagramDashboardWidget } from './widget/DiagramDashboardWidget';
import {
  LabSandboxPanel,
  DEFAULT_SANDBOX_CONFIG,
  loadSandboxConfig,
  saveSandboxConfig,
  buildSandboxLabDevice,
  type SandboxConfig,
  type SandboxLogEntry
} from './widget/LabSandboxPanel';

interface CurrentUserData {
  id?: number;
  full_name?: string;
  gmail?: string;
  username?: string;
}

export const DashLab: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUserData | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [sandboxConfig, setSandboxConfig] = useState<SandboxConfig>(() => loadSandboxConfig());
  const [sandboxRegistered, setSandboxRegistered] = useState<boolean>(false);
  const [sandboxLiveShow, setSandboxLiveShow] = useState<Record<string, any>>({});
  const [sandboxHistory, setSandboxHistory] = useState<
    Array<{ show: Record<string, any>; recorded_at: string }>
  >([]);
  const [sandboxLogs, setSandboxLogs] = useState<SandboxLogEntry[]>([]);
  const sandboxCodeRef = useRef<string>(sandboxConfig.deviceCode);
  const [selectedView, setSelectedView] = useState<'all' | 'meter' | 'control' | 'timer' | 'alert' | 'diagram'>('all');
  const [wsStatus, setWsStatus] = useState<'connected' | 'disconnected' | 'connecting'>('connecting');
  const [lastFetched, setLastFetched] = useState<string>('--:--:--');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  useEffect(() => {
    try {
      const savedUser =
        localStorage.getItem('aaa_admin_auth') || sessionStorage.getItem('aaa_admin_auth');
      if (savedUser) {
        setCurrentUser(JSON.parse(savedUser));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    sandboxCodeRef.current = sandboxConfig.deviceCode;
    saveSandboxConfig(sandboxConfig);
  }, [sandboxConfig]);

  const registerSandboxCode = async (activeCode: string) => {
    const cleanCode = activeCode.trim();
    if (!cleanCode) {
      setSandboxRegistered(false);
      return;
    }
    try {
      const res = await fetch('/api/lab-sandbox/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_code: cleanCode })
      });
      setSandboxRegistered(res.ok);
      if (res.ok) {
        setLastFetched(new Date().toLocaleTimeString('vi-VN'));
      }
    } catch {
      setSandboxRegistered(false);
    }
  };

  // Đăng ký mã thiết bị Sandbox với Backend (chỉ trên RAM, không tạo dự án/vật tư/DB)
  useEffect(() => {
    const activeCode = sandboxConfig.deviceCode.trim();
    if (!activeCode) {
      setSandboxRegistered(false);
      return;
    }
    let cancelled = false;

    const runRegister = async () => {
      try {
        const res = await fetch('/api/lab-sandbox/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_code: activeCode })
        });
        if (!cancelled) {
          setSandboxRegistered(res.ok);
          if (res.ok) setLastFetched(new Date().toLocaleTimeString('vi-VN'));
        }
      } catch {
        if (!cancelled) setSandboxRegistered(false);
      }
    };
    runRegister();

    return () => {
      cancelled = true;
      fetch(`/api/lab-sandbox/register/${encodeURIComponent(activeCode)}`, {
        method: 'DELETE'
      }).catch(() => {});
    };
  }, [sandboxConfig.deviceCode]);

  // Kết nối WebSocket Realtime nhận gói MQTT Sandbox
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: any;

    const connectWs = () => {
      try {
        const isLocal =
          typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = isLocal
          ? `ws://${window.location.hostname}:5000/ws`
          : `${wsProtocol}//${window.location.host}/ws`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => setWsStatus('connected');
        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'LAB_SANDBOX_TELEMETRY' && data.device_code) {
              const incomingCode = String(data.device_code).trim().toUpperCase();
              if (incomingCode === sandboxCodeRef.current.trim().toUpperCase()) {
                const incomingShow =
                  data.show && typeof data.show === 'object' ? data.show : {};
                const recAt =
                  String(data.recorded_at || '').trim() ||
                  new Date().toISOString().replace('T', ' ').slice(0, 19);
                setSandboxLiveShow((prev) => {
                  const merged = { ...prev, ...incomingShow };
                  setSandboxHistory((hPrev) =>
                    [{ show: merged, recorded_at: recAt }, ...hPrev].slice(0, 30)
                  );
                  return merged;
                });
                setSandboxLogs((prev) =>
                  [
                    {
                      id: `${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
                      direction: data.is_control_command ? ('OUT' as const) : ('IN' as const),
                      topic: String(data.topic || `3ahome/telemetry/${incomingCode}`),
                      payload: JSON.stringify(incomingShow),
                      time: new Date().toLocaleTimeString('vi-VN')
                    },
                    ...prev
                  ].slice(0, 12)
                );
                setLastFetched(new Date().toLocaleTimeString('vi-VN'));
              }
            }
          } catch {
            // ignore
          }
        };
        ws.onerror = () => setWsStatus('disconnected');
        ws.onclose = () => {
          setWsStatus('disconnected');
          reconnectTimeout = setTimeout(connectWs, 4000);
        };
      } catch {
        setWsStatus('disconnected');
      }
    };

    connectWs();
    return () => {
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, []);

  const sandboxDevice = useMemo(
    () => buildSandboxLabDevice(sandboxConfig, sandboxLiveShow, sandboxHistory),
    [sandboxConfig, sandboxLiveShow, sandboxHistory]
  );

  const activeDevices = useMemo(() => [sandboxDevice], [sandboxDevice]);
  const activeProjectName = sandboxConfig.deviceCode.trim()
    ? `Sandbox Lab (${sandboxConfig.deviceCode.trim()})`
    : 'Sandbox Lab';
  const activeCustomerName = 'Chế độ thử nghiệm độc lập';
  const activeAddress = sandboxConfig.deviceCode.trim()
    ? `MQTT Gateway: ${sandboxConfig.deviceCode.trim()} • Không ghi DB`
    : 'Chưa nhập Mã thiết bị • Không ghi DB';
  const isGwOnline = sandboxRegistered || wsStatus === 'connected';
  const activeAlertCount = useMemo(() => countActiveLabAlerts(activeDevices), [activeDevices]);

  const handleSandboxCommandLocal = (channel: string, value: number) => {
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    setSandboxLiveShow((prev) => {
      const merged = { ...prev, [channel]: value };
      setSandboxHistory((hPrev) =>
        [{ show: merged, recorded_at: nowStr }, ...hPrev].slice(0, 30)
      );
      return merged;
    });
  };

  const handleSimulateSandboxSample = () => {
    const sample: Record<string, number> = {};
    sandboxConfig.channels.forEach((ch) => {
      if (ch.type === 'meter') {
        sample[ch.channel] = Number((22 + Math.random() * 10).toFixed(1));
      } else if (ch.type === 'control' || ch.type === 'timer') {
        const stateVal = Math.random() > 0.4 ? 1 : 0;
        sample[ch.channel] = stateVal;
        if (ch.feedbackChannel) sample[ch.feedbackChannel] = stateVal;
      } else if (ch.type === 'setup') {
        sample[ch.channel] = Math.round(20 + Math.random() * 8);
      } else if (ch.type === 'alarm') {
        sample[ch.channel] = Math.random() > 0.65 ? 1 : 0;
      }
    });
    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    setSandboxLiveShow((prev) => {
      const merged = { ...prev, ...sample };
      setSandboxHistory((hPrev) =>
        [{ show: merged, recorded_at: nowStr }, ...hPrev].slice(0, 30)
      );
      return merged;
    });
    setSandboxLogs((prev) =>
      [
        {
          id: `${Date.now()}_sim`,
          direction: 'IN' as const,
          topic: `3ahome/telemetry/${sandboxConfig.deviceCode} (Mẫu)`,
          payload: JSON.stringify(sample),
          time: new Date().toLocaleTimeString('vi-VN')
        },
        ...prev
      ].slice(0, 12)
    );
    setLastFetched(new Date().toLocaleTimeString('vi-VN'));
    triggerToast('Đã tạo gói đo mẫu cho Sandbox Lab (không ghi DB).');
  };

  const handleLogout = () => {
    localStorage.removeItem('aaa_admin_auth');
    sessionStorage.removeItem('aaa_admin_auth');
    window.location.hash = '#home';
    window.history.pushState(null, '', '/#home');
    window.dispatchEvent(new Event('popstate'));
    window.dispatchEvent(new Event('hashchange'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentFullName = currentUser?.full_name || currentUser?.username || 'Quản Trị Viên 3A';

  return (
    <div className="dash-layout">
      {/* Toast thông báo */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            zIndex: 9999,
            background: '#0f172a',
            color: '#ffffff',
            padding: '12px 18px',
            borderRadius: '10px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.86rem',
            fontWeight: 600,
            border: '1px solid rgba(56, 189, 248, 0.3)'
          }}
        >
          <CheckCircle2 size={18} color="#38bdf8" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. SIDEBAR */}
      <DashAside
        activeTab="lab"
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        triggerToast={triggerToast}
      />

      {/* 2. NỘI DUNG CHÍNH */}
      <div className="dash-main">
        <DashHeader
          title="Sandbox Lab — Thử Nghiệm IoTGateway Độc Lập"
          subtitle="Tương tác MQTT 2 chiều với IoTGateway thật trên 5 màn hình Đo lường, Điều khiển, Lịch vận hành, Cảnh báo và Biểu đồ (không ghi DB, không trừ kho)"
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
          currentFullName={currentFullName}
          refreshTitle="Kết nối lại Sandbox MQTT"
          onRefresh={() => {
            registerSandboxCode(sandboxConfig.deviceCode);
            triggerToast('Đã đồng bộ lại kết nối Sandbox MQTT!');
          }}
          triggerToast={triggerToast}
          handleLogout={handleLogout}
        />

        <div className="dash-content" style={{ padding: '20px 24px', overflowY: 'auto', display: 'block' }}>
          {/* KHUNG CẤU HÌNH SANDBOX LAB */}
          <LabSandboxPanel
            config={sandboxConfig}
            isRegistered={sandboxRegistered}
            logs={sandboxLogs}
            onChangeConfig={setSandboxConfig}
            onApplyDeviceCode={(nextCode) => {
              setSandboxConfig((prev) => ({ ...prev, deviceCode: nextCode }));
              setSandboxLiveShow({});
              setSandboxHistory([]);
              setSandboxLogs([]);
              triggerToast(`Đã chuyển Sandbox sang mã thiết bị [${nextCode}] (lắng nghe MQTT thật).`);
            }}
            onSimulateSamplePacket={handleSimulateSandboxSample}
            onClearLiveValues={() => {
              setSandboxLiveShow({});
              setSandboxHistory([]);
              setSandboxLogs([]);
              triggerToast('Đã xoá sạch dữ liệu đo tạm thời trong Sandbox.');
            }}
            onResetDefault={() => {
              setSandboxConfig(DEFAULT_SANDBOX_CONFIG);
              setSandboxLiveShow({});
              setSandboxHistory([]);
              setSandboxLogs([]);
              triggerToast('Đã khôi phục cấu hình kênh mẫu mặc định cho Sandbox.');
            }}
          />

          {/* THANH CHỌN NHANH 5 MÀN HÌNH + TRẠNG THÁI WS */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              marginBottom: '16px'
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              {(
                [
                  { key: 'all', label: 'Tất cả (5 màn hình)' },
                  { key: 'meter', label: 'Đo lường' },
                  { key: 'control', label: 'Điều khiển' },
                  { key: 'timer', label: 'Lịch vận hành' },
                  { key: 'alert', label: 'Cảnh báo', badge: activeAlertCount },
                  { key: 'diagram', label: 'Biểu đồ' }
                ] as Array<{ key: 'all' | 'meter' | 'control' | 'timer' | 'alert' | 'diagram'; label: string; badge?: number }>
              ).map((tab) => {
                const isSelected = selectedView === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedView(tab.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${isSelected ? '#1D58BB' : '#CBD5E1'}`,
                      backgroundColor: isSelected ? '#1D58BB' : '#FFFFFF',
                      color: isSelected ? '#FFFFFF' : '#334155',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && tab.badge > 0 && (
                      <span
                        style={{
                          padding: '1px 6px',
                          borderRadius: '999px',
                          backgroundColor: isSelected ? '#FFFFFF' : '#DC2626',
                          color: isSelected ? '#DC2626' : '#FFFFFF',
                          fontSize: '10.5px',
                          fontWeight: 800
                        }}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div
                style={{
                  padding: '6px 12px',
                  borderRadius: '20px',
                  backgroundColor: wsStatus === 'connected' ? '#F0FDF4' : '#FEF2F2',
                  border: `1px solid ${wsStatus === 'connected' ? '#BBF7D0' : '#FECACA'}`,
                  fontSize: '12px',
                  fontWeight: 600,
                  color: wsStatus === 'connected' ? '#16A34A' : '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: wsStatus === 'connected' ? '#22C55E' : '#EF4444'
                  }}
                />
                <span>
                  {wsStatus === 'connected' ? 'Realtime WS Online' : 'WS Offline'} • {lastFetched}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  registerSandboxCode(sandboxConfig.deviceCode);
                  triggerToast('Đã làm mới đăng ký Sandbox MQTT!');
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#1D58BB',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} />
                <span>Kết nối lại</span>
              </button>
            </div>
          </div>

          {/* 5 WIDGET MÔ PHỎNG ĐẦY ĐỦ AAA_MOBILE & AAA_ANDROID */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                selectedView === 'all' ? 'repeat(auto-fit, minmax(340px, 1fr))' : 'minmax(340px, 640px)',
              gap: '20px',
              alignItems: 'start'
            }}
          >
            {/* CỘT 1: ĐO LƯỜNG (meter_dashboard_screen.dart) */}
            {(selectedView === 'all' || selectedView === 'meter') && (
              <div
                style={{
                  backgroundColor: '#F8FAFC',
                  borderRadius: '20px',
                  border: '1px solid #CBD5E1',
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <LayoutDashboard size={18} color="#1D58BB" />
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Đo lường (Meter)
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: '#1D58BB',
                      backgroundColor: '#EFF6FF',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    Cột meter • units
                  </span>
                </div>

                <div style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                  <MainDashboardWidget
                    projectName={activeProjectName}
                    customerName={activeCustomerName}
                    devices={activeDevices}
                    isGwOnline={isGwOnline}
                  />
                </div>
              </div>
            )}

            {/* CỘT 2: ĐIỀU KHIỂN (control_dashboard_screen.dart) */}
            {(selectedView === 'all' || selectedView === 'control') && (
              <div
                style={{
                  backgroundColor: '#F8FAFC',
                  borderRadius: '20px',
                  border: '1px solid #CBD5E1',
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sliders size={18} color="#1D58BB" />
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Điều khiển (Control & Setup)
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: '#1D58BB',
                      backgroundColor: '#EFF6FF',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    control • setup • feedback
                  </span>
                </div>

                <div style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                  <ControlDashboardWidget
                    projectName={activeProjectName}
                    address={activeAddress}
                    isGwOnline={isGwOnline}
                    devices={activeDevices}
                    sandboxMode={true}
                    onSandboxCommand={handleSandboxCommandLocal}
                    onCommandSent={(msg) => triggerToast(msg)}
                  />
                </div>
              </div>
            )}

            {/* CỘT 3: LỊCH VẬN HÀNH (calendar_dashboard_screen.dart) */}
            {(selectedView === 'all' || selectedView === 'timer') && (
              <div
                style={{
                  backgroundColor: '#F8FAFC',
                  borderRadius: '20px',
                  border: '1px solid #CBD5E1',
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CalendarClock size={18} color="#7C3AED" />
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Lịch vận hành (Timer)
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: '#7C3AED',
                      backgroundColor: '#FAF5FF',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    Cột timer
                  </span>
                </div>

                <div style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                  <TimerDashboardWidget
                    devices={activeDevices}
                    sandboxMode={true}
                    onSandboxCommand={handleSandboxCommandLocal}
                    onCommandSent={(msg) => triggerToast(msg)}
                  />
                </div>
              </div>
            )}

            {/* CỘT 4: CẢNH BÁO (alert_dashboard_screen.dart) */}
            {(selectedView === 'all' || selectedView === 'alert') && (
              <div
                style={{
                  backgroundColor: '#F8FAFC',
                  borderRadius: '20px',
                  border: `1px solid ${activeAlertCount > 0 ? '#FCA5A5' : '#CBD5E1'}`,
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BellRing size={18} color="#DC2626" />
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Cảnh báo (Alarm & Feedback)
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: activeAlertCount > 0 ? '#FFFFFF' : '#16A34A',
                      backgroundColor: activeAlertCount > 0 ? '#DC2626' : '#DCFCE7',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    {activeAlertCount > 0 ? `${activeAlertCount} cảnh báo` : 'Ổn định (0)'}
                  </span>
                </div>

                <div style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                  <AlertDashboardWidget devices={activeDevices} />
                </div>
              </div>
            )}

            {/* CỘT 5: BIỂU ĐỒ (diagram_dashboard_screen.dart) */}
            {(selectedView === 'all' || selectedView === 'diagram') && (
              <div
                style={{
                  backgroundColor: '#F8FAFC',
                  borderRadius: '20px',
                  border: '1px solid #CBD5E1',
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    backgroundColor: '#FFFFFF',
                    borderBottom: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BarChart3 size={18} color="#1D58BB" />
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Biểu đồ (Diagram)
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: '#1D58BB',
                      backgroundColor: '#EFF6FF',
                      padding: '3px 8px',
                      borderRadius: '6px'
                    }}
                  >
                    Line & Bar Chart
                  </span>
                </div>

                <div style={{ padding: '16px', maxHeight: '78vh', overflowY: 'auto' }}>
                  <DiagramDashboardWidget
                    projectName={activeProjectName}
                    isGwOnline={isGwOnline}
                    devices={activeDevices}
                    onRefresh={() => {
                      registerSandboxCode(sandboxConfig.deviceCode);
                      triggerToast('Đã làm mới biểu đồ Sandbox!');
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
