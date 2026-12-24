import React, { useState, useEffect, useRef } from 'react';
import '../dash/Dash.css';
import { DashAside } from '../../components/common/DashAside';
import { DashHeader } from '../../components/common/DashHeader';
import { DashPopup } from '../../components/common/DashPopup';
import {
  RefreshCw, Cpu, Search, Building2, CheckCircle2,
  Server, ChevronDown, ChevronRight, BarChart3, Trash2, X
} from 'lucide-react';
import {
  getDeviceIconsByCategory,
  getDeviceIconById,
  type DeviceIconCategory
} from '../../constants/deviceIcons';
// icon catalog imports aligned to preserve line count
//
//
//
import { ProjectTelemetryChartModal } from './widget/ProjectTelemetryChartModal';
import { ChannelExportModal, type ChannelExportProject } from './widget/OperateList';

interface CurrentUserData {
  id?: number;
  full_name?: string;
  gmail?: string;
  username?: string;
}

export interface TelemetryDeviceRow {
  id?: number;
  device_id: number;
  device_code: string;
  device_name: string;
  device_type: string;
  slave_address: number;
  floor?: string;
  gateway_id?: number;
  gateway_sn?: string;
  gateway_ip?: string;
  gateway_status?: 'online' | 'offline';
  location_id?: number;
  project_name?: string;
  project_address?: string;
  show?: any;
  note?: string | null;
  meter?: string | null;
  control?: string | null;
  setup?: string | null;
  timer?: string | null;
  device_groups?: string | null;
  units?: string | null;
  feedback?: string | null; alarm?: string | null; icon?: string | null;
  recorded_at: string;
}

export const normalizeMeterControlValue = (raw: any): string => {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'object') {
    try {
      const str = JSON.stringify(raw);
      return str && str !== '{}' && str !== '[]' && str !== 'null' ? str : '';
    } catch {
      return '';
    }
  }
  const trimmed = String(raw).trim();
  if (
    !trimmed ||
    trimmed === '[object Object]' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed === '{}' ||
    trimmed === '[]'
  ) {
    return '';
  }
  return trimmed;
};

export const parseMeterControlMap = (raw?: any): Record<string, string> => {
  if (raw === null || raw === undefined) return {};
  const map: Record<string, string> = {};

  const applyParsed = (val: any): boolean => {
    if (Array.isArray(val)) {
      val.forEach((item) => {
        const s = String(item || '')
          .trim()
          .replace(/^['"{}[\]]+|['"{}[\]]+$/g, '')
          .toLowerCase();
        if (/^m\d+$/i.test(s)) {
          map[s] = '';
        }
      });
      return true;
    }
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([k, v]) => {
        const s = String(k || '')
          .trim()
          .replace(/^['"{}[\]]+|['"{}[\]]+$/g, '')
          .toLowerCase();
        if (/^m\d+$/i.test(s)) {
          map[s] = v !== null && v !== undefined && typeof v !== 'object' ? String(v).trim() : '';
        }
      });
      return true;
    }
    return false;
  };

  if (typeof raw === 'object') {
    applyParsed(raw);
    return map;
  }

  if (typeof raw !== 'string') return {};
  let trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed === '[object Object]' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed === '{}' ||
    trimmed === '[]'
  ) {
    return {};
  }

  try {
    let parsed = JSON.parse(trimmed);
    if (typeof parsed === 'string') {
      trimmed = parsed.trim();
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        // giữ nguyên chuỗi đã giải mã lớp đầu
      }
    }
    if (applyParsed(parsed)) {
      return map;
    }
  } catch {
    // fallback
  }

  trimmed.split(/[\r\n,;]+/).forEach((part) => {
    const line = part.trim();
    if (!line) return;
    const kv = line.match(/^\s*['"{[]*(m\d+)['"}\]]*\s*[:=-]\s*(.*)\s*$/i);
    if (kv) {
      const cleanVal = kv[2].trim().replace(/^['"]+|['"}]+$/g, '').trim();
      map[kv[1].toLowerCase()] = cleanVal;
      return;
    }
    line.split(/[\s|]+/).forEach((token) => {
      const s = token
        .trim()
        .replace(/^['"{}[\]()]+|['"{}[\]()]+$/g, '')
        .toLowerCase();
      if (/^m\d+$/i.test(s) && !(s in map)) {
        map[s] = '';
      }
    });
  });
  return map;
};

export const serializeMeterControlMap = (map: Record<string, string>): string => {
  const keys = Object.keys(map)
    .map((k) => k.trim().toLowerCase())
    .filter((k) => /^m\d+$/i.test(k))
    .sort((a, b) => (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0));
  if (keys.length === 0) return '';
  const ordered: Record<string, string> = {};
  keys.forEach((k) => {
    ordered[k] = String(map[k] ?? '').trim();
  });
  return JSON.stringify(ordered);
};

export const parseMColList = (raw?: any): string[] => {
  const map = parseMeterControlMap(raw);
  return Object.keys(map).sort((a, b) => (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0));
};

export interface DeviceGroupItem {
  id: string;
  name: string;
  channels: string[];
}

export const parseDeviceGroups = (raw?: any): DeviceGroupItem[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((g) => g && typeof g === 'object' && String(g.name || '').trim() !== '')
      .map((g, idx) => ({
        id: String(g.id || `g${idx + 1}`).trim(),
        name: String(g.name).trim(),
        channels: Array.isArray(g.channels)
          ? Array.from(
            new Set(
              g.channels
                .map((c: any) => String(c || '').trim().toLowerCase())
                .filter((c: string) => /^m\d+$/i.test(c))
            )
          )
          : []
      }));
  } catch {
    return [];
  }
};

export const serializeDeviceGroups = (groups: DeviceGroupItem[]): string => {
  if (!Array.isArray(groups) || groups.length === 0) return '';
  const cleaned = groups
    .filter((g) => g && String(g.name || '').trim() !== '')
    .map((g, idx) => ({
      id: String(g.id || `g${idx + 1}`).trim(),
      name: String(g.name).trim(),
      channels: Array.from(
        new Set(
          (g.channels || [])
            .map((c) => String(c || '').trim().toLowerCase())
            .filter((c) => /^m\d+$/i.test(c))
        )
      ).sort((a, b) => (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0))
    }));
  return cleaned.length > 0 ? JSON.stringify(cleaned) : '';
};

export const extractMValues = (row: any): Record<string, any> => {
  const result: Record<string, any> = {};
  const parseObj = (val: any) => {
    if (!val) return null;
    if (typeof val === 'object') return val;
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        return null;
      }
    }
    return null;
  };

  const showObj = parseObj(row?.show);
  const source = showObj?.values || showObj || {};

  Object.keys(source).forEach((k) => {
    if (/^m\d+$/i.test(k) && source[k] !== undefined && source[k] !== null) {
      result[k.toLowerCase()] = source[k];
    }
  });

  if (Object.keys(result).length === 0 && source && typeof source === 'object') {
    const ignored = new Set([
      'device_code',
      'device_id',
      'deviceId',
      'deviceCode',
      'device_name',
      'device_type',
      'floor',
      'timestamp',
      'status',
      'gateway',
      'values'
    ]);
    const otherKeys = Object.keys(source).filter(
      (k) => !ignored.has(k) && source[k] !== null && source[k] !== undefined && typeof source[k] !== 'object'
    );
    otherKeys.forEach((k, idx) => {
      result[`m${idx + 1}`] = source[k];
    });
  }

  return result;
};

export const getMaxMIndex = (rows: any[]): number => {
  let maxIdx = 0;
  rows.forEach((r) => {
    const mVals = extractMValues(r);
    Object.keys(mVals).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
    parseMColList(r?.meter).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
    parseMColList(r?.control).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
    parseMColList(r?.setup).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
    parseMColList(r?.timer).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
    parseMColList(r?.alarm).forEach((k) => {
      const match = k.match(/^m(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxIdx) maxIdx = num;
      }
    });
  });
  return maxIdx;
};

export const parseRecordedAtMs = (val?: string): number => {
  if (!val) return 0;
  const trimmed = String(val).trim();
  const vnMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (vnMatch) {
    const [, dd, mm, yyyy, hh, min, ss = '0'] = vnMatch;
    return new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min), Number(ss)).getTime();
  }
  const isoStr = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const parsed = Date.parse(isoStr);
  return Number.isNaN(parsed) ? 0 : parsed;
};

export const sortRowsNewestFirst = <T extends { recorded_at?: string; id?: number; device_id?: number }>(rows: T[]): T[] => {
  return [...rows].sort((a, b) => {
    const diff = parseRecordedAtMs(b.recorded_at) - parseRecordedAtMs(a.recorded_at);
    if (diff !== 0) return diff;
    return (Number(b.id || b.device_id) || 0) - (Number(a.id || a.device_id) || 0);
  });
};

export const TELEMETRY_PARAM_OPTIONS: string[] = [
  'Nhiệt độ',
  'Độ ẩm',
  'Điện áp',
  'Độ sáng',
  'Tốc độ',
  'Áp lực',
  'Lưu lượng',
  'Nồng độ',
  'Dòng điện',
  'Công suất',
  'Tần số',
  'Điện năng',
  'Mức độ',
  'Điều khiển quạt',
  'Cài đặt nhiệt độ'
];

export const parseNoteMapping = (rawNote?: string | null): Record<string, string> => {
  if (!rawNote || typeof rawNote !== 'string') return {};
  const trimmed = rawNote.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const map: Record<string, string> = {};
      Object.entries(parsed).forEach(([k, v]) => {
        if (v !== null && v !== undefined && String(v).trim() !== '') {
          map[k.toLowerCase()] = String(v).trim();
        }
      });
      return map;
    }
  } catch {
    const map: Record<string, string> = {};
    trimmed.split(/\r?\n|,/).forEach((line) => {
      const m = line.match(/^\s*(m\d+)\s*[:=-]\s*(.+)\s*$/i);
      if (m) {
        map[m[1].toLowerCase()] = m[2].trim();
      }
    });
    return map;
  }
  return {};
};

export interface ProjectGroup {
  location_id?: number;
  project_name: string;
  project_address?: string;
  gateway_sn?: string;
  gateway_ip?: string;
  gateway_status?: 'online' | 'offline';
  latest_recorded_at?: string;
  devices: TelemetryDeviceRow[];
}

export const DashOperate: React.FC = () => {
  const [activeTab] = useState('operate');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUserData | null>(null);

  // Danh sách dữ liệu viễn trắc (mỗi thiết bị là 1 hàng trong DB)
  const [telemetryList, setTelemetryList] = useState<TelemetryDeviceRow[]>([]);
  // Lịch sử các gói tin MQTT nhận được theo từng thiết bị để hiển thị các hàng trong bảng Giá trị
  const [deviceRowsMap, setDeviceRowsMap] = useState<Record<string, TelemetryDeviceRow[]>>({});
  // Danh sách cột m tuỳ chỉnh và danh sách cột m đã xoá của từng thiết bị
  const [customMColsMap, setCustomMColsMap] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('aaa_telemetry_m_col_list');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [removedMColsMap, setRemovedMColsMap] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem('aaa_telemetry_removed_m_cols');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  // Trạng thái hiển thị khung nhập tên nhóm khi nhấn + Thêm nhóm
  const [addGroupMenu, setAddGroupMenu] = useState<{
    projectName: string;
    groupDevKeys: string[];
    devices: TelemetryDeviceRow[];
    top: number;
    left: number;
  } | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);
  // Nhóm đang chọn trong khung Chọn loại cột thêm (+ Thêm thiết bị)
  const [selectedAddGroupId, setSelectedAddGroupId] = useState<string>('');
  // Bảng chọn đơn vị / chế độ phản hồi hiển thị bên cạnh khung Thêm thiết bị khi nhấn Đo lường / Công tắc / Dải nhiệt độ / Hẹn giờ
  const [addColUnitPicker, setAddColUnitPicker] = useState<'meter' | 'control' | 'setup' | 'timer' | null>(null);
  // Bảng chọn Icon hiển thị sau khi chọn đơn vị / chế độ phản hồi (hoặc trực tiếp khi nhấn Cảnh báo)
  const [addColIconPicker, setAddColIconPicker] = useState<{
    colType: DeviceIconCategory;
    selectedUnit?: string;
    withFeedback?: boolean;
  } | null>(null);
  // Trạng thái hiển thị khung chọn Đo lường / Điều khiển khi nhấn + Thêm thiết bị
  const [addColMenu, setAddColMenu] = useState<{
    projectName: string;
    groupDevKeys: string[];
    devices: TelemetryDeviceRow[];
    currentCols: string[];
    top: number;
    left: number;
  } | null>(null);
  // Trạng thái hiển thị bảng chọn xoá nhiều nhóm
  const [deleteGroupModal, setDeleteGroupModal] = useState<{
    devKey: string;
    devices: TelemetryDeviceRow[];
    deviceName: string;
    groups: DeviceGroupItem[];
    selected: string[];
  } | null>(null);
  // Trạng thái hiển thị bảng chọn xoá nhiều cột m
  const [deleteColModal, setDeleteColModal] = useState<{
    devKey: string;
    groupDevKeys?: string[];
    devices?: TelemetryDeviceRow[];
    deviceName: string;
    columns: string[];
    selected: string[];
  } | null>(null);
  // Trạng thái nhập / sửa ghi chú (note) dạng JSON mapping m1, m2, m3... và xem cửa sổ chi tiết note
  const [editingNoteGroupKey, setEditingNoteGroupKey] = useState<string | null>(null);
  const [noteDraftMap, setNoteDraftMap] = useState<Record<string, string>>({});
  const [noteTypeDraftMap, setNoteTypeDraftMap] = useState<Record<string, 'meter' | 'control' | 'setup' | 'timer' | 'alarm'>>({});
  const [noteUnitDraftMap, setNoteUnitDraftMap] = useState<Record<string, string>>({});
  const [noteIconDraftMap, setNoteIconDraftMap] = useState<Record<string, string>>({});
  const [noteGroupNameDraft, setNoteGroupNameDraft] = useState<string>('');
  const [confirmActionModal, setConfirmActionModal] = useState<{
    message: string;
    onConfirm: () => void | Promise<void>;
  } | null>(null);
  const [expandedNoteGroups, setExpandedNoteGroups] = useState<Record<string, boolean>>({});
  const [savingNoteDevId, setSavingNoteDevId] = useState<number | null>(null);
  const [viewingNoteModal, setViewingNoteModal] = useState<{
    device_id: number;
    device_code: string;
    device_name: string;
    note: string;
    mCols: string[];
    meterMap?: Record<string, string>;
    controlMap?: Record<string, string>;
    setupMap?: Record<string, string>;
    timerMap?: Record<string, string>;
    alarmMap?: Record<string, string>;
  } | null>(null);
  const [noteDropdownMenu, setNoteDropdownMenu] = useState<{
    device_id: number;
    device_code: string;
    device_name: string;
    note: string;
    mCols: string[];
    meterMap: Record<string, string>;
    controlMap: Record<string, string>;
    setupMap: Record<string, string>;
    timerMap: Record<string, string>;
    alarmMap?: Record<string, string>;
    entries: {
      mKey: string;
      typeLabel: string;
      groupName?: string;
      bg: string;
      color: string;
      border: string;
      label: string;
    }[];
    parsedMap: Record<string, string>;
    initTypes: Record<string, 'meter' | 'control' | 'setup' | 'timer' | 'alarm'>;
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastFetched, setLastFetched] = useState<string>('');
  const [wsStatus, setWsStatus] = useState<'connected' | 'connecting' | 'disconnected'>('connecting');

  // Trạng thái đóng/mở dropdown của từng Dự án (mặc định thu gọn tất cả)
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  // Dự án được chọn để xem Biểu đồ viễn trắc (telemetry_history)
  const [selectedChartProject, setSelectedChartProject] = useState<ProjectGroup | null>(null);
  // Dự án được chọn để xem & xuất Bảng cấu hình kênh cho IoTGateway công trường
  const [exportChannelProject, setExportChannelProject] = useState<ChannelExportProject | null>(null);
  const [syncingMissingDevices, setSyncingMissingDevices] = useState(false);
  const [showRefreshTooltip, setShowRefreshTooltip] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);

  // Bộ lọc
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProject, setFilterProject] = useState<string>('all');
  const [filterGateway, setFilterGateway] = useState<string>('all');

  const wsRef = useRef<WebSocket | null>(null);
  const pollTimerRef = useRef<any>(null);
  const meterControlCacheRef = useRef<
    Record<string, { meter?: string; control?: string; setup?: string; timer?: string; alarm?: string; icon?: string; device_groups?: string; units?: string; feedback?: string; updatedAt?: number }>
  >((() => {
    try {
      const saved = localStorage.getItem('aaa_telemetry_meter_control_cache');
      if (!saved) return {};
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== 'object') return {};
      const cleaned: Record<string, { meter?: string; control?: string; setup?: string; timer?: string; alarm?: string; icon?: string; device_groups?: string; units?: string; feedback?: string; updatedAt?: number }> = {};
      Object.entries(parsed).forEach(([k, v]: [string, any]) => {
        if (v && typeof v === 'object') {
          cleaned[k] = {
            meter: normalizeMeterControlValue(v.meter),
            control: normalizeMeterControlValue(v.control),
            setup: normalizeMeterControlValue(v.setup),
            timer: normalizeMeterControlValue(v.timer),
            alarm: normalizeMeterControlValue(v.alarm),
            icon: normalizeMeterControlValue(v.icon),
            device_groups: normalizeMeterControlValue(v.device_groups),
            units: normalizeMeterControlValue(v.units),
            feedback: normalizeMeterControlValue(v.feedback),
            updatedAt: Number(v.updatedAt) || 0
          };
        }
      });
      return cleaned;
    } catch {
      return {};
    }
  })());

  const saveMeterControlCache = (
    devKey: string,
    meterStr: string,
    controlStr: string,
    setupStr = '',
    timerStr = '',
    deviceGroupsStr?: string,
    unitsStr?: string,
    feedbackStr?: string,
    alarmStr?: string,
    iconStr?: string
  ) => {
    const prevGroups = meterControlCacheRef.current[devKey]?.device_groups || '';
    const prevUnits = meterControlCacheRef.current[devKey]?.units || '';
    const prevFeedback = meterControlCacheRef.current[devKey]?.feedback || '';
    const prevAlarm = meterControlCacheRef.current[devKey]?.alarm || '';
    const prevIcon = meterControlCacheRef.current[devKey]?.icon || '';
    meterControlCacheRef.current = {
      ...meterControlCacheRef.current,
      [devKey]: {
        meter: normalizeMeterControlValue(meterStr),
        control: normalizeMeterControlValue(controlStr),
        setup: normalizeMeterControlValue(setupStr),
        timer: normalizeMeterControlValue(timerStr),
        alarm:
          alarmStr !== undefined
            ? normalizeMeterControlValue(alarmStr)
            : prevAlarm,
        icon:
          iconStr !== undefined
            ? normalizeMeterControlValue(iconStr)
            : prevIcon,
        device_groups:
          deviceGroupsStr !== undefined
            ? normalizeMeterControlValue(deviceGroupsStr)
            : prevGroups,
        units:
          unitsStr !== undefined
            ? normalizeMeterControlValue(unitsStr)
            : prevUnits,
        feedback:
          feedbackStr !== undefined
            ? normalizeMeterControlValue(feedbackStr)
            : prevFeedback,
        updatedAt: Date.now()
      }
    };
    try {
      localStorage.setItem(
        'aaa_telemetry_meter_control_cache',
        JSON.stringify(meterControlCacheRef.current)
      );
    } catch {
      // ignore
    }
  };

  const resolveDeviceMeterRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.meter !== undefined) {
      return normalizeMeterControlValue(cached.meter);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.meter);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.meter));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    const cachedNorm = normalizeMeterControlValue(cached?.meter);
    if (cachedNorm) {
      const cachedMap = parseMeterControlMap(cachedNorm);
      if (Object.keys(cachedMap).length > 0) {
        return serializeMeterControlMap(cachedMap);
      }
    }
    return (
      normalizeMeterControlValue(dev?.meter) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.meter) !== '')?.meter) ||
      cachedNorm ||
      ''
    );
  };

  const resolveDeviceControlRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.control !== undefined) {
      return normalizeMeterControlValue(cached.control);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.control);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.control));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    const cachedNorm = normalizeMeterControlValue(cached?.control);
    if (cachedNorm) {
      const cachedMap = parseMeterControlMap(cachedNorm);
      if (Object.keys(cachedMap).length > 0) {
        return serializeMeterControlMap(cachedMap);
      }
    }
    return (
      normalizeMeterControlValue(dev?.control) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.control) !== '')?.control) ||
      cachedNorm ||
      ''
    );
  };

  const resolveDeviceSetupRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.setup !== undefined) {
      return normalizeMeterControlValue(cached.setup);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.setup);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.setup));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    const cachedNorm = normalizeMeterControlValue(cached?.setup);
    if (cachedNorm) {
      const cachedMap = parseMeterControlMap(cachedNorm);
      if (Object.keys(cachedMap).length > 0) {
        return serializeMeterControlMap(cachedMap);
      }
    }
    return (
      normalizeMeterControlValue(dev?.setup) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.setup) !== '')?.setup) ||
      cachedNorm ||
      ''
    );
  };

  const resolveDeviceTimerRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.timer !== undefined) {
      return normalizeMeterControlValue(cached.timer);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.timer);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.timer));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    const cachedNorm = normalizeMeterControlValue(cached?.timer);
    if (cachedNorm) {
      const cachedMap = parseMeterControlMap(cachedNorm);
      if (Object.keys(cachedMap).length > 0) {
        return serializeMeterControlMap(cachedMap);
      }
    }
    return (
      normalizeMeterControlValue(dev?.timer) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.timer) !== '')?.timer) ||
      cachedNorm ||
      ''
    );
  };

  const resolveDeviceAlarmRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.alarm !== undefined) {
      return normalizeMeterControlValue(cached.alarm);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.alarm);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.alarm));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    const cachedNorm = normalizeMeterControlValue(cached?.alarm);
    if (cachedNorm) {
      const cachedMap = parseMeterControlMap(cachedNorm);
      if (Object.keys(cachedMap).length > 0) {
        return serializeMeterControlMap(cachedMap);
      }
    }
    return (
      normalizeMeterControlValue(dev?.alarm) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.alarm) !== '')?.alarm) ||
      cachedNorm ||
      ''
    );
  };

  const resolveDeviceGroupsRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.device_groups !== undefined) {
      return normalizeMeterControlValue(cached.device_groups);
    }
    const devNorm = normalizeMeterControlValue(dev?.device_groups);
    if (devNorm) return devNorm;
    const rowNorm = normalizeMeterControlValue(
      rows?.find((r) => normalizeMeterControlValue(r?.device_groups) !== '')?.device_groups
    );
    if (rowNorm) return rowNorm;
    return normalizeMeterControlValue(cached?.device_groups) || '';
  };

  const resolveDeviceUnitsRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.units !== undefined) {
      return normalizeMeterControlValue(cached.units);
    }
    const devNorm = normalizeMeterControlValue(dev?.units);
    if (devNorm) return devNorm;
    const rowNorm = normalizeMeterControlValue(
      rows?.find((r) => normalizeMeterControlValue(r?.units) !== '')?.units
    );
    if (rowNorm) return rowNorm;
    return normalizeMeterControlValue(cached?.units) || '';
  };

  const resolveDeviceFeedbackRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.feedback !== undefined) {
      return normalizeMeterControlValue(cached.feedback);
    }
    const devNorm = normalizeMeterControlValue(dev?.feedback);
    if (devNorm) return devNorm;
    const rowNorm = normalizeMeterControlValue(
      rows?.find((r) => normalizeMeterControlValue(r?.feedback) !== '')?.feedback
    );
    if (rowNorm) return rowNorm;
    return normalizeMeterControlValue(cached?.feedback) || '';
  };

  const resolveDeviceIconRaw = (dev: TelemetryDeviceRow, rows: TelemetryDeviceRow[]): string => {
    const dKey = dev.device_code || String(dev.device_id);
    const cached = meterControlCacheRef.current[dKey];
    const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);
    if (isRecentLocalSave && cached && cached.icon !== undefined) {
      return normalizeMeterControlValue(cached.icon);
    }
    const mergedMap: Record<string, string> = {};
    const collect = (val: any) => {
      const parsed = parseMeterControlMap(val);
      Object.entries(parsed).forEach(([k, v]) => {
        if (!(k in mergedMap) || (mergedMap[k] === '' && v !== '')) {
          mergedMap[k] = v;
        }
      });
    };
    collect(dev?.icon);
    if (Array.isArray(rows)) {
      rows.forEach((r) => collect(r?.icon));
    }
    if (Object.keys(mergedMap).length > 0) {
      return serializeMeterControlMap(mergedMap);
    }
    return (
      normalizeMeterControlValue(dev?.icon) ||
      normalizeMeterControlValue(rows?.find((r) => normalizeMeterControlValue(r?.icon) !== '')?.icon) ||
      normalizeMeterControlValue(cached?.icon) ||
      ''
    );
  };

  // Chiều cao tối đa cho khung sửa ghi chú (chế độ xem chỉ hiển thị 1 hàng kèm dropdown)
  const NOTE_EDIT_ROW_H = 24;
  const NOTE_EDIT_GAP = 4;
  const NOTE_EDIT_MAX_H = 2 + 4 + 5 * (NOTE_EDIT_ROW_H + NOTE_EDIT_GAP) + Math.floor(NOTE_EDIT_ROW_H / 2); // 158px

  const getDeviceRowHeightPx = (
    dev: TelemetryDeviceRow,
    histRows: TelemetryDeviceRow[],
    mCols: string[]
  ): number => {
    const isEditing = Boolean(editingNoteGroupKey && editingNoteGroupKey.startsWith(`${dev.device_id}::`));
    if (!isEditing) {
      return 52;
    }
    const displayMCols = mCols;
    const totalChannels = displayMCols.length;
    const noteNeededH = Math.min(
      10 + Math.max(totalChannels, 1) * NOTE_EDIT_ROW_H + Math.max(totalChannels - 1, 0) * NOTE_EDIT_GAP,
      NOTE_EDIT_MAX_H
    );
    const requiredBlockH = noteNeededH + 10;
    const baseRowH = histRows.length === 1 ? 86 : 52;
    return Math.max(baseRowH, Math.ceil(requiredBlockH / Math.max(histRows.length, 1)));
  };

  const getDeviceMColumns = (devKey: string, rows: any[]): string[] => {
    const removed = new Set(removedMColsMap[devKey] || []);
    const custom = customMColsMap[devKey] || [];
    const merged = new Set<string>();
    rows.forEach((r) => {
      Object.keys(extractMValues(r)).forEach((k) => {
        const lk = k.toLowerCase();
        if (/^m\d+$/i.test(lk) && !removed.has(lk)) {
          merged.add(lk);
        }
      });
      parseMColList(r?.meter).forEach((c) => {
        merged.add(c);
      });
      parseMColList(r?.control).forEach((c) => {
        merged.add(c);
      });
      parseMColList(r?.setup).forEach((c) => {
        merged.add(c);
      });
      parseMColList(r?.timer).forEach((c) => {
        merged.add(c);
      });
      parseMColList(r?.alarm).forEach((c) => {
        merged.add(c);
      });
      Object.values(parseMeterControlMap(r?.feedback)).forEach((fb) => {
        const lfb = String(fb || '').trim().toLowerCase();
        if (/^m\d+$/i.test(lfb) && !removed.has(lfb)) {
          merged.add(lfb);
        }
      });
    });
    custom.forEach((c) => {
      if (!removed.has(c)) merged.add(c);
    });
    return Array.from(merged).sort((a, b) => {
      const na = parseInt(a.replace(/^m/i, ''), 10) || 0;
      const nb = parseInt(b.replace(/^m/i, ''), 10) || 0;
      return na - nb;
    });
  };

  const persistMeterControlToDb = async (
    deviceIds: number[],
    payload: {
      meter?: string;
      control?: string;
      setup?: string;
      timer?: string;
      alarm?: string;
      icon?: string;
      device_groups?: string;
      units?: string;
      feedback?: string;
      remove_channels?: string[];
    }
  ) => {
    if (!deviceIds || deviceIds.length === 0) return;
    const primaryId = deviceIds[0];
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const backendUrl = import.meta.env.VITE_API_URL || (isLocal ? 'http://localhost:5000' : '');
    const bodyStr = JSON.stringify({ ...payload, device_ids: deviceIds });

    let ok = false;
    try {
      const res = await fetch(`${backendUrl}/api/telemetry-data/${primaryId}/meter-control`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr
      });
      if (res.ok) ok = true;
    } catch {
      // fallback
    }
    if (!ok) {
      await fetch(`/api/telemetry-data/${primaryId}/meter-control`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr
      }).catch(() => null);
    }
  };

  const handleCreateDeviceGroup = async () => {
    if (!addGroupMenu || savingGroup) return;
    const trimmedName = newGroupName.trim();
    if (!trimmedName) {
      triggerToast('Vui lòng nhập tên nhóm trước khi tạo.');
      return;
    }
    const { devices } = addGroupMenu;
    if (!devices || devices.length === 0) return;

    const firstDev = devices[0];
    const firstKey = firstDev.device_code || String(firstDev.device_id);
    const firstRows = deviceRowsMap[firstKey] || [firstDev];
    const currentGroups = parseDeviceGroups(resolveDeviceGroupsRaw(firstDev, firstRows));
    if (currentGroups.some((g) => g.name.toLowerCase() === trimmedName.toLowerCase())) {
      triggerToast(`Nhóm "${trimmedName}" đã tồn tại.`);
      return;
    }

    const newGroup: DeviceGroupItem = {
      id: `g_${Date.now()}`,
      name: trimmedName,
      channels: []
    };
    const nextGroups = [...currentGroups, newGroup];
    const nextGroupsStr = serializeDeviceGroups(nextGroups);

    setSavingGroup(true);
    try {
      for (const dev of devices) {
        const dKey = dev.device_code || String(dev.device_id);
        const devRows = deviceRowsMap[dKey] || [dev];
        const mRaw = resolveDeviceMeterRaw(dev, devRows);
        const cRaw = resolveDeviceControlRaw(dev, devRows);
        const sRaw = resolveDeviceSetupRaw(dev, devRows);
        const tRaw = resolveDeviceTimerRaw(dev, devRows);
        saveMeterControlCache(dKey, mRaw, cRaw, sRaw, tRaw, nextGroupsStr);

        setTelemetryList((prev) =>
          prev.map((item) =>
            item.device_id === dev.device_id
              ? { ...item, device_groups: nextGroupsStr || null }
              : item
          )
        );
        setDeviceRowsMap((prev) => {
          if (!prev[dKey]) return prev;
          return {
            ...prev,
            [dKey]: prev[dKey].map((r) => ({ ...r, device_groups: nextGroupsStr || null }))
          };
        });
      }

      await persistMeterControlToDb(
        devices.map((d) => d.device_id),
        { device_groups: nextGroupsStr }
      );
      setSelectedAddGroupId(newGroup.id);
      setNewGroupName('');
      triggerToast(`Đã tạo nhóm "${trimmedName}"`);
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteDeviceGroup = async (groupId: string) => {
    if (!addGroupMenu || savingGroup) return;
    const { devices } = addGroupMenu;
    if (!devices || devices.length === 0) return;

    const firstDev = devices[0];
    const firstKey = firstDev.device_code || String(firstDev.device_id);
    const firstRows = deviceRowsMap[firstKey] || [firstDev];
    const currentGroups = parseDeviceGroups(resolveDeviceGroupsRaw(firstDev, firstRows));
    const target = currentGroups.find((g) => g.id === groupId);
    const nextGroups = currentGroups.filter((g) => g.id !== groupId);
    const nextGroupsStr = serializeDeviceGroups(nextGroups);

    setSavingGroup(true);
    try {
      for (const dev of devices) {
        const dKey = dev.device_code || String(dev.device_id);
        const devRows = deviceRowsMap[dKey] || [dev];
        const mRaw = resolveDeviceMeterRaw(dev, devRows);
        const cRaw = resolveDeviceControlRaw(dev, devRows);
        const sRaw = resolveDeviceSetupRaw(dev, devRows);
        const tRaw = resolveDeviceTimerRaw(dev, devRows);
        saveMeterControlCache(dKey, mRaw, cRaw, sRaw, tRaw, nextGroupsStr);

        setTelemetryList((prev) =>
          prev.map((item) =>
            item.device_id === dev.device_id
              ? { ...item, device_groups: nextGroupsStr || null }
              : item
          )
        );
        setDeviceRowsMap((prev) => {
          if (!prev[dKey]) return prev;
          return {
            ...prev,
            [dKey]: prev[dKey].map((r) => ({ ...r, device_groups: nextGroupsStr || null }))
          };
        });
      }

      await persistMeterControlToDb(
        devices.map((d) => d.device_id),
        { device_groups: nextGroupsStr }
      );
      if (selectedAddGroupId === groupId) setSelectedAddGroupId('');
      triggerToast(`Đã xoá nhóm "${target?.name || groupId}".`);
    } finally {
      setSavingGroup(false);
    }
  };

  const handleSelectAddColumnType = async (
    colType: 'meter' | 'control' | 'setup' | 'timer' | 'alarm',
    selectedUnit?: string,
    withFeedback = false,
    selectedIcon?: string
  ) => {
    if (!addColMenu) return;
    const { groupDevKeys, devices, currentCols } = addColMenu;
    const chosenGroupId = selectedAddGroupId;
    const trimmedUnit = String(selectedUnit || '').trim();
    const trimmedIcon = String(selectedIcon || '').trim();
    const shouldCreateFeedback = (colType === 'control' || colType === 'timer') && withFeedback;
    let maxNum = 0;
    currentCols.forEach((c) => {
      const n = parseInt(c.replace(/^m/i, ''), 10) || 0;
      if (n > maxNum) maxNum = n;
    });
    const nextCol = `m${maxNum + 1}`;
    const feedbackCol = shouldCreateFeedback ? `m${maxNum + 2}` : '';
    const addedCols = feedbackCol ? [nextCol, feedbackCol] : [nextCol];
    setAddColMenu(null);
    setAddColUnitPicker(null);
    setAddColIconPicker(null);

    setRemovedMColsMap((prev) => {
      const next = { ...prev };
      groupDevKeys.forEach((devKey) => {
        next[devKey] = (next[devKey] || []).filter((c) => !addedCols.includes(c));
      });
      try {
        localStorage.setItem('aaa_telemetry_removed_m_cols', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    setCustomMColsMap((prev) => {
      const next = { ...prev };
      groupDevKeys.forEach((devKey) => {
        const existing = next[devKey] || currentCols;
        next[devKey] = Array.from(new Set([...existing, ...addedCols]));
      });
      try {
        localStorage.setItem('aaa_telemetry_m_col_list', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    // Cập nhật cột meter, control, setup, timer, alarm, device_groups, units và feedback cho các thiết bị trong dự án và lưu xuống database 3ahome
    for (const dev of devices) {
      const dKey = dev.device_code || String(dev.device_id);
      const devRows = deviceRowsMap[dKey] || [dev];
      const existingMeterRaw = resolveDeviceMeterRaw(dev, devRows);
      const existingControlRaw = resolveDeviceControlRaw(dev, devRows);
      const existingSetupRaw = resolveDeviceSetupRaw(dev, devRows);
      const existingTimerRaw = resolveDeviceTimerRaw(dev, devRows);
      const existingAlarmRaw = resolveDeviceAlarmRaw(dev, devRows);
      const existingIconRaw = resolveDeviceIconRaw(dev, devRows);
      const existingGroups = parseDeviceGroups(resolveDeviceGroupsRaw(dev, devRows));
      const existingUnitsRaw = resolveDeviceUnitsRaw(dev, devRows);
      const existingFeedbackRaw = resolveDeviceFeedbackRaw(dev, devRows);

      const meterMap = parseMeterControlMap(existingMeterRaw);
      const controlMap = parseMeterControlMap(existingControlRaw);
      const setupMap = parseMeterControlMap(existingSetupRaw);
      const timerMap = parseMeterControlMap(existingTimerRaw);
      const alarmMap = parseMeterControlMap(existingAlarmRaw);
      const iconMap = parseMeterControlMap(existingIconRaw);
      const unitsMap = parseMeterControlMap(existingUnitsRaw);
      const feedbackMap = parseMeterControlMap(existingFeedbackRaw);

      if (colType === 'meter') {
        if (!(nextCol in meterMap)) {
          meterMap[nextCol] = controlMap[nextCol] || setupMap[nextCol] || timerMap[nextCol] || alarmMap[nextCol] || '';
        }
        delete controlMap[nextCol];
        delete setupMap[nextCol];
        delete timerMap[nextCol];
        delete alarmMap[nextCol];
      } else if (colType === 'control') {
        if (!(nextCol in controlMap)) {
          controlMap[nextCol] = meterMap[nextCol] || setupMap[nextCol] || timerMap[nextCol] || alarmMap[nextCol] || '';
        }
        delete meterMap[nextCol];
        delete setupMap[nextCol];
        delete timerMap[nextCol];
        delete alarmMap[nextCol];
        if (feedbackCol) {
          feedbackMap[nextCol] = feedbackCol;
          delete meterMap[feedbackCol];
          delete controlMap[feedbackCol];
          delete setupMap[feedbackCol];
          delete timerMap[feedbackCol];
          delete alarmMap[feedbackCol];
        }
      } else if (colType === 'setup') {
        if (!(nextCol in setupMap)) {
          setupMap[nextCol] = meterMap[nextCol] || controlMap[nextCol] || timerMap[nextCol] || alarmMap[nextCol] || '';
        }
        delete meterMap[nextCol];
        delete controlMap[nextCol];
        delete timerMap[nextCol];
        delete alarmMap[nextCol];
      } else if (colType === 'timer') {
        if (!(nextCol in timerMap)) {
          timerMap[nextCol] = meterMap[nextCol] || controlMap[nextCol] || setupMap[nextCol] || alarmMap[nextCol] || '';
        }
        delete meterMap[nextCol];
        delete controlMap[nextCol];
        delete setupMap[nextCol];
        delete alarmMap[nextCol];
        if (feedbackCol) {
          feedbackMap[nextCol] = feedbackCol;
          delete meterMap[feedbackCol];
          delete controlMap[feedbackCol];
          delete setupMap[feedbackCol];
          delete timerMap[feedbackCol];
          delete alarmMap[feedbackCol];
        }
      } else {
        if (!(nextCol in alarmMap)) {
          alarmMap[nextCol] = meterMap[nextCol] || controlMap[nextCol] || setupMap[nextCol] || timerMap[nextCol] || '';
        }
        delete meterMap[nextCol];
        delete controlMap[nextCol];
        delete setupMap[nextCol];
        delete timerMap[nextCol];
      }

      const updatedGroups = existingGroups.map((g) => {
        const filtered = g.channels.filter((c) => !addedCols.includes(c.toLowerCase()));
        if (chosenGroupId && g.id === chosenGroupId) {
          return { ...g, channels: [...filtered, ...addedCols] };
        }
        return { ...g, channels: filtered };
      });

      if (trimmedUnit) {
        unitsMap[nextCol] = trimmedUnit;
      }
      if (trimmedIcon) {
        iconMap[nextCol] = trimmedIcon;
      }

      const newMeterStr = serializeMeterControlMap(meterMap);
      const newControlStr = serializeMeterControlMap(controlMap);
      const newSetupStr = serializeMeterControlMap(setupMap);
      const newTimerStr = serializeMeterControlMap(timerMap);
      const newAlarmStr = serializeMeterControlMap(alarmMap);
      const newIconStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(iconMap).filter(([, v]) => String(v || '').trim() !== ''))
      );
      const newGroupsStr = serializeDeviceGroups(updatedGroups);
      const newUnitsStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(unitsMap).filter(([, v]) => String(v || '').trim() !== ''))
      );
      const newFeedbackStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(feedbackMap).filter(([, v]) => /^m\d+$/i.test(String(v || '').trim())))
      );
      saveMeterControlCache(
        dKey,
        newMeterStr,
        newControlStr,
        newSetupStr,
        newTimerStr,
        newGroupsStr,
        newUnitsStr,
        newFeedbackStr,
        newAlarmStr,
        newIconStr
      );

      setTelemetryList((prev) =>
        prev.map((item) =>
          item.device_id === dev.device_id
            ? {
              ...item,
              meter: newMeterStr,
              control: newControlStr,
              setup: newSetupStr,
              timer: newTimerStr,
              alarm: newAlarmStr,
              icon: newIconStr || null,
              device_groups: newGroupsStr || null,
              units: newUnitsStr || null,
              feedback: newFeedbackStr || null
            }
            : item
        )
      );
      setDeviceRowsMap((prev) => {
        if (!prev[dKey]) return prev;
        return {
          ...prev,
          [dKey]: prev[dKey].map((r) => ({
            ...r,
            meter: newMeterStr,
            control: newControlStr,
            setup: newSetupStr,
            timer: newTimerStr,
            alarm: newAlarmStr,
            icon: newIconStr || null,
            device_groups: newGroupsStr || null,
            units: newUnitsStr || null,
            feedback: newFeedbackStr || null
          }))
        };
      });

      await persistMeterControlToDb([dev.device_id], {
        meter: newMeterStr,
        control: newControlStr,
        setup: newSetupStr,
        timer: newTimerStr,
        alarm: newAlarmStr,
        icon: newIconStr,
        device_groups: newGroupsStr,
        units: newUnitsStr,
        feedback: newFeedbackStr
      });
    }
  };

  const handleConfirmDeleteGroups = async () => {
    if (!deleteGroupModal || deleteGroupModal.selected.length === 0) return;
    const { devices, selected } = deleteGroupModal;
    const toRemoveIds = new Set(selected);
    setDeleteGroupModal(null);

    if (!devices || devices.length === 0) return;
    const firstDev = devices[0];
    const firstKey = firstDev.device_code || String(firstDev.device_id);
    const firstRows = deviceRowsMap[firstKey] || [firstDev];
    const currentGroups = parseDeviceGroups(resolveDeviceGroupsRaw(firstDev, firstRows));

    // Gom toàn bộ kênh thiết bị (m) nằm trong các nhóm bị chọn xoá
    const channelsToRemoveSet = new Set<string>();
    currentGroups.forEach((g) => {
      if (toRemoveIds.has(g.id)) {
        g.channels.forEach((c) => {
          const lc = String(c || '').trim().toLowerCase();
          if (/^m\d+$/i.test(lc)) channelsToRemoveSet.add(lc);
        });
      }
    });
    const channelsToRemove = Array.from(channelsToRemoveSet);

    const nextGroups = currentGroups
      .filter((g) => !toRemoveIds.has(g.id))
      .map((g) => ({
        ...g,
        channels: g.channels.filter((c) => !channelsToRemoveSet.has(c.toLowerCase()))
      }));
    const nextGroupsStr = serializeDeviceGroups(nextGroups);
    const targetKeys = devices.map((d) => d.device_code || String(d.device_id));

    if (channelsToRemove.length > 0) {
      setRemovedMColsMap((prev) => {
        const next = { ...prev };
        targetKeys.forEach((k) => {
          const existing = next[k] || [];
          next[k] = Array.from(new Set([...existing, ...channelsToRemove]));
        });
        try {
          localStorage.setItem('aaa_telemetry_removed_m_cols', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      setCustomMColsMap((prev) => {
        const next = { ...prev };
        targetKeys.forEach((k) => {
          if (next[k]) {
            next[k] = next[k].filter((c) => !channelsToRemoveSet.has(c.toLowerCase()));
          }
        });
        try {
          localStorage.setItem('aaa_telemetry_m_col_list', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }

    const stripDeletedChannelsFromJson = (rawVal: any) => {
      if (!rawVal || channelsToRemoveSet.size === 0) return rawVal;
      try {
        const isStr = typeof rawVal === 'string';
        const obj = isStr ? JSON.parse(rawVal) : { ...rawVal };
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return rawVal;
        Object.keys(obj).forEach((k) => {
          if (channelsToRemoveSet.has(k.toLowerCase())) delete obj[k];
        });
        if (obj.measurements && typeof obj.measurements === 'object') {
          Object.keys(obj.measurements).forEach((k) => {
            if (channelsToRemoveSet.has(k.toLowerCase())) delete obj.measurements[k];
          });
        }
        return isStr ? JSON.stringify(obj) : obj;
      } catch {
        return rawVal;
      }
    };

    for (const dev of devices) {
      const dKey = dev.device_code || String(dev.device_id);
      const devRows = deviceRowsMap[dKey] || [dev];
      const meterMap = parseMeterControlMap(resolveDeviceMeterRaw(dev, devRows));
      const controlMap = parseMeterControlMap(resolveDeviceControlRaw(dev, devRows));
      const setupMap = parseMeterControlMap(resolveDeviceSetupRaw(dev, devRows));
      const timerMap = parseMeterControlMap(resolveDeviceTimerRaw(dev, devRows));
      const alarmMap = parseMeterControlMap(resolveDeviceAlarmRaw(dev, devRows));
      const iconMap = parseMeterControlMap(resolveDeviceIconRaw(dev, devRows));
      const unitsMap = parseMeterControlMap(resolveDeviceUnitsRaw(dev, devRows));
      const feedbackMap = parseMeterControlMap(resolveDeviceFeedbackRaw(dev, devRows));

      channelsToRemoveSet.forEach((ch) => {
        const linkedFb = feedbackMap[ch]?.toLowerCase();
        if (linkedFb && /^m\d+$/i.test(linkedFb)) {
          channelsToRemoveSet.add(linkedFb);
        }
      });

      channelsToRemoveSet.forEach((ch) => {
        delete meterMap[ch];
        delete controlMap[ch];
        delete setupMap[ch];
        delete timerMap[ch];
        delete alarmMap[ch];
        delete iconMap[ch];
        delete unitsMap[ch];
        delete feedbackMap[ch];
      });
      Object.entries(feedbackMap).forEach(([fk, fv]) => {
        if (channelsToRemoveSet.has(fk.toLowerCase()) || channelsToRemoveSet.has(String(fv || '').toLowerCase())) {
          delete feedbackMap[fk];
        }
      });

      const newMeterStr = serializeMeterControlMap(meterMap);
      const newControlStr = serializeMeterControlMap(controlMap);
      const newSetupStr = serializeMeterControlMap(setupMap);
      const newTimerStr = serializeMeterControlMap(timerMap);
      const newAlarmStr = serializeMeterControlMap(alarmMap);
      const newIconStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(iconMap).filter(([, v]) => String(v || '').trim() !== ''))
      );
      const newUnitsStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(unitsMap).filter(([, v]) => String(v || '').trim() !== ''))
      );
      const newFeedbackStr = serializeMeterControlMap(
        Object.fromEntries(Object.entries(feedbackMap).filter(([, v]) => /^m\d+$/i.test(String(v || '').trim())))
      );
      saveMeterControlCache(dKey, newMeterStr, newControlStr, newSetupStr, newTimerStr, nextGroupsStr, newUnitsStr, newFeedbackStr, newAlarmStr, newIconStr);

      setTelemetryList((prev) =>
        prev.map((item) =>
          item.device_id === dev.device_id
            ? {
              ...item,
              show: stripDeletedChannelsFromJson(item.show),
              meter: newMeterStr,
              control: newControlStr,
              setup: newSetupStr,
              timer: newTimerStr,
              alarm: newAlarmStr,
              icon: newIconStr || null,
              device_groups: nextGroupsStr || null,
              units: newUnitsStr || null,
              feedback: newFeedbackStr || null
            }
            : item
        )
      );
      setDeviceRowsMap((prev) => {
        if (!prev[dKey]) return prev;
        return {
          ...prev,
          [dKey]: prev[dKey].map((r) => ({
            ...r,
            show: stripDeletedChannelsFromJson(r.show),
            meter: newMeterStr,
            control: newControlStr,
            setup: newSetupStr,
            timer: newTimerStr,
            alarm: newAlarmStr,
            icon: newIconStr || null,
            device_groups: nextGroupsStr || null,
            units: newUnitsStr || null,
            feedback: newFeedbackStr || null
          }))
        };
      });

      await persistMeterControlToDb([dev.device_id], {
        meter: newMeterStr,
        control: newControlStr,
        setup: newSetupStr,
        timer: newTimerStr,
        alarm: newAlarmStr,
        icon: newIconStr,
        device_groups: nextGroupsStr,
        units: newUnitsStr,
        feedback: newFeedbackStr,
        remove_channels: Array.from(channelsToRemoveSet)
      });
    }

    if (selectedAddGroupId && toRemoveIds.has(selectedAddGroupId)) {
      setSelectedAddGroupId('');
    }
    triggerToast(
      channelsToRemove.length > 0
        ? `Đã xoá ${selected.length} nhóm và ${channelsToRemove.length} thiết bị trong nhóm khỏi telemetry_data.`
        : `Đã xoá ${selected.length} nhóm khỏi bảng telemetry_data.`
    );
  };

  const handleConfirmDeleteColumns = async () => {
    if (!deleteColModal || deleteColModal.selected.length === 0) return;
    const { devKey, groupDevKeys, devices, selected, columns } = deleteColModal;
    const targetKeys = groupDevKeys && groupDevKeys.length > 0 ? groupDevKeys : [devKey];
    const toRemoveSet = new Set(selected.map((s) => s.toLowerCase()));

    // Nếu xoá kênh công tắc (DO) có gắn kênh phản hồi (DI), tự động xoá kèm kênh phản hồi
    if (devices && devices.length > 0) {
      devices.forEach((dev) => {
        const dKey = dev.device_code || String(dev.device_id);
        const devRows = deviceRowsMap[dKey] || [dev];
        const fbMap = parseMeterControlMap(resolveDeviceFeedbackRaw(dev, devRows));
        Object.entries(fbMap).forEach(([ctrlCh, fbCh]) => {
          if (toRemoveSet.has(ctrlCh.toLowerCase()) && /^m\d+$/i.test(String(fbCh || '').trim())) {
            toRemoveSet.add(String(fbCh).trim().toLowerCase());
          }
        });
      });
    }
    const expandedSelected = Array.from(toRemoveSet);

    setRemovedMColsMap((prev) => {
      const next = { ...prev };
      targetKeys.forEach((k) => {
        const existing = next[k] || [];
        next[k] = Array.from(new Set([...existing, ...expandedSelected]));
      });
      try {
        localStorage.setItem('aaa_telemetry_removed_m_cols', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    setCustomMColsMap((prev) => {
      const next = { ...prev };
      targetKeys.forEach((k) => {
        const existing = next[k] || columns;
        next[k] = existing.filter((c) => !toRemoveSet.has(c.toLowerCase()));
      });
      try {
        localStorage.setItem('aaa_telemetry_m_col_list', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    setDeleteColModal(null);

    if (devices && devices.length > 0) {
      for (const dev of devices) {
        const dKey = dev.device_code || String(dev.device_id);
        const devRows = deviceRowsMap[dKey] || [dev];
        const existingMeterRaw = resolveDeviceMeterRaw(dev, devRows);
        const existingControlRaw = resolveDeviceControlRaw(dev, devRows);
        const existingSetupRaw = resolveDeviceSetupRaw(dev, devRows);
        const existingTimerRaw = resolveDeviceTimerRaw(dev, devRows);
        const existingAlarmRaw = resolveDeviceAlarmRaw(dev, devRows);
        const existingIconRaw = resolveDeviceIconRaw(dev, devRows);
        const existingGroups = parseDeviceGroups(resolveDeviceGroupsRaw(dev, devRows));
        const existingUnitsRaw = resolveDeviceUnitsRaw(dev, devRows);
        const existingFeedbackRaw = resolveDeviceFeedbackRaw(dev, devRows);

        const meterMap = parseMeterControlMap(existingMeterRaw);
        const controlMap = parseMeterControlMap(existingControlRaw);
        const setupMap = parseMeterControlMap(existingSetupRaw);
        const timerMap = parseMeterControlMap(existingTimerRaw);
        const alarmMap = parseMeterControlMap(existingAlarmRaw);
        const iconMap = parseMeterControlMap(existingIconRaw);
        const unitsMap = parseMeterControlMap(existingUnitsRaw);
        const feedbackMap = parseMeterControlMap(existingFeedbackRaw);
        toRemoveSet.forEach((remKey) => {
          delete meterMap[remKey];
          delete controlMap[remKey];
          delete setupMap[remKey];
          delete timerMap[remKey];
          delete alarmMap[remKey];
          delete iconMap[remKey];
          delete unitsMap[remKey];
          delete feedbackMap[remKey];
        });
        Object.entries(feedbackMap).forEach(([fk, fv]) => {
          if (toRemoveSet.has(fk.toLowerCase()) || toRemoveSet.has(String(fv || '').toLowerCase())) {
            delete feedbackMap[fk];
          }
        });
        const updatedGroups = existingGroups.map((g) => ({
          ...g,
          channels: g.channels.filter((c) => !toRemoveSet.has(c.toLowerCase()))
        }));

        const newMeterStr = serializeMeterControlMap(meterMap);
        const newControlStr = serializeMeterControlMap(controlMap);
        const newSetupStr = serializeMeterControlMap(setupMap);
        const newTimerStr = serializeMeterControlMap(timerMap);
        const newAlarmStr = serializeMeterControlMap(alarmMap);
        const newIconStr = serializeMeterControlMap(
          Object.fromEntries(Object.entries(iconMap).filter(([, v]) => String(v || '').trim() !== ''))
        );
        const newGroupsStr = serializeDeviceGroups(updatedGroups);
        const newUnitsStr = serializeMeterControlMap(
          Object.fromEntries(Object.entries(unitsMap).filter(([, v]) => String(v || '').trim() !== ''))
        );
        const newFeedbackStr = serializeMeterControlMap(
          Object.fromEntries(Object.entries(feedbackMap).filter(([, v]) => /^m\d+$/i.test(String(v || '').trim())))
        );
        saveMeterControlCache(dKey, newMeterStr, newControlStr, newSetupStr, newTimerStr, newGroupsStr, newUnitsStr, newFeedbackStr, newAlarmStr, newIconStr);

        setTelemetryList((prev) =>
          prev.map((item) =>
            item.device_id === dev.device_id
              ? {
                ...item,
                meter: newMeterStr,
                control: newControlStr,
                setup: newSetupStr,
                timer: newTimerStr,
                alarm: newAlarmStr,
                icon: newIconStr || null,
                device_groups: newGroupsStr || null,
                units: newUnitsStr || null,
                feedback: newFeedbackStr || null
              }
              : item
          )
        );
        setDeviceRowsMap((prev) => {
          if (!prev[dKey]) return prev;
          return {
            ...prev,
            [dKey]: prev[dKey].map((r) => ({
              ...r,
              meter: newMeterStr,
              control: newControlStr,
              setup: newSetupStr,
              timer: newTimerStr,
              alarm: newAlarmStr,
              icon: newIconStr || null,
              device_groups: newGroupsStr || null,
              units: newUnitsStr || null,
              feedback: newFeedbackStr || null
            }))
          };
        });

        await persistMeterControlToDb([dev.device_id], {
          meter: newMeterStr,
          control: newControlStr,
          setup: newSetupStr,
          timer: newTimerStr,
          alarm: newAlarmStr,
          icon: newIconStr,
          device_groups: newGroupsStr,
          units: newUnitsStr,
          feedback: newFeedbackStr,
          remove_channels: expandedSelected
        });
      }
    }
  };

  // Lưu tên nhập trong cột Ghi chú dạng JSON mapping vào cột meter (nếu m thuộc meter), control (nếu m thuộc control) hoặc setup (nếu m thuộc setup) của bảng telemetry_data
  const handleSaveNote = async (
    dev: TelemetryDeviceRow,
    mCols: string[],
    editingGroupRename?: { groupId: string; newName: string }
  ) => {
    const devId = dev.device_id;
    const dKey = dev.device_code || String(dev.device_id);
    const devRows = deviceRowsMap[dKey] || [dev];

    const existingMeterRaw = resolveDeviceMeterRaw(dev, devRows);
    const existingControlRaw = resolveDeviceControlRaw(dev, devRows);
    const existingSetupRaw = resolveDeviceSetupRaw(dev, devRows);
    const existingTimerRaw = resolveDeviceTimerRaw(dev, devRows);
    const existingAlarmRaw = resolveDeviceAlarmRaw(dev, devRows);
    const existingIconRaw = resolveDeviceIconRaw(dev, devRows);
    const existingGroups = parseDeviceGroups(resolveDeviceGroupsRaw(dev, devRows));
    const existingUnitsRaw = resolveDeviceUnitsRaw(dev, devRows);
    const existingFeedbackRaw = resolveDeviceFeedbackRaw(dev, devRows);

    const meterMap = parseMeterControlMap(existingMeterRaw);
    const controlMap = parseMeterControlMap(existingControlRaw);
    const setupMap = parseMeterControlMap(existingSetupRaw);
    const timerMap = parseMeterControlMap(existingTimerRaw);
    const alarmMap = parseMeterControlMap(existingAlarmRaw);
    const iconMap = parseMeterControlMap(existingIconRaw);
    const unitsMap = parseMeterControlMap(existingUnitsRaw);
    const feedbackMap = parseMeterControlMap(existingFeedbackRaw);
    const feedbackChannelSet = new Set(
      Object.values(feedbackMap)
        .map((v) => String(v || '').trim().toLowerCase())
        .filter((v) => /^m\d+$/i.test(v))
    );

    const allKeys = Array.from(
      new Set([
        ...mCols.map((c) => c.toLowerCase()),
        ...Object.keys(noteDraftMap).map((c) => c.toLowerCase()),
        ...Object.keys(noteUnitDraftMap).map((c) => c.toLowerCase()),
        ...Object.keys(noteIconDraftMap).map((c) => c.toLowerCase())
      ])
    );

    allKeys.forEach((k) => {
      if (!/^m\d+$/i.test(k)) return;
      if (feedbackChannelSet.has(k)) return;
      const hasDraft =
        Object.prototype.hasOwnProperty.call(noteDraftMap, k) ||
        Object.prototype.hasOwnProperty.call(noteDraftMap, k.toUpperCase());
      const draftVal = hasDraft ? String(noteDraftMap[k] ?? noteDraftMap[k.toUpperCase()] ?? '').trim() : undefined;
      const existingVal = alarmMap[k] ?? timerMap[k] ?? setupMap[k] ?? controlMap[k] ?? meterMap[k] ?? '';
      const finalVal = draftVal !== undefined ? draftVal : existingVal;
      const chosenType: 'meter' | 'control' | 'setup' | 'timer' | 'alarm' =
        noteTypeDraftMap[k] ||
        (k in alarmMap ? 'alarm' : k in timerMap ? 'timer' : k in setupMap ? 'setup' : k in controlMap ? 'control' : 'meter');

      delete meterMap[k];
      delete controlMap[k];
      delete setupMap[k];
      delete timerMap[k];
      delete alarmMap[k];

      if (chosenType === 'alarm') {
        alarmMap[k] = finalVal;
      } else if (chosenType === 'timer') {
        timerMap[k] = finalVal;
      } else if (chosenType === 'setup') {
        setupMap[k] = finalVal;
      } else if (chosenType === 'control') {
        controlMap[k] = finalVal;
      } else {
        meterMap[k] = finalVal;
      }

      if (chosenType !== 'control' && chosenType !== 'timer' && k in feedbackMap) {
        delete feedbackMap[k];
      }

      if (
        Object.prototype.hasOwnProperty.call(noteUnitDraftMap, k) ||
        Object.prototype.hasOwnProperty.call(noteUnitDraftMap, k.toUpperCase())
      ) {
        const nextUnit = String(noteUnitDraftMap[k] ?? noteUnitDraftMap[k.toUpperCase()] ?? '').trim();
        if (nextUnit) {
          unitsMap[k] = nextUnit;
        } else {
          delete unitsMap[k];
        }
      }

      if (
        Object.prototype.hasOwnProperty.call(noteIconDraftMap, k) ||
        Object.prototype.hasOwnProperty.call(noteIconDraftMap, k.toUpperCase())
      ) {
        const nextIcon = String(noteIconDraftMap[k] ?? noteIconDraftMap[k.toUpperCase()] ?? '').trim();
        if (nextIcon) {
          iconMap[k] = nextIcon;
        } else {
          delete iconMap[k];
        }
      }
    });

    const trimmedNewGroupName = editingGroupRename?.newName?.trim() || '';
    const updatedGroups = existingGroups.map((g) => {
      if (
        editingGroupRename &&
        editingGroupRename.groupId !== '__ungrouped__' &&
        g.id === editingGroupRename.groupId &&
        trimmedNewGroupName
      ) {
        return { ...g, name: trimmedNewGroupName };
      }
      return g;
    });

    const newMeterStr = serializeMeterControlMap(meterMap);
    const newControlStr = serializeMeterControlMap(controlMap);
    const newSetupStr = serializeMeterControlMap(setupMap);
    const newTimerStr = serializeMeterControlMap(timerMap);
    const newAlarmStr = serializeMeterControlMap(alarmMap);
    const newIconStr = serializeMeterControlMap(
      Object.fromEntries(Object.entries(iconMap).filter(([, v]) => String(v || '').trim() !== ''))
    );
    const newGroupsStr = serializeDeviceGroups(updatedGroups);
    const newUnitsStr = serializeMeterControlMap(
      Object.fromEntries(Object.entries(unitsMap).filter(([, v]) => String(v || '').trim() !== ''))
    );
    const newFeedbackStr = serializeMeterControlMap(
      Object.fromEntries(Object.entries(feedbackMap).filter(([, v]) => /^m\d+$/i.test(String(v || '').trim())))
    );
    saveMeterControlCache(dKey, newMeterStr, newControlStr, newSetupStr, newTimerStr, newGroupsStr, newUnitsStr, newFeedbackStr, newAlarmStr, newIconStr);

    setSavingNoteDevId(devId);
    try {
      await persistMeterControlToDb([devId], {
        meter: newMeterStr,
        control: newControlStr,
        setup: newSetupStr,
        timer: newTimerStr,
        alarm: newAlarmStr,
        icon: newIconStr,
        device_groups: newGroupsStr,
        units: newUnitsStr,
        feedback: newFeedbackStr
      });

      setTelemetryList((prev) =>
        prev.map((item) =>
          item.device_id === devId
            ? {
              ...item,
              meter: newMeterStr,
              control: newControlStr,
              setup: newSetupStr,
              timer: newTimerStr,
              alarm: newAlarmStr,
              icon: newIconStr || null,
              device_groups: newGroupsStr || null,
              units: newUnitsStr || null,
              feedback: newFeedbackStr || null
            }
            : item
        )
      );
      setDeviceRowsMap((prev) => {
        if (!prev[dKey]) return prev;
        return {
          ...prev,
          [dKey]: prev[dKey].map((r) => ({
            ...r,
            meter: newMeterStr,
            control: newControlStr,
            setup: newSetupStr,
            timer: newTimerStr,
            alarm: newAlarmStr,
            icon: newIconStr || null,
            device_groups: newGroupsStr || null,
            units: newUnitsStr || null,
            feedback: newFeedbackStr || null
          }))
        };
      });
      setEditingNoteGroupKey(null);
      setNoteDraftMap({});
      setNoteTypeDraftMap({});
      setNoteUnitDraftMap({});
      setNoteIconDraftMap({});
      setNoteGroupNameDraft('');
    } finally {
      setSavingNoteDevId(null);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    const authData = localStorage.getItem('aaa_admin_auth');
    if (authData) {
      try {
        setCurrentUser(JSON.parse(authData));
      } catch {
        // ignore
      }
    }
  }, []);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Khởi tạo hàng trống trong telemetry_data cho các thiết bị đã tạo ở Dự án nhưng chưa có dữ liệu MQTT
  const handleSyncMissingDevices = async () => {
    if (syncingMissingDevices) return;
    setSyncingMissingDevices(true);
    try {
      const isLocal =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const backendUrl = import.meta.env.VITE_API_URL || (isLocal ? 'http://localhost:5000' : '');
      let ok = false;
      try {
        const res = await fetch(`${backendUrl}/api/telemetry-data/init-missing`, { method: 'POST' });
        if (res.ok) ok = true;
      } catch {
        // fallback
      }
      if (!ok) {
        await fetch('/api/telemetry-data/init-missing', { method: 'POST' }).catch(() => null);
      }
      await fetchTelemetryData(true);
    } finally {
      setSyncingMissingDevices(false);
    }
  };

  // Mở bảng xuất danh sách kênh (Đo lường / Công tắc / Dải nhiệt độ) cho kỹ thuật công trường
  const openChannelExportModal = (group: ProjectGroup) => {
    const exportDevices = group.devices.map((dev) => {
      const dKey = dev.device_code || String(dev.device_id);
      const devRows = deviceRowsMap[dKey] && deviceRowsMap[dKey].length > 0 ? deviceRowsMap[dKey] : [dev];
      const meterMap = parseMeterControlMap(resolveDeviceMeterRaw(dev, devRows));
      const controlMap = parseMeterControlMap(resolveDeviceControlRaw(dev, devRows));
      const setupMap = parseMeterControlMap(resolveDeviceSetupRaw(dev, devRows));
      const timerMap = parseMeterControlMap(resolveDeviceTimerRaw(dev, devRows));
      const alarmMap = parseMeterControlMap(resolveDeviceAlarmRaw(dev, devRows));
      const unitsMap = parseMeterControlMap(resolveDeviceUnitsRaw(dev, devRows));
      const feedbackMap = parseMeterControlMap(resolveDeviceFeedbackRaw(dev, devRows));
      const allChannels = getDeviceMColumns(dKey, devRows);
      return {
        device_id: dev.device_id,
        device_code: dev.device_code,
        device_name: dev.device_name,
        floor: dev.floor,
        meterMap,
        controlMap,
        setupMap,
        timerMap,
        alarmMap,
        unitsMap,
        feedbackMap,
        allChannels
      };
    });
    setExportChannelProject({
      project_name: group.project_name,
      project_address: group.project_address,
      gateway_sn: group.gateway_sn,
      gateway_ip: group.gateway_ip,
      devices: exportDevices
    });
  };

  // Tải danh sách telemetry từ backend
  const fetchTelemetryData = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      const backendUrl = import.meta.env.VITE_API_URL || (isLocal ? 'http://localhost:5000' : '');

      let dataRows: TelemetryDeviceRow[] = [];
      let gotAuthError = false;
      try {
        const res = await fetch(`${backendUrl}/api/telemetry-data`);
        if (res.status === 401 || res.status === 403) {
          gotAuthError = true;
        } else if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) {
            dataRows = json.data;
          }
        }
      } catch {
        const fallbackRes = await fetch('/api/telemetry-data');
        if (fallbackRes.status === 401 || fallbackRes.status === 403) {
          gotAuthError = true;
        } else if (fallbackRes.ok) {
          const json = await fallbackRes.json();
          if (json.success && Array.isArray(json.data)) {
            dataRows = json.data;
          }
        }
      }
      setAuthExpired(gotAuthError);

      if (dataRows.length > 0) {
        const grouped: Record<string, TelemetryDeviceRow[]> = {};
        dataRows.forEach((hRow: TelemetryDeviceRow) => {
          const key = hRow.device_code || String(hRow.device_id);
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(hRow);
        });
        const uniqueLatestDevices: TelemetryDeviceRow[] = [];
        Object.keys(grouped).forEach((k) => {
          const sorted = sortRowsNewestFirst(grouped[k]);
          const dbMeterMap: Record<string, string> = {};
          const dbControlMap: Record<string, string> = {};
          const dbSetupMap: Record<string, string> = {};
          const dbTimerMap: Record<string, string> = {};
          const dbAlarmMap: Record<string, string> = {};
          const dbIconMap: Record<string, string> = {};
          const dbUnitsMap: Record<string, string> = {};
          const dbFeedbackMap: Record<string, string> = {};
          sorted.forEach((r) => {
            Object.entries(parseMeterControlMap(r.meter)).forEach(([mk, mv]) => {
              if (!(mk in dbMeterMap) || (dbMeterMap[mk] === '' && mv !== '')) {
                dbMeterMap[mk] = mv;
              }
            });
            Object.entries(parseMeterControlMap(r.control)).forEach(([ck, cv]) => {
              if (!(ck in dbControlMap) || (dbControlMap[ck] === '' && cv !== '')) {
                dbControlMap[ck] = cv;
              }
            });
            Object.entries(parseMeterControlMap(r.setup)).forEach(([sk, sv]) => {
              if (!(sk in dbSetupMap) || (dbSetupMap[sk] === '' && sv !== '')) {
                dbSetupMap[sk] = sv;
              }
            });
            Object.entries(parseMeterControlMap(r.timer)).forEach(([tk, tv]) => {
              if (!(tk in dbTimerMap) || (dbTimerMap[tk] === '' && tv !== '')) {
                dbTimerMap[tk] = tv;
              }
            });
            Object.entries(parseMeterControlMap(r.alarm)).forEach(([ak, av]) => {
              if (!(ak in dbAlarmMap) || (dbAlarmMap[ak] === '' && av !== '')) {
                dbAlarmMap[ak] = av;
              }
            });
            Object.entries(parseMeterControlMap(r.icon)).forEach(([ik, iv]) => {
              if (!(ik in dbIconMap) || (dbIconMap[ik] === '' && iv !== '')) {
                dbIconMap[ik] = iv;
              }
            });
            Object.entries(parseMeterControlMap(r.units)).forEach(([uk, uv]) => {
              if (!(uk in dbUnitsMap) || (dbUnitsMap[uk] === '' && uv !== '')) {
                dbUnitsMap[uk] = uv;
              }
            });
            Object.entries(parseMeterControlMap(r.feedback)).forEach(([fk, fv]) => {
              if (!(fk in dbFeedbackMap) || (dbFeedbackMap[fk] === '' && fv !== '')) {
                dbFeedbackMap[fk] = fv;
              }
            });
          });
          const dbMeter =
            Object.keys(dbMeterMap).length > 0
              ? serializeMeterControlMap(dbMeterMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.meter) !== '')?.meter);
          const dbControl =
            Object.keys(dbControlMap).length > 0
              ? serializeMeterControlMap(dbControlMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.control) !== '')?.control);
          const dbSetup =
            Object.keys(dbSetupMap).length > 0
              ? serializeMeterControlMap(dbSetupMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.setup) !== '')?.setup);
          const dbTimer =
            Object.keys(dbTimerMap).length > 0
              ? serializeMeterControlMap(dbTimerMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.timer) !== '')?.timer);
          const dbAlarm =
            Object.keys(dbAlarmMap).length > 0
              ? serializeMeterControlMap(dbAlarmMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.alarm) !== '')?.alarm);
          const dbIcon =
            Object.keys(dbIconMap).length > 0
              ? serializeMeterControlMap(dbIconMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.icon) !== '')?.icon);
          const dbDeviceGroups = normalizeMeterControlValue(
            sorted.find((r) => normalizeMeterControlValue(r.device_groups) !== '')?.device_groups
          );
          const dbUnits =
            Object.keys(dbUnitsMap).length > 0
              ? serializeMeterControlMap(dbUnitsMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.units) !== '')?.units);
          const dbFeedback =
            Object.keys(dbFeedbackMap).length > 0
              ? serializeMeterControlMap(dbFeedbackMap)
              : normalizeMeterControlValue(sorted.find((r) => normalizeMeterControlValue(r.feedback) !== '')?.feedback);

          const cached = meterControlCacheRef.current[k];
          const isRecentLocalSave = Boolean(cached?.updatedAt && Date.now() - cached.updatedAt < 10000);

          const finalMeter = isRecentLocalSave
            ? (cached?.meter !== undefined ? normalizeMeterControlValue(cached.meter) : dbMeter) || null
            : (dbMeter || normalizeMeterControlValue(cached?.meter) || null);
          const finalControl = isRecentLocalSave
            ? (cached?.control !== undefined ? normalizeMeterControlValue(cached.control) : dbControl) || null
            : (dbControl || normalizeMeterControlValue(cached?.control) || null);
          const finalSetup = isRecentLocalSave
            ? (cached?.setup !== undefined ? normalizeMeterControlValue(cached.setup) : dbSetup) || null
            : (dbSetup || normalizeMeterControlValue(cached?.setup) || null);
          const finalTimer = isRecentLocalSave
            ? (cached?.timer !== undefined ? normalizeMeterControlValue(cached.timer) : dbTimer) || null
            : (dbTimer || normalizeMeterControlValue(cached?.timer) || null);
          const finalAlarm = isRecentLocalSave
            ? (cached?.alarm !== undefined ? normalizeMeterControlValue(cached.alarm) : dbAlarm) || null
            : (dbAlarm || normalizeMeterControlValue(cached?.alarm) || null);
          const finalIcon = isRecentLocalSave
            ? (cached?.icon !== undefined ? normalizeMeterControlValue(cached.icon) : dbIcon) || null
            : (dbIcon || normalizeMeterControlValue(cached?.icon) || null);
          const finalDeviceGroups = isRecentLocalSave
            ? (cached?.device_groups !== undefined ? normalizeMeterControlValue(cached.device_groups) : dbDeviceGroups) || null
            : (dbDeviceGroups || normalizeMeterControlValue(cached?.device_groups) || null);
          const finalUnits = isRecentLocalSave
            ? (cached?.units !== undefined ? normalizeMeterControlValue(cached.units) : dbUnits) || null
            : (dbUnits || normalizeMeterControlValue(cached?.units) || null);
          const finalFeedback = isRecentLocalSave
            ? (cached?.feedback !== undefined ? normalizeMeterControlValue(cached.feedback) : dbFeedback) || null
            : (dbFeedback || normalizeMeterControlValue(cached?.feedback) || null);

          if (!isRecentLocalSave && (dbMeter || dbControl || dbSetup || dbTimer || dbAlarm || dbIcon || dbDeviceGroups || dbUnits || dbFeedback)) {
            meterControlCacheRef.current[k] = {
              meter: dbMeter || normalizeMeterControlValue(cached?.meter) || '',
              control: dbControl || normalizeMeterControlValue(cached?.control) || '',
              setup: dbSetup || normalizeMeterControlValue(cached?.setup) || '',
              timer: dbTimer || normalizeMeterControlValue(cached?.timer) || '',
              alarm: dbAlarm || normalizeMeterControlValue(cached?.alarm) || '',
              icon: dbIcon || normalizeMeterControlValue(cached?.icon) || '',
              device_groups: dbDeviceGroups || normalizeMeterControlValue(cached?.device_groups) || '',
              units: dbUnits || normalizeMeterControlValue(cached?.units) || '',
              feedback: dbFeedback || normalizeMeterControlValue(cached?.feedback) || '',
              updatedAt: cached?.updatedAt || 0
            };
          }

          grouped[k] = sorted.map((r) => ({
            ...r,
            meter: finalMeter || normalizeMeterControlValue(r.meter) || null,
            control: finalControl || normalizeMeterControlValue(r.control) || null,
            setup: finalSetup || normalizeMeterControlValue(r.setup) || null,
            timer: finalTimer || normalizeMeterControlValue(r.timer) || null,
            alarm: finalAlarm || normalizeMeterControlValue(r.alarm) || null,
            icon: finalIcon || normalizeMeterControlValue(r.icon) || null,
            device_groups: finalDeviceGroups || normalizeMeterControlValue(r.device_groups) || null,
            units: finalUnits || normalizeMeterControlValue(r.units) || null,
            feedback: finalFeedback || normalizeMeterControlValue(r.feedback) || null
          }));
          if (grouped[k].length > 0) {
            uniqueLatestDevices.push(grouped[k][0]);
          }
        });
        try {
          localStorage.setItem(
            'aaa_telemetry_meter_control_cache',
            JSON.stringify(meterControlCacheRef.current)
          );
        } catch {
          // ignore
        }
        setDeviceRowsMap(grouped);
        setTelemetryList(uniqueLatestDevices);
        const now = new Date();
        setLastFetched(now.toLocaleTimeString('vi-VN'));
      }
    } catch (err) {
      console.warn('Lỗi khi tải dữ liệu telemetry_data:', err);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTelemetryData(true);
  }, []);

  // Kết nối WebSocket Realtime
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: any;

    const connectWs = () => {
      try {
        const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = isLocal
          ? `ws://${window.location.hostname}:5000/ws`
          : `${wsProtocol}//${window.location.host}/ws`;
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsStatus('connected');
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'TELEMETRY_DATA_SAVED' || data.type === 'TELEMETRY_UPDATE') {
              fetchTelemetryData(false);
            }
          } catch {
            // ignore
          }
        };

        ws.onerror = () => {
          setWsStatus('disconnected');
        };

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

  // Auto Refresh polling chu kỳ 3s
  useEffect(() => {
    pollTimerRef.current = setInterval(() => {
      fetchTelemetryData(false);
    }, 3000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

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

  // Danh sách các dự án và Gateway duy nhất để lọc
  const uniqueProjects = Array.from(new Set(telemetryList.map((d) => d.project_name))).filter(Boolean);
  const uniqueGateways = Array.from(new Set(telemetryList.map((d) => d.gateway_sn))).filter(Boolean);

  // Lọc dữ liệu theo tìm kiếm & dropdown
  const filteredList = telemetryList.filter((item) => {
    const matchesSearch =
      !searchQuery ||
      String(item.device_id).includes(searchQuery) ||
      (item.device_code && item.device_code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.device_name && item.device_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.project_name && item.project_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.gateway_sn && item.gateway_sn.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesProject = filterProject === 'all' || item.project_name === filterProject;
    const matchesGateway = filterGateway === 'all' || item.gateway_sn === filterGateway;

    return matchesSearch && matchesProject && matchesGateway;
  });

  // GOM NHÓM THEO TỪNG DỰ ÁN
  const groupMap = new Map<string, ProjectGroup>();
  filteredList.forEach((row) => {
    const pName = row.project_name || 'Dự án nội bộ';
    if (!groupMap.has(pName)) {
      groupMap.set(pName, {
        project_name: pName,
        project_address: row.project_address,
        location_id: row.location_id,
        gateway_sn: row.gateway_sn,
        gateway_ip: row.gateway_ip,
        gateway_status: row.gateway_status,
        latest_recorded_at: row.recorded_at,
        devices: []
      });
    }
    const grp = groupMap.get(pName)!;
    grp.devices.push(row);
    if (
      row.recorded_at &&
      (!grp.latest_recorded_at || parseRecordedAtMs(row.recorded_at) > parseRecordedAtMs(grp.latest_recorded_at))
    ) {
      grp.latest_recorded_at = row.recorded_at;
    }
  });

  const projectGroups = Array.from(groupMap.values())
    .map((grp) => ({
      ...grp,
      devices: sortRowsNewestFirst(grp.devices)
    }))
    .sort((a, b) => parseRecordedAtMs(b.latest_recorded_at) - parseRecordedAtMs(a.latest_recorded_at));

  // Toggle mở / đóng dropdown của 1 dự án
  const toggleProject = (projectName: string) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [projectName]: !prev[projectName]
    }));
  };

  // Mở tất cả / Thu gọn tất cả
  const expandAll = () => {
    const next: Record<string, boolean> = {};
    projectGroups.forEach((g) => {
      next[g.project_name] = true;
    });
    setExpandedProjects(next);
  };

  const collapseAll = () => {
    setExpandedProjects({});
  };

  return (
    <div className="dash-layout">
      {/* Toast thông báo nhanh */}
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

      {/* 1. SIDEBAR ĐIỀU HƯỚNG */}
      <DashAside
        activeTab={activeTab}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        triggerToast={triggerToast}
      />

      {/* 2. KHU VỰC NỘI DUNG CHÍNH */}
      <div className="dash-main">
        {/* TOP NAVBAR */}
        <DashHeader
          title="Quản Lý Vận Hành Và Giám Sát IoT"
          subtitle="Giám sát trực tiếp dữ liệu vận hành từ IoTGateway"
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
          currentFullName={currentFullName}
          refreshTitle="Làm mới danh sách vận hành"
          onRefresh={() => {
            fetchTelemetryData(true);
            triggerToast('Đã làm mới dữ liệu vận hành!');
          }}
          triggerToast={triggerToast}
          handleLogout={handleLogout}
        />

        <div className="dash-content" style={{ padding: '24px', overflowY: 'auto' }}>
          {/* STATS HEADER CARDS */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '16px',
              marginBottom: '24px'
            }}
          >
            {/* Card 1: Số lượng thiết bị */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                  Thiết bị giám sát
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1d58bb', lineHeight: 1.2 }}>
                  {telemetryList.length} thiết bị
                </div>
                <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <CheckCircle2 size={12} /> 1 hàng / 1 thiết bị
                </div>
              </div>
            </div>

            {/* Card 2: Số dự án kết nối */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                  Dự án triển khai
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1d58bb', lineHeight: 1.2 }}>
                  {uniqueProjects.length} Dự án
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                  Phân cấp theo từng dự án
                </div>
              </div>
            </div>

            {/* Card 3: Số Gateway kết nối */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                  IoT Gateway
                </div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1d58bb', lineHeight: 1.2 }}>
                  {uniqueGateways.length} Gateway
                </div>
                <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '4px' }}>
                  Đang thu thập dữ liệu
                </div>
              </div>
            </div>

            {/* Card 4: Broker Status */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '20px',
                boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                  MQTT Broker & WS
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1d58bb', lineHeight: 1.2 }}>
                  Port 1883 / 5000
                </div>
                <div style={{ fontSize: '0.75rem', color: wsStatus === 'connected' ? '#16a34a' : '#d97706', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: wsStatus === 'connected' ? '#16a34a' : '#d97706',
                      display: 'inline-block'
                    }}
                  />
                  {wsStatus === 'connected' ? 'WebSocket Live Online' : 'Đang kết nối lại WS...'}
                </div>
              </div>
            </div>
          </div>

          {/* MAIN CARD: BẢNG DỰ ÁN & IOT GATEWAY */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '24px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
              border: '1px solid #e2e8f0'
            }}
          >
            {/* TOOLBAR */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                marginBottom: '20px'
              }}
            >
              {/* Title & Live indicator */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#1D58BB',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Building2 size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                    Bảng Giám Sát Thiết Bị IoT Trong Từng Dự Án
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: '#16a34a',
                        display: 'inline-block',
                        boxShadow: '0 0 6px #16a34a'
                      }}
                    />
                    <span>Click vào hàng Dự án để mở Dropdown danh sách chi tiết (Cập nhật: {lastFetched || 'Đang tải...'})</span>
                  </div>
                </div>
              </div>

              {/* Filters & Actions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
                {/* Search */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Search size={16} style={{ position: 'absolute', left: '12px', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Tìm tên dự án, Gateway, mã thiết bị..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      padding: '8px 14px 8px 36px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.84rem',
                      outline: 'none',
                      width: '260px',
                      backgroundColor: '#f8fafc'
                    }}
                  />
                </div>

                {/* Filter Project */}
                <select
                  value={filterProject}
                  onChange={(e) => setFilterProject(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    cursor: 'pointer'
                  }}
                >
                  <option value="all">Tất cả Dự án ({uniqueProjects.length})</option>
                  {uniqueProjects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                {/* Filter Gateway */}
                <select
                  value={filterGateway}
                  onChange={(e) => setFilterGateway(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.84rem',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    cursor: 'pointer'
                  }}
                >
                  <option value="all">Tất cả Gateway ({uniqueGateways.length})</option>
                  {uniqueGateways.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>

                {/* Nút Mở tất cả / Thu gọn */}
                <button
                  type="button"
                  onClick={() => {
                    const allOpen = projectGroups.every((g) => expandedProjects[g.project_name]);
                    if (allOpen) {
                      collapseAll();
                    } else {
                      expandAll();
                    }
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {projectGroups.every((g) => expandedProjects[g.project_name]) ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
                </button>

                {/* Manual Refresh (gộp đồng bộ thiết bị chưa có dữ liệu MQTT) */}
                <div
                  style={{ position: 'relative', display: 'inline-flex' }}
                  onMouseEnter={() => setShowRefreshTooltip(true)}
                  onMouseLeave={() => setShowRefreshTooltip(false)}
                >
                  <button
                    type="button"
                    onClick={handleSyncMissingDevices}
                    disabled={loading || syncingMissingDevices}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 16px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#1D58BB',
                      color: '#ffffff',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: loading || syncingMissingDevices ? 'not-allowed' : 'pointer',
                      boxShadow: '0 2px 6px rgba(29, 88, 187, 0.25)'
                    }}
                  >
                    <RefreshCw size={14} className={loading || syncingMissingDevices ? 'dash-spin' : ''} />
                    <span>{loading || syncingMissingDevices ? 'Đang nạp...' : 'Làm mới'}</span>
                  </button>

                  <div
                    role="tooltip"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      right: 0,
                      zIndex: 50,
                      width: '280px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      backgroundColor: '#0f172a',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: 500,
                      lineHeight: 1.45,
                      textAlign: 'left',
                      boxShadow: '0 8px 20px rgba(15, 23, 42, 0.22)',
                      pointerEvents: 'none',
                      opacity: showRefreshTooltip ? 1 : 0,
                      visibility: showRefreshTooltip ? 'visible' : 'hidden',
                      transform: showRefreshTooltip ? 'translateY(0)' : 'translateY(-4px)',
                      transition: 'opacity 0.16s ease, transform 0.16s ease, visibility 0.16s ease'
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '24px',
                        width: '8px',
                        height: '8px',
                        backgroundColor: '#0f172a',
                        transform: 'rotate(45deg)'
                      }}
                    />
                    Đồng bộ thiết bị mới từ Quản lý khách hàng và tải lại ngay dữ liệu MQTT mới nhất từ máy chủ.
                  </div>
                </div>
              </div>
            </div>

            {/* BẢNG CHÍNH: DỰ ÁN VÀ IOT GATEWAY */}
            <div
              style={{
                borderRadius: '14px',
                border: '1px solid #e2e8f0',
                overflow: 'hidden',
                backgroundColor: '#ffffff'
              }}
            >
              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    textAlign: 'left',
                    fontSize: '0.86rem'
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        backgroundColor: '#1D58BB',
                        borderBottom: '2px solid #1D58BB',
                        color: '#ffffff',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        fontSize: '0.74rem',
                        letterSpacing: '0.5px'
                      }}
                    >
                      <th style={{ padding: '14px 12px', textAlign: 'center', width: '92px', whiteSpace: 'nowrap' }}>
                        STT DỰ ÁN
                      </th>
                      <th style={{ padding: '14px 16px' }}>
                        DỰ ÁN KHÁCH HÀNG
                      </th>
                      <th style={{ padding: '14px 14px', whiteSpace: 'nowrap' }}>
                        TÊN IOT GATEWAY
                      </th>
                      <th style={{ padding: '14px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        BIỂU ĐỒ
                      </th>
                      <th style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        XEM CHI TIẾT DỰ ÁN
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {projectGroups.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8' }}>
                          {loading ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                              <RefreshCw size={24} className="dash-spin" color="#1D58BB" />
                              <span>Đang tải danh sách dự án & thiết bị...</span>
                            </div>
                          ) : authExpired ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                              <Server size={32} color="#f59e0b" />
                              <span style={{ fontWeight: 700, color: '#0f172a' }}>
                                Phiên đăng nhập chưa có JWT bảo mật hợp lệ hoặc đã hết hạn
                              </span>
                              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                                Vui lòng đăng nhập lại để hệ thống cấp JWT mới và tải dữ liệu vận hành.
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  localStorage.removeItem('aaa_admin_auth');
                                  localStorage.removeItem('aaa_jwt_token');
                                  sessionStorage.removeItem('aaa_admin_auth');
                                  window.location.hash = '#login';
                                  window.dispatchEvent(new Event('hashchange'));
                                }}
                                style={{
                                  marginTop: '4px',
                                  padding: '8px 18px',
                                  borderRadius: '8px',
                                  border: 'none',
                                  backgroundColor: '#1D58BB',
                                  color: '#ffffff',
                                  fontSize: '0.84rem',
                                  fontWeight: 600,
                                  cursor: 'pointer'
                                }}
                              >
                                Đăng nhập lại ngay
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                              <Server size={32} color="#cbd5e1" />
                              <span style={{ fontWeight: 600, color: '#64748b' }}>Không tìm thấy dự án hoặc thiết bị nào phù hợp</span>
                              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                                Dữ liệu sẽ xuất hiện khi thiết bị gửi gói tin từ Gateway hoặc MQTTX!
                              </span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      projectGroups.map((group, groupIdx) => {
                        const isExpanded = !!expandedProjects[group.project_name];
                        return (
                          <React.Fragment key={group.project_name}>
                            {/* 1. HÀNG CHÍNH DỰ ÁN */}
                            <tr
                              style={{
                                borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9',
                                backgroundColor: isExpanded ? '#f0f7ff' : '#ffffff',
                                transition: 'all 0.15s ease'
                              }}
                              className="dash-table-row-hover"
                            >
                              {/* Cột STT DỰ ÁN */}
                              <td
                                style={{
                                  padding: '16px 12px',
                                  textAlign: 'center',
                                  verticalAlign: 'middle',
                                  fontWeight: 700,
                                  color: '#1D58BB',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                {groupIdx + 1}
                              </td>

                              {/* Cột 1: DỰ ÁN */}
                              <td style={{ padding: '16px 20px' }}>
                                <div>
                                  <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
                                    {group.project_name}
                                  </div>
                                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                                    {group.project_address || 'Địa chỉ dự án 3AHOME'}
                                  </div>
                                </div>
                              </td>

                              {/* Cột 5: TÊN IOT GATEWAY */}
                              <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                                {group.devices.length === 0 ? (
                                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Chưa có thiết bị</span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {group.devices.map((dev, devInfoIdx) => (
                                      <div
                                        key={dev.device_id || dev.device_code || devInfoIdx}
                                        style={{
                                          minHeight: '32px',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          justifyContent: 'center',
                                          gap: '1px',
                                          paddingTop: devInfoIdx > 0 ? '6px' : 0,
                                          borderTop: devInfoIdx > 0 ? '1px dashed #e2e8f0' : 'none',
                                          overflow: 'hidden'
                                        }}
                                      >
                                        <div
                                          style={{
                                            fontWeight: 600,
                                            fontSize: '0.8rem',
                                            color: '#000000',
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            lineHeight: 1.25
                                          }}
                                          title={dev.device_name}
                                        >
                                          {dev.device_name}
                                        </div>
                                        {(dev.slave_address || dev.floor) && (
                                          <div
                                            style={{
                                              fontSize: '0.7rem',
                                              color: '#475569',
                                              whiteSpace: 'nowrap',
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              lineHeight: 1.2
                                            }}
                                            title={`${dev.slave_address ? `Modbus #${dev.slave_address}` : ''}${dev.slave_address && dev.floor ? ' ' : ''}${dev.floor ? `(${dev.floor})` : ''}`}
                                          >
                                            {dev.slave_address ? `Modbus #${dev.slave_address} ` : ''}
                                            {dev.floor ? `(${dev.floor})` : ''}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>

                              {/* Cột BIỂU ĐỒ */}
                              <td style={{ padding: '16px 14px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedChartProject(group);
                                  }}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '6px 14px',
                                    borderRadius: '8px',
                                    border: '1px solid #1D58BB',
                                    backgroundColor: '#eff6ff',
                                    color: '#1D58BB',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    boxShadow: '0 1px 3px rgba(29, 88, 187, 0.12)',
                                    transition: 'all 0.15s ease',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0
                                  }}
                                  title="Xem biểu đồ đường và cột dữ liệu vận hành"
                                >
                                  <BarChart3 size={14} />
                                  <span>Biểu đồ</span>
                                </button>
                              </td>

                              {/* Cột XEM CHI TIẾT DỰ ÁN */}
                              <td style={{ padding: '16px 20px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                                  {/* NÚT MỞ RỘNG / THU GỌN */}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleProject(group.project_name);
                                    }}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '6px 14px',
                                      borderRadius: '8px',
                                      border: isExpanded ? '1px solid #93c5fd' : '1px solid #cbd5e1',
                                      backgroundColor: isExpanded ? '#1D58BB' : '#ffffff',
                                      color: isExpanded ? '#ffffff' : '#1D58BB',
                                      fontSize: '0.8rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      boxShadow: isExpanded ? '0 2px 6px rgba(29, 88, 187, 0.25)' : 'none',
                                      transition: 'all 0.15s ease',
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0
                                    }}
                                  >
                                    <span>{isExpanded ? 'Thu gọn' : 'Mở rộng'}</span>
                                    {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                  </button>

                                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                                    Cập nhật: {group.latest_recorded_at || 'Vừa xong'}
                                  </div>
                                </div>
                              </td>
                            </tr>

                            {/* 2. DROPDOWN LIST CHI TIẾT CỦA DỰ ÁN */}
                            {isExpanded && (
                              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                                <td colSpan={5} style={{ padding: '0 20px 20px 20px' }}>
                                  <div
                                    style={{
                                      backgroundColor: '#ffffff',
                                      borderRadius: '12px',
                                      border: '1px solid #bfdbfe',
                                      padding: '16px',
                                      boxShadow: '0 4px 12px rgba(29, 88, 187, 0.06)'
                                    }}
                                  >
                                    {/* Sub-header info */}
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        marginBottom: '12px',
                                        paddingBottom: '8px',
                                        borderBottom: '1px solid #f1f5f9'
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700, color: '#1D58BB' }}>
                                        <Cpu size={16} />
                                        <span>Danh Sách Thiết Bị Cảm Biến ({group.devices.length} thiết bị thuộc {group.project_name})</span>
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openChannelExportModal(group);
                                          }}
                                          title="Xem và tải bảng danh sách các kênh cho kỹ thuật công trường nhập vào IoTGateway"
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            padding: '5px 12px',
                                            borderRadius: '8px',
                                            border: '1px solid #1D58BB',
                                            backgroundColor: '#1D58BB',
                                            color: '#ffffff',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            whiteSpace: 'nowrap',
                                            boxShadow: '0 2px 6px rgba(29, 88, 187, 0.25)'
                                          }}
                                        >
                                          <span>In danh sách kênh trong IoTGateway</span>
                                        </button>
                                      </div>
                                    </div>

                                    {/* BẢNG CON CHI TIẾT ĐẦY ĐỦ CÁC CỘT (1 BẢNG DUY NHẤT) */}
                                    <div style={{ overflowX: 'auto' }}>
                                      {(() => {
                                        const groupDevKeys =
                                          group.devices.length > 0
                                            ? group.devices.map((d) => d.device_code || String(d.device_id))
                                            : [group.project_name];
                                        const primaryDevKey = groupDevKeys[0];
                                        const allGroupRows: TelemetryDeviceRow[] = [];
                                        let totalBodyRows = 0;
                                        group.devices.forEach((d) => {
                                          const dKey = d.device_code || String(d.device_id);
                                          const rRows =
                                            deviceRowsMap[dKey] && deviceRowsMap[dKey].length > 0
                                              ? deviceRowsMap[dKey]
                                              : [d];
                                          const cRows = rRows.some((r) => r.recorded_at === d.recorded_at)
                                            ? rRows
                                            : [d, ...rRows];
                                          totalBodyRows += cRows.length;
                                          allGroupRows.push(d, ...rRows);
                                        });
                                        const mCols = getDeviceMColumns(primaryDevKey, allGroupRows);
                                        const primaryDev = group.devices[0];
                                        const projectDeviceGroups = primaryDev
                                          ? parseDeviceGroups(resolveDeviceGroupsRaw(primaryDev, allGroupRows))
                                          : [];

                                        const channelLabelMap: Record<string, string> = {};
                                        const channelUnitMap: Record<string, string> = {};
                                        const channelIconMap: Record<string, string> = {};
                                        const channelColorMap: Record<string, string> = {};
                                        if (primaryDev) {
                                          const mMap = parseMeterControlMap(resolveDeviceMeterRaw(primaryDev, allGroupRows));
                                          const cMap = parseMeterControlMap(resolveDeviceControlRaw(primaryDev, allGroupRows));
                                          const sMap = parseMeterControlMap(resolveDeviceSetupRaw(primaryDev, allGroupRows));
                                          const tMap = parseMeterControlMap(resolveDeviceTimerRaw(primaryDev, allGroupRows));
                                          const aMap = parseMeterControlMap(resolveDeviceAlarmRaw(primaryDev, allGroupRows));
                                          Object.keys(mMap).forEach((k) => { channelColorMap[k.toLowerCase()] = '#1D58BB'; });
                                          Object.keys(cMap).forEach((k) => { channelColorMap[k.toLowerCase()] = '#d97706'; });
                                          Object.keys(sMap).forEach((k) => { channelColorMap[k.toLowerCase()] = '#059669'; });
                                          Object.keys(tMap).forEach((k) => { channelColorMap[k.toLowerCase()] = '#7c3aed'; });
                                          Object.keys(aMap).forEach((k) => { channelColorMap[k.toLowerCase()] = '#dc2626'; });
                                          const mergedLabels = {
                                            ...mMap,
                                            ...cMap,
                                            ...sMap,
                                            ...tMap,
                                            ...aMap
                                          };
                                          Object.entries(mergedLabels).forEach(([k, v]) => {
                                            if (v && String(v).trim() !== '') {
                                              channelLabelMap[k.toLowerCase()] = String(v).trim();
                                            }
                                          });
                                          const parsedUnits = parseMeterControlMap(
                                            resolveDeviceUnitsRaw(primaryDev, allGroupRows)
                                          );
                                          Object.entries(parsedUnits).forEach(([k, v]) => {
                                            if (v && String(v).trim() !== '') {
                                              channelUnitMap[k.toLowerCase()] = String(v).trim();
                                            }
                                          });
                                          const parsedIcons = parseMeterControlMap(
                                            resolveDeviceIconRaw(primaryDev, allGroupRows)
                                          );
                                          Object.entries(parsedIcons).forEach(([k, v]) => {
                                            if (v && String(v).trim() !== '') {
                                              channelIconMap[k.toLowerCase()] = String(v).trim();
                                            }
                                          });
                                          const parsedFeedback = parseMeterControlMap(
                                            resolveDeviceFeedbackRaw(primaryDev, allGroupRows)
                                          );
                                          Object.entries(parsedFeedback).forEach(([ctrlCh, fbCh]) => {
                                            const lCtrl = ctrlCh.toLowerCase();
                                            const lFb = String(fbCh || '').trim().toLowerCase();
                                            if (/^m\d+$/i.test(lFb)) {
                                              const parentLabel = channelLabelMap[lCtrl];
                                              channelLabelMap[lFb] = parentLabel
                                                ? `PH: ${parentLabel}`
                                                : `Phản hồi ${lCtrl}`;
                                            }
                                          });
                                        }

                                        const mColSet = new Set(mCols.map((c) => c.toLowerCase()));
                                        const assignedMCols = new Set<string>();
                                        const bottomHeaderGroups: {
                                          id: string;
                                          name: string;
                                          cols: (string | null)[];
                                        }[] = [];

                                        projectDeviceGroups.forEach((g) => {
                                          const gCols = g.channels
                                            .map((c) => c.toLowerCase())
                                            .filter((c) => mColSet.has(c) && !assignedMCols.has(c));
                                          gCols.forEach((c) => assignedMCols.add(c));
                                          bottomHeaderGroups.push({
                                            id: g.id,
                                            name: g.name,
                                            cols: gCols.length > 0 ? gCols : [null]
                                          });
                                        });

                                        const ungroupedCols = mCols.filter((c) => !assignedMCols.has(c.toLowerCase()));
                                        if (ungroupedCols.length > 0) {
                                          bottomHeaderGroups.push({
                                            id: '__ungrouped__',
                                            name: projectDeviceGroups.length > 0 ? 'Chưa phân nhóm' : 'Danh sách thiết bị',
                                            cols: ungroupedCols
                                          });
                                        }

                                        if (bottomHeaderGroups.length === 0) {
                                          bottomHeaderGroups.push({
                                            id: '__empty__',
                                            name: 'Nhóm thiết bị',
                                            cols: [null]
                                          });
                                        }

                                        // Hàng trên: hiển thị tối đa 5 thiết bị; Hàng dưới: mỗi nhóm là 1 bảng riêng (tối đa 10 hàng dọc & 9.5 cột ngang mỗi bảng)
                                        const hasTopVerticalScroll = group.devices.length > 5;
                                        const hasBottomVerticalScroll = totalBodyRows > 10;

                                        return (
                                          <div
                                            style={{
                                              display: 'flex',
                                              flexDirection: 'column',
                                              gap: 0,
                                              width: '100%',
                                              border: '1px solid #dbeafe',
                                              borderRadius: '8px',
                                              overflow: 'hidden',
                                              backgroundColor: '#ffffff',
                                              boxSizing: 'border-box'
                                            }}
                                          >
                                            {/* HÀNG TRÊN: ID, Mã thiết bị, Ghi chú, Thêm cột, Xoá cột */}
                                            <div
                                              style={{
                                                width: '100%',
                                                maxHeight: hasTopVerticalScroll ? '300px' : undefined,
                                                overflowX: 'auto',
                                                overflowY: hasTopVerticalScroll ? 'auto' : 'hidden',
                                                borderBottom: '1px solid #dbeafe',
                                                backgroundColor: '#ffffff',
                                                boxSizing: 'border-box'
                                              }}
                                            >
                                              <table
                                                style={{
                                                  width: '100%',
                                                  minWidth: '700px',
                                                  borderCollapse: 'separate',
                                                  borderSpacing: 0,
                                                  fontSize: '0.82rem',
                                                  textAlign: 'left'
                                                }}
                                              >
                                                <thead>
                                                  <tr
                                                    style={{
                                                      height: '48px',
                                                      backgroundColor: '#eff6ff',
                                                      color: '#1e40af',
                                                      fontWeight: 700,
                                                      fontSize: '0.71rem',
                                                      textTransform: 'uppercase',
                                                      letterSpacing: '0.2px'
                                                    }}
                                                  >
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        padding: '0 6px',
                                                        textAlign: 'center',
                                                        width: '48px',
                                                        minWidth: '48px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      ID
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 10px',
                                                        textAlign: 'center',
                                                        width: '160px',
                                                        minWidth: '160px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Mã thiết bị
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 8px',
                                                        textAlign: 'center',
                                                        minWidth: '380px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Điều chỉnh
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 4px',
                                                        textAlign: 'center',
                                                        width: '84px',
                                                        minWidth: '84px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Thêm nhóm
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 4px',
                                                        textAlign: 'center',
                                                        width: '78px',
                                                        minWidth: '78px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Xoá nhóm
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 4px',
                                                        textAlign: 'center',
                                                        width: '94px',
                                                        minWidth: '94px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Thêm thiết bị
                                                    </th>
                                                    <th
                                                      style={{
                                                        position: 'sticky',
                                                        top: 0,
                                                        zIndex: 4,
                                                        backgroundColor: '#eff6ff',
                                                        borderBottom: '1px solid #dbeafe',
                                                        borderLeft: '1px solid #dbeafe',
                                                        padding: '0 4px',
                                                        textAlign: 'center',
                                                        width: '88px',
                                                        minWidth: '88px',
                                                        whiteSpace: 'nowrap',
                                                        boxSizing: 'border-box'
                                                      }}
                                                    >
                                                      Xoá thiết bị
                                                    </th>
                                                  </tr>
                                                </thead>
                                                <tbody>
                                                  {group.devices.length === 0 ? (
                                                    <tr>
                                                      <td
                                                        colSpan={7}
                                                        style={{ height: '52px', padding: '0 20px', textAlign: 'center', color: '#94a3b8' }}
                                                      >
                                                        Dự án này chưa có thiết bị nào truyền dữ liệu
                                                      </td>
                                                    </tr>
                                                  ) : (
                                                    group.devices.map((dev, devIdx) => {
                                                      const devKey = dev.device_code || String(dev.device_id);
                                                      const rawHistRows =
                                                        deviceRowsMap[devKey] && deviceRowsMap[devKey].length > 0
                                                          ? deviceRowsMap[devKey]
                                                          : [dev];
                                                      const combinedRows = rawHistRows.some(
                                                        (r) => r.recorded_at === dev.recorded_at
                                                      )
                                                        ? rawHistRows
                                                        : [dev, ...rawHistRows];
                                                      const histRows = sortRowsNewestFirst(combinedRows);
                                                      const isLastDev = devIdx === group.devices.length - 1;
                                                      const rowHeight = `${getDeviceRowHeightPx(dev, [dev], mCols)}px`;
                                                      const devCellBorderBottom = isLastDev
                                                        ? 'none'
                                                        : '1px solid #e2e8f0';

                                                      return (
                                                        <tr
                                                          key={`dev-row-${dev.device_id}`}
                                                          style={{
                                                            height: rowHeight,
                                                            color: '#000000',
                                                            verticalAlign: 'middle'
                                                          }}
                                                        >
                                                          {/* ID */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              padding: '6px 6px',
                                                              textAlign: 'center',
                                                              color: '#000000',
                                                              width: '48px',
                                                              minWidth: '48px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#000000' }}>
                                                              #{dev.device_id}
                                                            </span>
                                                          </td>

                                                          {/* Mã thiết bị */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 10px',
                                                              textAlign: 'center',
                                                              width: '160px',
                                                              minWidth: '160px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <span
                                                              style={{
                                                                display: 'inline-block',
                                                                padding: '2px 8px',
                                                                color: '#000000',
                                                                borderRadius: '5px',
                                                                fontFamily: 'monospace',
                                                                fontWeight: 700,
                                                                fontSize: '0.78rem',
                                                                border: '1px solid #bfdbfe',
                                                                whiteSpace: 'nowrap',
                                                                overflow: 'hidden',
                                                                textOverflow: 'ellipsis',
                                                                maxWidth: '146px'
                                                              }}
                                                              title={dev.device_code}
                                                            >
                                                              {dev.device_code}
                                                            </span>
                                                          </td>

                                                          {/* Điều chỉnh */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 8px',
                                                              textAlign: 'center',
                                                              color: '#000000',
                                                              minWidth: '380px',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <div
                                                              style={{
                                                                minHeight: '38px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center'
                                                              }}
                                                            >
                                                              {(() => {
                                                                const rawMeterForNote = resolveDeviceMeterRaw(dev, histRows);
                                                                const rawControlForNote = resolveDeviceControlRaw(dev, histRows);
                                                                const rawSetupForNote = resolveDeviceSetupRaw(dev, histRows);
                                                                const rawTimerForNote = resolveDeviceTimerRaw(dev, histRows);
                                                                const rawAlarmForNote = resolveDeviceAlarmRaw(dev, histRows);
                                                                const rawIconForNote = resolveDeviceIconRaw(dev, histRows);
                                                                const rawUnitsForNote = resolveDeviceUnitsRaw(dev, histRows);
                                                                const rawFeedbackForNote = resolveDeviceFeedbackRaw(dev, histRows);
                                                                const deviceGroupsForNote = parseDeviceGroups(
                                                                  resolveDeviceGroupsRaw(dev, histRows)
                                                                );
                                                                const meterMapForNote = parseMeterControlMap(rawMeterForNote);
                                                                const controlMapForNote = parseMeterControlMap(rawControlForNote);
                                                                const setupMapForNote = parseMeterControlMap(rawSetupForNote);
                                                                const timerMapForNote = parseMeterControlMap(rawTimerForNote);
                                                                const alarmMapForNote = parseMeterControlMap(rawAlarmForNote);
                                                                const iconMapForNote = parseMeterControlMap(rawIconForNote);
                                                                const unitsMapForNote = parseMeterControlMap(rawUnitsForNote);
                                                                const feedbackMapForNote = parseMeterControlMap(rawFeedbackForNote);
                                                                const feedbackParentMapForNote: Record<string, string> = {};
                                                                Object.entries(feedbackMapForNote).forEach(([ctrlCh, fbCh]) => {
                                                                  const lFb = String(fbCh || '').trim().toLowerCase();
                                                                  if (/^m\d+$/i.test(lFb)) {
                                                                    feedbackParentMapForNote[lFb] = ctrlCh.toLowerCase();
                                                                  }
                                                                });
                                                                const getChannelGroupObj = (channelKey: string) => {
                                                                  const lk = channelKey.toLowerCase();
                                                                  return deviceGroupsForNote.find((g) =>
                                                                    g.channels.includes(lk)
                                                                  );
                                                                };
                                                                const parsedMap: Record<string, string> = {
                                                                  ...meterMapForNote,
                                                                  ...controlMapForNote,
                                                                  ...setupMapForNote,
                                                                  ...timerMapForNote,
                                                                  ...alarmMapForNote
                                                                };
                                                                const displayMCols = mCols;

                                                                const getChannelTypeMeta = (channelKey: string) => {
                                                                  const lk = channelKey.toLowerCase();
                                                                  if (lk in feedbackParentMapForNote) {
                                                                    return {
                                                                      type: 'feedback' as const,
                                                                      label: 'Phản hồi',
                                                                      bg: '#f0fdfa',
                                                                      color: '#0f766e',
                                                                      border: '#99f6e4'
                                                                    };
                                                                  }
                                                                  if (lk in alarmMapForNote) {
                                                                    return {
                                                                      type: 'alarm' as const,
                                                                      label: 'Cảnh báo',
                                                                      bg: '#fef2f2',
                                                                      color: '#dc2626',
                                                                      border: '#fecaca'
                                                                    };
                                                                  }
                                                                  if (lk in timerMapForNote) {
                                                                    return {
                                                                      type: 'timer' as const,
                                                                      label: 'Hẹn giờ',
                                                                      bg: '#faf5ff',
                                                                      color: '#7c3aed',
                                                                      border: '#ddd6fe'
                                                                    };
                                                                  }
                                                                  if (lk in setupMapForNote) {
                                                                    return {
                                                                      type: 'setup' as const,
                                                                      label: 'Dải nhiệt độ',
                                                                      bg: '#ecfdf5',
                                                                      color: '#047857',
                                                                      border: '#a7f3d0'
                                                                    };
                                                                  }
                                                                  if (lk in controlMapForNote) {
                                                                    return {
                                                                      type: 'control' as const,
                                                                      label: 'Công tắc',
                                                                      bg: '#fffbeb',
                                                                      color: '#b45309',
                                                                      border: '#fde68a'
                                                                    };
                                                                  }
                                                                  return {
                                                                    type: 'meter' as const,
                                                                    label: 'Đo lường',
                                                                    bg: '#eff6ff',
                                                                    color: '#1d4ed8',
                                                                    border: '#bfdbfe'
                                                                  };
                                                                };

                                                                const allChannelEntries = displayMCols.map((mKey) => {
                                                                  const lk = mKey.toLowerCase();
                                                                  const meta = getChannelTypeMeta(mKey);
                                                                  const grpObj = getChannelGroupObj(mKey);
                                                                  const fbParent = feedbackParentMapForNote[lk];
                                                                  const fbChild = feedbackMapForNote[lk];
                                                                  const resolvedLabel = fbParent
                                                                    ? (controlMapForNote[fbParent]
                                                                        ? `Phản hồi: ${controlMapForNote[fbParent]} (${fbParent})`
                                                                        : `Phản hồi của ${fbParent}`)
                                                                    : (parsedMap[lk] || parsedMap[mKey] || '');
                                                                  return {
                                                                    mKey,
                                                                    typeLabel: meta.label,
                                                                    isFeedback: Boolean(fbParent),
                                                                    feedbackParent: fbParent || '',
                                                                    feedbackChild: fbChild || '',
                                                                    groupId: grpObj?.id || '',
                                                                    groupName: grpObj?.name || '',
                                                                    bg: meta.bg,
                                                                    color: meta.color,
                                                                    border: meta.border,
                                                                    label: resolvedLabel,
                                                                    unit:
                                                                      unitsMapForNote[lk] ||
                                                                      unitsMapForNote[mKey] ||
                                                                      '',
                                                                    iconId:
                                                                      iconMapForNote[lk] ||
                                                                      iconMapForNote[mKey] ||
                                                                      ''
                                                                  };
                                                                });

                                                                const assignedEntryKeys = new Set<string>();
                                                                const noteGroupSections: {
                                                                  id: string;
                                                                  name: string;
                                                                  entries: typeof allChannelEntries;
                                                                }[] = deviceGroupsForNote.map((g) => {
                                                                  const gKeySet = new Set(
                                                                    g.channels.map((c) => c.toLowerCase())
                                                                  );
                                                                  const entries = allChannelEntries.filter((e) => {
                                                                    const lk = e.mKey.toLowerCase();
                                                                    if (gKeySet.has(lk) && !assignedEntryKeys.has(lk)) {
                                                                      assignedEntryKeys.add(lk);
                                                                      return true;
                                                                    }
                                                                    return false;
                                                                  });
                                                                  return { id: g.id, name: g.name, entries };
                                                                });

                                                                const ungroupedEntries = allChannelEntries.filter(
                                                                  (e) => !assignedEntryKeys.has(e.mKey.toLowerCase())
                                                                );
                                                                if (ungroupedEntries.length > 0) {
                                                                  noteGroupSections.push({
                                                                    id: '__ungrouped__',
                                                                    name:
                                                                      deviceGroupsForNote.length > 0
                                                                        ? 'Chưa phân nhóm'
                                                                        : 'Danh sách thiết bị',
                                                                    entries: ungroupedEntries
                                                                  });
                                                                }

                                                                return (
                                                                  <div
                                                                    style={{
                                                                      display: 'flex',
                                                                      flexDirection: 'column',
                                                                      gap: '5px',
                                                                      width: '100%',
                                                                      boxSizing: 'border-box'
                                                                    }}
                                                                  >
                                                                    {noteGroupSections.length === 0 ? (
                                                                      <div
                                                                        style={{
                                                                          height: '30px',
                                                                          padding: '0 8px',
                                                                          borderRadius: '6px',
                                                                          border: '1px solid #cbd5e1',
                                                                          backgroundColor: '#ffffff',
                                                                          display: 'flex',
                                                                          alignItems: 'center',
                                                                          color: '#94a3b8',
                                                                          fontSize: '0.72rem'
                                                                        }}
                                                                      >
                                                                        Chưa có nhóm / thiết bị
                                                                      </div>
                                                                    ) : (
                                                                      noteGroupSections.map((sec) => {
                                                                        const expandKey = `${dev.device_id}::${sec.id}`;
                                                                        const isGroupEditing =
                                                                          editingNoteGroupKey === expandKey;
                                                                        const isSecOpen =
                                                                          Boolean(expandedNoteGroups[expandKey]) ||
                                                                          isGroupEditing;
                                                                        const secMCols = sec.entries.map(
                                                                          (entry) => entry.mKey
                                                                        );
                                                                        return (
                                                                          <div
                                                                            key={sec.id}
                                                                            style={{
                                                                              display: 'flex',
                                                                              alignItems: 'flex-start',
                                                                              justifyContent: 'center',
                                                                              gap: '6px',
                                                                              width: '100%',
                                                                              boxSizing: 'border-box'
                                                                            }}
                                                                          >
                                                                            <div
                                                                              style={{
                                                                                flex: 1,
                                                                                minWidth: '320px',
                                                                                borderRadius: '6px',
                                                                                border: isGroupEditing
                                                                                  ? '1px solid #f59e0b'
                                                                                  : isSecOpen
                                                                                    ? '1px solid #1D58BB'
                                                                                    : '1px solid #cbd5e1',
                                                                                backgroundColor: '#ffffff',
                                                                                overflow: 'hidden',
                                                                                boxSizing: 'border-box'
                                                                              }}
                                                                            >
                                                                              {/* Hàng tên nhóm + nút dropdown */}
                                                                              <div
                                                                                onClick={(e) => {
                                                                                  e.stopPropagation();
                                                                                  if (isGroupEditing) {
                                                                                    setEditingNoteGroupKey(null);
                                                                                    setNoteDraftMap({});
                                                                                    setNoteTypeDraftMap({});
                                                                                    setNoteUnitDraftMap({});
                                                                                    setNoteIconDraftMap({});
                                                                                    setNoteGroupNameDraft('');
                                                                                    setExpandedNoteGroups((prev) => ({
                                                                                      ...prev,
                                                                                      [expandKey]: false
                                                                                    }));
                                                                                    return;
                                                                                  }
                                                                                  setExpandedNoteGroups((prev) => ({
                                                                                    ...prev,
                                                                                    [expandKey]: !prev[expandKey]
                                                                                  }));
                                                                                }}
                                                                                title={`Nhấn để xem danh sách thiết bị trong nhóm "${sec.name}"`}
                                                                                style={{
                                                                                  minHeight: '30px',
                                                                                  padding: '3px 8px',
                                                                                  backgroundColor: isGroupEditing
                                                                                    ? '#fffbeb'
                                                                                    : isSecOpen
                                                                                      ? '#eff6ff'
                                                                                      : '#f8fafc',
                                                                                  display: 'flex',
                                                                                  alignItems: 'center',
                                                                                  justifyContent: 'space-between',
                                                                                  gap: '6px',
                                                                                  cursor: 'pointer',
                                                                                  userSelect: 'none'
                                                                                }}
                                                                              >
                                                                                {isGroupEditing && sec.id !== '__ungrouped__' ? (
                                                                                  <input
                                                                                    type="text"
                                                                                    value={noteGroupNameDraft}
                                                                                    placeholder="Nhập tên nhóm..."
                                                                                    onClick={(e) => e.stopPropagation()}
                                                                                    onChange={(e) =>
                                                                                      setNoteGroupNameDraft(
                                                                                        e.target.value
                                                                                      )
                                                                                    }
                                                                                    style={{
                                                                                      flex: 1,
                                                                                      minWidth: 0,
                                                                                      padding: '2px 6px',
                                                                                      borderRadius: '4px',
                                                                                      border: '1px solid #f59e0b',
                                                                                      backgroundColor: '#ffffff',
                                                                                      color: '#0f172a',
                                                                                      fontWeight: 700,
                                                                                      fontSize: '0.74rem',
                                                                                      outline: 'none'
                                                                                    }}
                                                                                  />
                                                                                ) : (
                                                                                  <span
                                                                                    style={{
                                                                                      fontWeight: 700,
                                                                                      fontSize: '0.74rem',
                                                                                      color: isGroupEditing
                                                                                        ? '#b45309'
                                                                                        : '#1e3a8a',
                                                                                      whiteSpace: 'nowrap',
                                                                                      overflow: 'hidden',
                                                                                      textOverflow: 'ellipsis',
                                                                                      textAlign: 'left',
                                                                                      flex: 1
                                                                                    }}
                                                                                  >
                                                                                    {sec.name}
                                                                                  </span>
                                                                                )}
                                                                                <div
                                                                                  style={{
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    gap: '4px',
                                                                                    flexShrink: 0
                                                                                  }}
                                                                                >
                                                                                  <span
                                                                                    style={{
                                                                                      padding: '1px 6px',
                                                                                      borderRadius: '10px',
                                                                                      backgroundColor: isGroupEditing
                                                                                        ? '#fef3c7'
                                                                                        : '#dbeafe',
                                                                                      color: isGroupEditing
                                                                                        ? '#b45309'
                                                                                        : '#1D58BB',
                                                                                      fontSize: '0.66rem',
                                                                                      fontWeight: 700,
                                                                                      whiteSpace: 'nowrap'
                                                                                    }}
                                                                                  >
                                                                                    {sec.entries.length} TB
                                                                                  </span>
                                                                                  <button
                                                                                    type="button"
                                                                                    aria-label={`Mở nhóm ${sec.name}`}
                                                                                    style={{
                                                                                      display: 'inline-flex',
                                                                                      alignItems: 'center',
                                                                                      justifyContent: 'center',
                                                                                      width: '20px',
                                                                                      height: '20px',
                                                                                      padding: 0,
                                                                                      border: 'none',
                                                                                      backgroundColor: 'transparent',
                                                                                      color: isGroupEditing
                                                                                        ? '#b45309'
                                                                                        : '#1D58BB',
                                                                                      cursor: 'pointer',
                                                                                      transform: isSecOpen
                                                                                        ? 'rotate(180deg)'
                                                                                        : 'none',
                                                                                      transition:
                                                                                        'transform 0.15s ease'
                                                                                    }}
                                                                                  >
                                                                                    <ChevronDown size={15} />
                                                                                  </button>
                                                                                </div>
                                                                              </div>

                                                                              {/* Danh sách thiết bị trong nhóm mở ngay xuống dưới (xem hoặc sửa) */}
                                                                              {isSecOpen && (
                                                                                <div
                                                                                  style={{
                                                                                    borderTop: isGroupEditing
                                                                                      ? '1px solid #fde68a'
                                                                                      : '1px solid #dbeafe',
                                                                                    padding: '5px 6px',
                                                                                    backgroundColor: '#ffffff',
                                                                                    maxHeight: isGroupEditing
                                                                                      ? `${NOTE_EDIT_MAX_H}px`
                                                                                      : undefined,
                                                                                    overflowY:
                                                                                      isGroupEditing &&
                                                                                        sec.entries.length > 5
                                                                                        ? 'auto'
                                                                                        : 'hidden',
                                                                                    display: 'flex',
                                                                                    flexDirection: 'column',
                                                                                    gap: `${NOTE_EDIT_GAP}px`,
                                                                                    boxSizing: 'border-box'
                                                                                  }}
                                                                                >
                                                                                  {sec.entries.length === 0 ? (
                                                                                    <div
                                                                                      style={{
                                                                                        fontSize: '0.71rem',
                                                                                        fontStyle: 'italic',
                                                                                        color: '#94a3b8',
                                                                                        padding: '2px 4px',
                                                                                        textAlign: 'left'
                                                                                      }}
                                                                                    >
                                                                                      Chưa có thiết bị trong nhóm
                                                                                    </div>
                                                                                  ) : isGroupEditing ? (
                                                                                    sec.entries.map((entry) => {
                                                                                      const k = entry.mKey.toLowerCase();
                                                                                      const typeMeta =
                                                                                        getChannelTypeMeta(k);
                                                                                      if (typeMeta.type === 'feedback') {
                                                                                        const parentKey = entry.feedbackParent;
                                                                                        const parentLiveName =
                                                                                          (parentKey && (noteDraftMap[parentKey] ?? controlMapForNote[parentKey])) || '';
                                                                                        return (
                                                                                          <div
                                                                                            key={entry.mKey}
                                                                                            style={{
                                                                                              display: 'flex',
                                                                                              alignItems: 'center',
                                                                                              gap: '4px',
                                                                                              height: `${NOTE_EDIT_ROW_H}px`,
                                                                                              flexShrink: 0,
                                                                                              boxSizing: 'border-box'
                                                                                            }}
                                                                                          >
                                                                                            <span
                                                                                              style={{
                                                                                                width: '86px',
                                                                                                padding: '1px 4px',
                                                                                                borderRadius: '4px',
                                                                                                border: '1px solid #99f6e4',
                                                                                                backgroundColor: '#f0fdfa',
                                                                                                color: '#0f766e',
                                                                                                fontWeight: 700,
                                                                                                fontSize: '0.67rem',
                                                                                                textAlign: 'center',
                                                                                                flexShrink: 0,
                                                                                                boxSizing: 'border-box'
                                                                                              }}
                                                                                            >
                                                                                              Phản hồi
                                                                                            </span>
                                                                                            <span
                                                                                              style={{
                                                                                                minWidth: '30px',
                                                                                                padding: '1px 4px',
                                                                                                borderRadius: '4px',
                                                                                                border: '1px solid #99f6e4',
                                                                                                color: '#0f766e',
                                                                                                fontFamily: 'monospace',
                                                                                                fontWeight: 700,
                                                                                                fontSize: '0.72rem',
                                                                                                textAlign: 'center',
                                                                                                flexShrink: 0
                                                                                              }}
                                                                                            >
                                                                                              {entry.mKey}
                                                                                            </span>
                                                                                            <span
                                                                                              style={{
                                                                                                flex: 1,
                                                                                                fontSize: '0.71rem',
                                                                                                color: '#0f766e',
                                                                                                fontStyle: 'italic',
                                                                                                textAlign: 'left',
                                                                                                whiteSpace: 'nowrap',
                                                                                                overflow: 'hidden',
                                                                                                textOverflow: 'ellipsis',
                                                                                                padding: '0 4px'
                                                                                              }}
                                                                                            >
                                                                                              {parentLiveName
                                                                                                ? `Phản hồi: ${parentLiveName} (${parentKey})`
                                                                                                : `Phản hồi tự động của ${parentKey}`}
                                                                                            </span>
                                                                                          </div>
                                                                                        );
                                                                                      }
                                                                                      const selectedType =
                                                                                        noteTypeDraftMap[k] ??
                                                                                        typeMeta.type;
                                                                                      const activeStyle =
                                                                                        selectedType === 'alarm'
                                                                                          ? {
                                                                                            bg: '#fef2f2',
                                                                                            color: '#dc2626',
                                                                                            border: '#fecaca'
                                                                                          }
                                                                                          : selectedType === 'timer'
                                                                                          ? {
                                                                                            bg: '#faf5ff',
                                                                                            color: '#7c3aed',
                                                                                            border: '#ddd6fe'
                                                                                          }
                                                                                          : selectedType === 'setup'
                                                                                            ? {
                                                                                              bg: '#ecfdf5',
                                                                                              color: '#047857',
                                                                                              border: '#a7f3d0'
                                                                                            }
                                                                                            : selectedType ===
                                                                                              'control'
                                                                                              ? {
                                                                                                bg: '#fffbeb',
                                                                                                color: '#b45309',
                                                                                                border: '#fde68a'
                                                                                              }
                                                                                              : {
                                                                                                bg: '#eff6ff',
                                                                                                color: '#1d4ed8',
                                                                                                border: '#bfdbfe'
                                                                                              };
                                                                                      const selectedVal =
                                                                                        noteDraftMap[k] ??
                                                                                        noteDraftMap[entry.mKey] ??
                                                                                        '';
                                                                                      return (
                                                                                        <div
                                                                                          key={entry.mKey}
                                                                                          style={{
                                                                                            display: 'flex',
                                                                                            alignItems: 'center',
                                                                                            gap: '4px',
                                                                                            height: `${NOTE_EDIT_ROW_H}px`,
                                                                                            flexShrink: 0,
                                                                                            boxSizing: 'border-box'
                                                                                          }}
                                                                                        >
                                                                                          <select
                                                                                            value={selectedType}
                                                                                            onChange={(e) => {
                                                                                              const nextType = e.target
                                                                                                .value as
                                                                                                | 'meter'
                                                                                                | 'control'
                                                                                                | 'setup'
                                                                                                | 'timer'
                                                                                                | 'alarm';
                                                                                              setNoteTypeDraftMap(
                                                                                                (prev) => ({
                                                                                                  ...prev,
                                                                                                  [k]: nextType
                                                                                                })
                                                                                              );
                                                                                            }}
                                                                                            style={{
                                                                                              width: '86px',
                                                                                              padding: '1px 3px',
                                                                                              borderRadius: '4px',
                                                                                              border: `1px solid ${activeStyle.border}`,
                                                                                              backgroundColor:
                                                                                                activeStyle.bg,
                                                                                              color: activeStyle.color,
                                                                                              fontWeight: 700,
                                                                                              fontSize: '0.67rem',
                                                                                              outline: 'none',
                                                                                              cursor: 'pointer',
                                                                                              flexShrink: 0
                                                                                            }}
                                                                                          >
                                                                                            <option value="meter">
                                                                                              Đo lường
                                                                                            </option>
                                                                                            <option value="control">
                                                                                              Công tắc
                                                                                            </option>
                                                                                            <option value="setup">
                                                                                              Dải nhiệt độ
                                                                                            </option>
                                                                                            <option value="timer">
                                                                                              Hẹn giờ
                                                                                            </option>
                                                                                            <option value="alarm">
                                                                                              Cảnh báo
                                                                                            </option>
                                                                                          </select>
                                                                                          <span
                                                                                            style={{
                                                                                              minWidth: '30px',
                                                                                              padding: '1px 4px',
                                                                                              borderRadius: '4px',
                                                                                              border:
                                                                                                '1px solid #bfdbfe',
                                                                                              color: '#000000',
                                                                                              fontFamily: 'monospace',
                                                                                              fontWeight: 700,
                                                                                              fontSize: '0.72rem',
                                                                                              textAlign: 'center',
                                                                                              flexShrink: 0
                                                                                            }}
                                                                                          >
                                                                                            {entry.mKey}
                                                                                          </span>
                                                                                          <input
                                                                                            type="text"
                                                                                            value={selectedVal}
                                                                                            placeholder="Nhập tên..."
                                                                                            onChange={(e) => {
                                                                                              const val = e.target.value;
                                                                                              setNoteDraftMap((prev) => ({
                                                                                                ...prev,
                                                                                                [k]: val
                                                                                              }));
                                                                                            }}
                                                                                            style={{
                                                                                              flex: 1,
                                                                                              minWidth: '90px',
                                                                                              padding: '2px 5px',
                                                                                              borderRadius: '4px',
                                                                                              border:
                                                                                                '1px solid #cbd5e1',
                                                                                              color: '#000000',
                                                                                              fontSize: '0.73rem',
                                                                                              fontWeight: selectedVal
                                                                                                ? 600
                                                                                                : 400,
                                                                                              outline: 'none'
                                                                                            }}
                                                                                          />
                                                                                          <select
                                                                                            value={
                                                                                              noteIconDraftMap[k] ??
                                                                                              noteIconDraftMap[entry.mKey] ??
                                                                                              ''
                                                                                            }
                                                                                            onChange={(e) => {
                                                                                              const iVal = e.target.value;
                                                                                              setNoteIconDraftMap((prev) => ({
                                                                                                ...prev,
                                                                                                [k]: iVal
                                                                                              }));
                                                                                            }}
                                                                                            title="Chọn biểu tượng hiển thị"
                                                                                            style={{
                                                                                              width: '80px',
                                                                                              flexShrink: 0,
                                                                                              padding: '2px 3px',
                                                                                              borderRadius: '4px',
                                                                                              border:
                                                                                                '1px solid #cbd5e1',
                                                                                              backgroundColor: '#f8fafc',
                                                                                              color: '#0f172a',
                                                                                              fontSize: '0.67rem',
                                                                                              fontWeight: 600,
                                                                                              outline: 'none',
                                                                                              cursor: 'pointer'
                                                                                            }}
                                                                                          >
                                                                                            <option value="">Icon...</option>
                                                                                            {getDeviceIconsByCategory(selectedType).map((ic) => (
                                                                                              <option key={ic.id} value={ic.id}>
                                                                                                {ic.label}
                                                                                              </option>
                                                                                            ))}
                                                                                          </select>
                                                                                          <input
                                                                                            type="text"
                                                                                            value={
                                                                                              noteUnitDraftMap[k] ??
                                                                                              noteUnitDraftMap[entry.mKey] ??
                                                                                              ''
                                                                                            }
                                                                                            placeholder="Đơn vị"
                                                                                            title="Đơn vị đo (VD: °C, m3, V, A, kWh...)"
                                                                                            onChange={(e) => {
                                                                                              const uVal = e.target.value;
                                                                                              setNoteUnitDraftMap((prev) => ({
                                                                                                ...prev,
                                                                                                [k]: uVal
                                                                                              }));
                                                                                            }}
                                                                                            style={{
                                                                                              width: '58px',
                                                                                              flexShrink: 0,
                                                                                              padding: '2px 5px',
                                                                                              borderRadius: '4px',
                                                                                              border:
                                                                                                '1px solid #cbd5e1',
                                                                                              backgroundColor: '#f8fafc',
                                                                                              color: '#0f172a',
                                                                                              fontSize: '0.71rem',
                                                                                              fontWeight: 600,
                                                                                              textAlign: 'center',
                                                                                              outline: 'none'
                                                                                            }}
                                                                                          />
                                                                                        </div>
                                                                                      );
                                                                                    })
                                                                                  ) : (
                                                                                    sec.entries.map((entry) => {
                                                                                      const iconDef = getDeviceIconById(entry.iconId);
                                                                                      const IconComp = iconDef?.Icon;
                                                                                      return (
                                                                                      <div
                                                                                        key={entry.mKey}
                                                                                        style={{
                                                                                          display: 'flex',
                                                                                          alignItems: 'center',
                                                                                          gap: '5px',
                                                                                          padding: '3px 5px',
                                                                                          borderRadius: '5px',
                                                                                          border:
                                                                                            '1px solid #e2e8f0',
                                                                                          backgroundColor: '#f8fafc',
                                                                                          minWidth: 0
                                                                                        }}
                                                                                      >
                                                                                        <span
                                                                                          style={{
                                                                                            minWidth: '72px',
                                                                                            padding: '1px 5px',
                                                                                            borderRadius: '4px',
                                                                                            border: `1px solid ${entry.border}`,
                                                                                            backgroundColor:
                                                                                              entry.bg,
                                                                                            color: entry.color,
                                                                                            fontWeight: 700,
                                                                                            fontSize: '0.64rem',
                                                                                            textAlign: 'center',
                                                                                            whiteSpace: 'nowrap',
                                                                                            flexShrink: 0
                                                                                          }}
                                                                                        >
                                                                                          {entry.typeLabel}
                                                                                        </span>
                                                                                        {IconComp && (
                                                                                          <span
                                                                                            title={`Biểu tượng: ${iconDef?.label}`}
                                                                                            style={{
                                                                                              display: 'inline-flex',
                                                                                              alignItems: 'center',
                                                                                              justifyContent: 'center',
                                                                                              width: '20px',
                                                                                              height: '20px',
                                                                                              borderRadius: '5px',
                                                                                              backgroundColor: entry.bg,
                                                                                              border: `1px solid ${entry.border}`,
                                                                                              color: entry.color,
                                                                                              flexShrink: 0
                                                                                            }}
                                                                                          >
                                                                                            <IconComp size={12} />
                                                                                          </span>
                                                                                        )}
                                                                                        <span
                                                                                          style={{
                                                                                            fontFamily: 'monospace',
                                                                                            fontWeight: 700,
                                                                                            color: '#0f172a',
                                                                                            fontSize: '0.72rem',
                                                                                            flexShrink: 0
                                                                                          }}
                                                                                        >
                                                                                          {entry.mKey}
                                                                                        </span>
                                                                                        <span
                                                                                          style={{
                                                                                            fontWeight: entry.label
                                                                                              ? 600
                                                                                              : 400,
                                                                                            fontStyle: entry.label
                                                                                              ? 'normal'
                                                                                              : 'italic',
                                                                                            color: entry.label
                                                                                              ? '#0f172a'
                                                                                              : '#94a3b8',
                                                                                            fontSize: '0.71rem',
                                                                                            whiteSpace: 'nowrap',
                                                                                            overflow: 'hidden',
                                                                                            textOverflow:
                                                                                              'ellipsis',
                                                                                            flex: 1,
                                                                                            textAlign: 'left'
                                                                                          }}
                                                                                          title={
                                                                                            entry.label ||
                                                                                            'Chưa gắn tên'
                                                                                          }
                                                                                        >
                                                                                          {entry.label ||
                                                                                            'Chưa gắn tên'}
                                                                                        </span>
                                                                                        {entry.unit && (
                                                                                          <span
                                                                                            style={{
                                                                                              padding: '1px 5px',
                                                                                              borderRadius: '4px',
                                                                                              border: '1px solid #cbd5e1',
                                                                                              backgroundColor: '#ffffff',
                                                                                              color: '#334155',
                                                                                              fontSize: '0.66rem',
                                                                                              fontWeight: 700,
                                                                                              whiteSpace: 'nowrap',
                                                                                              flexShrink: 0
                                                                                            }}
                                                                                            title={`Đơn vị: ${entry.unit}`}
                                                                                          >
                                                                                            {entry.unit}
                                                                                          </span>
                                                                                        )}
                                                                                      </div>
                                                                                      );
                                                                                    })
                                                                                  )}
                                                                                </div>
                                                                              )}
                                                                            </div>

                                                                            {/* Nút Sửa (hoặc Lưu / Huỷ khi đang sửa nhóm này) */}
                                                                            {isGroupEditing ? (
                                                                              <div
                                                                                style={{
                                                                                  display: 'flex',
                                                                                  flexDirection: 'column',
                                                                                  gap: '4px',
                                                                                  width: '42px',
                                                                                  flexShrink: 0
                                                                                }}
                                                                              >
                                                                                <button
                                                                                  type="button"
                                                                                  disabled={
                                                                                    savingNoteDevId === dev.device_id
                                                                                  }
                                                                                  onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    const canRenameGroup =
                                                                                      sec.id !== '__ungrouped__' &&
                                                                                      noteGroupNameDraft.trim().length >
                                                                                      0;
                                                                                    if (
                                                                                      secMCols.length === 0 &&
                                                                                      !canRenameGroup
                                                                                    ) {
                                                                                      setEditingNoteGroupKey(null);
                                                                                      setNoteDraftMap({});
                                                                                      setNoteTypeDraftMap({});
                                                                                      setNoteGroupNameDraft('');
                                                                                      return;
                                                                                    }
                                                                                    const renamePayload =
                                                                                      sec.id !== '__ungrouped__'
                                                                                        ? {
                                                                                          groupId: sec.id,
                                                                                          newName: noteGroupNameDraft
                                                                                        }
                                                                                        : undefined;
                                                                                    setConfirmActionModal({
                                                                                      message: 'Bạn đã chắc chắn chưa ?',
                                                                                      onConfirm: () =>
                                                                                        handleSaveNote(
                                                                                          dev,
                                                                                          secMCols,
                                                                                          renamePayload
                                                                                        )
                                                                                    });
                                                                                  }}
                                                                                  style={{
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
                                                                                    padding: '4px 6px',
                                                                                    borderRadius: '6px',
                                                                                    border: '1px solid #1D58BB',
                                                                                    backgroundColor: '#1D58BB',
                                                                                    color: '#ffffff',
                                                                                    fontSize: '0.72rem',
                                                                                    fontWeight: 700,
                                                                                    cursor:
                                                                                      savingNoteDevId === dev.device_id
                                                                                        ? 'wait'
                                                                                        : 'pointer'
                                                                                  }}
                                                                                >
                                                                                  <span>
                                                                                    {savingNoteDevId === dev.device_id
                                                                                      ? '...'
                                                                                      : 'Lưu'}
                                                                                  </span>
                                                                                </button>
                                                                                <button
                                                                                  type="button"
                                                                                  onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    setEditingNoteGroupKey(null);
                                                                                    setNoteDraftMap({});
                                                                                    setNoteTypeDraftMap({});
                                                                                    setNoteUnitDraftMap({});
                                                                                    setNoteIconDraftMap({});
                                                                                    setNoteGroupNameDraft('');
                                                                                  }}
                                                                                  style={{
                                                                                    display: 'inline-flex',
                                                                                    alignItems: 'center',
                                                                                    justifyContent: 'center',
                                                                                    padding: '4px 6px',
                                                                                    borderRadius: '6px',
                                                                                    border: '1px solid #cbd5e1',
                                                                                    backgroundColor: '#ffffff',
                                                                                    color: '#334155',
                                                                                    fontSize: '0.72rem',
                                                                                    fontWeight: 600,
                                                                                    cursor: 'pointer'
                                                                                  }}
                                                                                >
                                                                                  Huỷ
                                                                                </button>
                                                                              </div>
                                                                            ) : (
                                                                              <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                  e.stopPropagation();
                                                                                  setNoteDropdownMenu(null);
                                                                                  setEditingNoteGroupKey(expandKey);
                                                                                  setExpandedNoteGroups((prev) => ({
                                                                                    ...prev,
                                                                                    [expandKey]: true
                                                                                  }));
                                                                                  const secDraft: Record<string, string> = {};
                                                                                  const secTypes: Record<
                                                                                    string,
                                                                                    'meter' | 'control' | 'setup' | 'timer' | 'alarm'
                                                                                  > = {};
                                                                                  const secUnits: Record<string, string> = {};
                                                                                  const secIcons: Record<string, string> = {};
                                                                                  sec.entries.forEach((entry) => {
                                                                                    const lk = entry.mKey.toLowerCase();
                                                                                    const metaType = getChannelTypeMeta(lk).type;
                                                                                    if (metaType === 'feedback') return;
                                                                                    secDraft[lk] =
                                                                                      parsedMap[lk] ??
                                                                                      parsedMap[entry.mKey] ??
                                                                                      '';
                                                                                    secTypes[lk] = metaType;
                                                                                    secUnits[lk] =
                                                                                      unitsMapForNote[lk] ??
                                                                                      unitsMapForNote[entry.mKey] ??
                                                                                      '';
                                                                                    secIcons[lk] =
                                                                                      iconMapForNote[lk] ??
                                                                                      iconMapForNote[entry.mKey] ??
                                                                                      '';
                                                                                  });
                                                                                  setNoteDraftMap(secDraft);
                                                                                  setNoteTypeDraftMap(secTypes);
                                                                                  setNoteUnitDraftMap(secUnits);
                                                                                  setNoteIconDraftMap(secIcons);
                                                                                  setNoteGroupNameDraft(
                                                                                    sec.id !== '__ungrouped__'
                                                                                      ? sec.name
                                                                                      : ''
                                                                                  );
                                                                                }}
                                                                                style={{
                                                                                  display: 'inline-flex',
                                                                                  alignItems: 'center',
                                                                                  justifyContent: 'center',
                                                                                  width: '42px',
                                                                                  minHeight: '30px',
                                                                                  padding: '4px 6px',
                                                                                  borderRadius: '6px',
                                                                                  border: '1px solid #f59e0b',
                                                                                  backgroundColor: '#f59e0b',
                                                                                  color: '#ffffff',
                                                                                  fontSize: '0.72rem',
                                                                                  fontWeight: 700,
                                                                                  cursor: 'pointer',
                                                                                  flexShrink: 0
                                                                                }}
                                                                              >
                                                                                <span>Sửa</span>
                                                                              </button>
                                                                            )}
                                                                          </div>
                                                                        );
                                                                      })
                                                                    )}
                                                                  </div>
                                                                );
                                                              })()}
                                                            </div>
                                                          </td>

                                                          {/* Cột Thêm nhóm */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 4px',
                                                              textAlign: 'center',
                                                              width: '84px',
                                                              minWidth: '84px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <button
                                                              type="button"
                                                              onClick={(e) => {
                                                                e.stopPropagation();
                                                                setAddColMenu(null);
                                                                setAddColUnitPicker(null);
                                                                setAddColIconPicker(null);
                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                setNewGroupName('');
                                                                setAddGroupMenu((prev) =>
                                                                  prev && prev.projectName === group.project_name
                                                                    ? null
                                                                    : {
                                                                      projectName: group.project_name,
                                                                      groupDevKeys,
                                                                      devices: group.devices,
                                                                      top: rect.bottom + 6,
                                                                      left: Math.max(
                                                                        12,
                                                                        Math.min(
                                                                          rect.left - 80,
                                                                          typeof window !== 'undefined'
                                                                            ? window.innerWidth - 290
                                                                            : rect.left
                                                                        )
                                                                      )
                                                                    }
                                                                );
                                                              }}
                                                              style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                minWidth: '32px',
                                                                padding: '4px 10px',
                                                                borderRadius: '6px',
                                                                border: '1px solid #1D58BB',
                                                                backgroundColor: '#ffffff',
                                                                color: '#1D58BB',
                                                                fontSize: '0.9rem',
                                                                lineHeight: 1.1,
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap'
                                                              }}
                                                              title="Tạo nhóm thiết bị mới"
                                                            >
                                                              <span>+</span>
                                                            </button>
                                                          </td>

                                                          {/* Cột Xoá nhóm */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 4px',
                                                              textAlign: 'center',
                                                              width: '78px',
                                                              minWidth: '78px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <button
                                                              type="button"
                                                              disabled={projectDeviceGroups.length === 0}
                                                              onClick={(e) => {
                                                                e.stopPropagation();
                                                                setAddGroupMenu(null);
                                                                setAddColUnitPicker(null);
                                                                setAddColIconPicker(null);
                                                                setAddColMenu(null);
                                                                setDeleteGroupModal({
                                                                  devKey: primaryDevKey,
                                                                  devices: group.devices,
                                                                  deviceName:
                                                                    group.devices[0]?.device_name ||
                                                                    group.devices[0]?.device_code ||
                                                                    group.project_name,
                                                                  groups: projectDeviceGroups,
                                                                  selected: []
                                                                });
                                                              }}
                                                              style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                minWidth: '32px',
                                                                padding: '4px 10px',
                                                                borderRadius: '6px',
                                                                border: '1px solid #dc2626',
                                                                backgroundColor: '#dc2626',
                                                                color: '#ffffff',
                                                                opacity: projectDeviceGroups.length === 0 ? 0.5 : 1,
                                                                fontSize: '0.9rem',
                                                                lineHeight: 1.1,
                                                                fontWeight: 700,
                                                                cursor:
                                                                  projectDeviceGroups.length === 0
                                                                    ? 'not-allowed'
                                                                    : 'pointer',
                                                                whiteSpace: 'nowrap'
                                                              }}
                                                              title="Mở bảng chọn các nhóm muốn xoá"
                                                            >
                                                              <span>-</span>
                                                            </button>
                                                          </td>

                                                          {/* Cột Thêm thiết bị */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 4px',
                                                              textAlign: 'center',
                                                              width: '94px',
                                                              minWidth: '94px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <button
                                                              type="button"
                                                              onClick={(e) => {
                                                                e.stopPropagation();
                                                                setAddGroupMenu(null);
                                                                setAddColUnitPicker(null);
                                                                setAddColIconPicker(null);
                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                const curGroups = parseDeviceGroups(
                                                                  resolveDeviceGroupsRaw(dev, histRows)
                                                                );
                                                                if (
                                                                  curGroups.length > 0 &&
                                                                  !curGroups.some((g) => g.id === selectedAddGroupId)
                                                                ) {
                                                                  setSelectedAddGroupId(curGroups[0].id);
                                                                } else if (curGroups.length === 0) {
                                                                  setSelectedAddGroupId('');
                                                                }
                                                                setAddColMenu((prev) =>
                                                                  prev && prev.projectName === group.project_name
                                                                    ? null
                                                                    : {
                                                                      projectName: group.project_name,
                                                                      groupDevKeys,
                                                                      devices: group.devices,
                                                                      currentCols: mCols,
                                                                      top: rect.bottom + 6,
                                                                      left: Math.max(
                                                                        12,
                                                                        Math.min(
                                                                          rect.left,
                                                                          typeof window !== 'undefined'
                                                                            ? window.innerWidth - 250
                                                                            : rect.left
                                                                        )
                                                                      )
                                                                    }
                                                                );
                                                              }}
                                                              style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                minWidth: '32px',
                                                                padding: '4px 10px',
                                                                borderRadius: '6px',
                                                                border: '1px solid #1D58BB',
                                                                backgroundColor: '#ffffff',
                                                                color: '#1D58BB',
                                                                fontSize: '0.9rem',
                                                                lineHeight: 1.1,
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap'
                                                              }}
                                                              title="Chọn thêm cột Đo lường hoặc Điều khiển"
                                                            >
                                                              <span>+</span>
                                                            </button>
                                                          </td>

                                                          {/* Cột Xoá thiết bị */}
                                                          <td
                                                            style={{
                                                              backgroundColor: '#ffffff',
                                                              verticalAlign: 'middle',
                                                              borderBottom: devCellBorderBottom,
                                                              borderLeft: '1px solid #e2e8f0',
                                                              padding: '6px 4px',
                                                              textAlign: 'center',
                                                              width: '88px',
                                                              minWidth: '88px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            <button
                                                              type="button"
                                                              disabled={mCols.length === 0}
                                                              onClick={(e) => {
                                                                e.stopPropagation();
                                                                setDeleteColModal({
                                                                  devKey: primaryDevKey,
                                                                  groupDevKeys,
                                                                  devices: group.devices,
                                                                  deviceName:
                                                                    group.devices[0]?.device_name ||
                                                                    group.devices[0]?.device_code ||
                                                                    group.project_name,
                                                                  columns: mCols,
                                                                  selected: []
                                                                });
                                                              }}
                                                              style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                minWidth: '32px',
                                                                padding: '4px 10px',
                                                                borderRadius: '6px',
                                                                border: '1px solid #dc2626',
                                                                backgroundColor: '#dc2626',
                                                                color: '#ffffff',
                                                                opacity: mCols.length === 0 ? 0.5 : 1,
                                                                fontSize: '0.9rem',
                                                                lineHeight: 1.1,
                                                                fontWeight: 700,
                                                                cursor: mCols.length === 0 ? 'not-allowed' : 'pointer',
                                                                whiteSpace: 'nowrap'
                                                              }}
                                                              title="Mở bảng chọn các cột m muốn xoá"
                                                            >
                                                              <span>-</span>
                                                            </button>
                                                          </td>
                                                        </tr>
                                                      );
                                                    })
                                                  )}
                                                </tbody>
                                              </table>
                                            </div>

                                            {/* HÀNG DƯỚI: Tách mỗi nhóm là một bảng riêng (tối đa 9.5 cột ngang & 10 hàng dọc mỗi bảng) */}
                                            <div
                                              style={{
                                                width: '100%',
                                                padding: '10px',
                                                backgroundColor: '#f8fafc',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '12px',
                                                boxSizing: 'border-box'
                                              }}
                                            >
                                              {bottomHeaderGroups.map((grp) => {
                                                const grpColCount = Math.max(grp.cols.length, 1);
                                                const hasGrpHorizontalScroll = grpColCount > 9;
                                                const grpTableWidth = hasGrpHorizontalScroll
                                                  ? `calc(126px + (100% - 126px) * ${(grpColCount / 9.5).toFixed(4)})`
                                                  : '100%';

                                                return (
                                                  <div
                                                    key={grp.id}
                                                    style={{
                                                      width: '100%',
                                                      maxHeight: hasBottomVerticalScroll ? '522px' : undefined,
                                                      overflowX: hasGrpHorizontalScroll ? 'auto' : 'hidden',
                                                      overflowY: hasBottomVerticalScroll ? 'auto' : 'hidden',
                                                      backgroundColor: '#ffffff',
                                                      border: '1px solid #bfdbfe',
                                                      borderRadius: '8px',
                                                      boxSizing: 'border-box'
                                                    }}
                                                  >
                                                    <table
                                                      style={{
                                                        width: grpTableWidth,
                                                        minWidth: hasGrpHorizontalScroll
                                                          ? `${126 + grpColCount * 72}px`
                                                          : undefined,
                                                        tableLayout: 'fixed',
                                                        borderCollapse: 'separate',
                                                        borderSpacing: 0,
                                                        fontSize: '0.82rem',
                                                        textAlign: 'left'
                                                      }}
                                                    >
                                                      <thead>
                                                        {/* Hàng 1: Tên Nhóm */}
                                                        <tr
                                                          style={{
                                                            height: '36px',
                                                            backgroundColor: '#dbeafe',
                                                            color: '#1e3a8a',
                                                            fontWeight: 700,
                                                            fontSize: '0.73rem',
                                                            letterSpacing: '0.3px'
                                                          }}
                                                        >
                                                          <th
                                                            rowSpan={2}
                                                            style={{
                                                              position: 'sticky',
                                                              top: 0,
                                                              left: '0px',
                                                              zIndex: 5,
                                                              backgroundColor: '#eff6ff',
                                                              color: '#1e40af',
                                                              textTransform: 'uppercase',
                                                              borderBottom: '1px solid #dbeafe',
                                                              borderRight: '1px solid #93c5fd',
                                                              padding: '0 6px',
                                                              textAlign: 'center',
                                                              width: '126px',
                                                              minWidth: '126px',
                                                              whiteSpace: 'nowrap',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            Cập nhật lúc
                                                          </th>
                                                          <th
                                                            colSpan={grp.cols.length}
                                                            title={grp.name}
                                                            style={{
                                                              position: 'sticky',
                                                              top: 0,
                                                              zIndex: 3,
                                                              backgroundColor: '#dbeafe',
                                                              color: '#1e3a8a',
                                                              borderBottom: '1px solid #bfdbfe',
                                                              padding: '0 10px',
                                                              textAlign: 'center',
                                                              fontWeight: 700,
                                                              fontSize: '0.76rem',
                                                              whiteSpace: 'nowrap',
                                                              overflow: 'hidden',
                                                              textOverflow: 'ellipsis',
                                                              boxSizing: 'border-box'
                                                            }}
                                                          >
                                                            {grp.name}
                                                          </th>
                                                        </tr>

                                                        {/* Hàng 2: Tên các cột trong nhóm */}
                                                        <tr
                                                          style={{
                                                            height: '44px',
                                                            backgroundColor: '#eff6ff',
                                                            color: '#1e40af',
                                                            fontWeight: 700,
                                                            fontSize: '0.73rem',
                                                            letterSpacing: '0.3px'
                                                          }}
                                                        >
                                                          {grp.cols.map((colKey, cIdx) => {
                                                            const lk = colKey ? colKey.toLowerCase() : '';
                                                            const colLabel = lk ? channelLabelMap[lk] || '' : '';
                                                            const colUnit = lk ? channelUnitMap[lk] || '' : '';
                                                            const colIconDef = lk ? getDeviceIconById(channelIconMap[lk]) : null;
                                                            const ColIcon = colIconDef?.Icon;
                                                            const colIconColor = lk ? channelColorMap[lk] || '#1D58BB' : '#1D58BB';
                                                            const headerSubLabel = colLabel
                                                              ? colUnit
                                                                ? `${colLabel} (${colUnit})`
                                                                : colLabel
                                                              : colUnit
                                                                ? `(${colUnit})`
                                                                : '';
                                                            return (
                                                              <th
                                                                key={`${grp.id}-${colKey || `empty-${cIdx}`}`}
                                                                title={colKey ? (headerSubLabel ? `${colKey} - ${headerSubLabel}` : colKey) : undefined}
                                                                style={{
                                                                  position: 'sticky',
                                                                  top: '36px',
                                                                  zIndex: 2,
                                                                  backgroundColor: '#eff6ff',
                                                                  borderBottom: '1px solid #dbeafe',
                                                                  borderRight:
                                                                    cIdx < grp.cols.length - 1
                                                                      ? '1px solid #dbeafe'
                                                                      : 'none',
                                                                  padding: '4px 6px',
                                                                  textAlign: 'center',
                                                                  color: colKey ? '#1D58BB' : '#94a3b8',
                                                                  textTransform: 'none',
                                                                  minWidth: hasGrpHorizontalScroll ? '72px' : 0,
                                                                  whiteSpace: 'nowrap',
                                                                  overflow: 'hidden',
                                                                  textOverflow: 'ellipsis',
                                                                  boxSizing: 'border-box'
                                                                }}
                                                              >
                                                                {colKey ? (
                                                                  <div
                                                                    style={{
                                                                      display: 'flex',
                                                                      flexDirection: 'column',
                                                                      alignItems: 'center',
                                                                      justifyContent: 'center',
                                                                      lineHeight: 1.2,
                                                                      gap: '2px'
                                                                    }}
                                                                  >
                                                                    <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.76rem' }}>
                                                                      {colKey}
                                                                    </span>
                                                                    {(ColIcon || headerSubLabel) && (
                                                                      <div
                                                                        style={{
                                                                          display: 'inline-flex',
                                                                          alignItems: 'center',
                                                                          justifyContent: 'center',
                                                                          gap: '3px',
                                                                          maxWidth: '100%'
                                                                        }}
                                                                      >
                                                                        {ColIcon && (
                                                                          <ColIcon
                                                                            size={12}
                                                                            style={{ color: colIconColor, flexShrink: 0 }}
                                                                          />
                                                                        )}
                                                                        {headerSubLabel && (
                                                                          <span
                                                                            style={{
                                                                              fontSize: '0.66rem',
                                                                              fontWeight: 600,
                                                                              color: '#475569',
                                                                              maxWidth: '100%',
                                                                              overflow: 'hidden',
                                                                              textOverflow: 'ellipsis',
                                                                              whiteSpace: 'nowrap'
                                                                            }}
                                                                          >
                                                                            {headerSubLabel}
                                                                          </span>
                                                                        )}
                                                                      </div>
                                                                    )}
                                                                  </div>
                                                                ) : (
                                                                  '--'
                                                                )}
                                                              </th>
                                                            );
                                                          })}
                                                        </tr>
                                                      </thead>
                                                      <tbody>
                                                        {group.devices.length === 0 ? (
                                                          <tr>
                                                            <td
                                                              colSpan={grpColCount + 1}
                                                              style={{ height: '44px', padding: '0 8px', textAlign: 'center', color: '#94a3b8' }}
                                                            >
                                                              --
                                                            </td>
                                                          </tr>
                                                        ) : (
                                                          group.devices.map((dev, devIdx) => {
                                                            const devKey = dev.device_code || String(dev.device_id);
                                                            const rawHistRows =
                                                              deviceRowsMap[devKey] && deviceRowsMap[devKey].length > 0
                                                                ? deviceRowsMap[devKey]
                                                                : [dev];
                                                            const combinedRows = rawHistRows.some(
                                                              (r) => r.recorded_at === dev.recorded_at
                                                            )
                                                              ? rawHistRows
                                                              : [dev, ...rawHistRows];
                                                            const histRows = sortRowsNewestFirst(combinedRows);
                                                            const isLastDev = devIdx === group.devices.length - 1;

                                                            return histRows.map((mRow, rIdx) => {
                                                              const mVals = extractMValues(mRow);
                                                              const isLastHistRow = rIdx === histRows.length - 1;
                                                              const cellBorderBottom =
                                                                isLastDev && isLastHistRow
                                                                  ? 'none'
                                                                  : isLastHistRow
                                                                    ? '1px solid #e2e8f0'
                                                                    : '1px solid #f1f5f9';

                                                              return (
                                                                <tr
                                                                  key={
                                                                    mRow.id
                                                                      ? `m-row-${grp.id}-${dev.device_id}-${mRow.id}`
                                                                      : `m-row-${grp.id}-${dev.device_id}-${rIdx}-${mRow.recorded_at}`
                                                                  }
                                                                  style={{
                                                                    height: '44px',
                                                                    color: '#000000',
                                                                    verticalAlign: 'middle'
                                                                  }}
                                                                >
                                                                  {/* Cập nhật lúc */}
                                                                  <td
                                                                    style={{
                                                                      position: 'sticky',
                                                                      left: '0px',
                                                                      zIndex: 3,
                                                                      backgroundColor: '#ffffff',
                                                                      borderBottom: cellBorderBottom,
                                                                      borderRight: '1px solid #e2e8f0',
                                                                      padding: '4px 6px',
                                                                      textAlign: 'center',
                                                                      color: '#000000',
                                                                      fontFamily: 'monospace',
                                                                      fontSize: '0.74rem',
                                                                      whiteSpace: 'nowrap',
                                                                      width: '126px',
                                                                      minWidth: '126px',
                                                                      boxSizing: 'border-box'
                                                                    }}
                                                                  >
                                                                    {(() => {
                                                                      const rawTime = String(mRow.recorded_at || '').trim();
                                                                      if (!rawTime || rawTime === '--') return '--';
                                                                      const normalizedTime = rawTime
                                                                        .replace('T', ' ')
                                                                        .replace(/\.\d+Z?$/, '');
                                                                      const [datePart, timePart] = normalizedTime.split(/\s+/);
                                                                      return (
                                                                        <div
                                                                          style={{
                                                                            display: 'flex',
                                                                            flexDirection: 'column',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            lineHeight: 1.25,
                                                                            gap: '2px'
                                                                          }}
                                                                        >
                                                                          <span>{datePart || '--'}</span>
                                                                          {timePart && <span>{timePart}</span>}
                                                                        </div>
                                                                      );
                                                                    })()}
                                                                  </td>

                                                                  {/* Các cột m thuộc nhóm này */}
                                                                  {grp.cols.map((mKey, cIdx) => {
                                                                    const val = mKey ? mVals[mKey] : undefined;
                                                                    const hasVal =
                                                                      val !== undefined && val !== null && val !== '';
                                                                    const colUnit = mKey ? channelUnitMap[mKey] || '' : '';
                                                                    return (
                                                                      <td
                                                                        key={`${grp.id}-${mKey || `empty-${cIdx}`}`}
                                                                        style={{
                                                                          padding: '6px 8px',
                                                                          textAlign: 'center',
                                                                          borderBottom: cellBorderBottom,
                                                                          borderRight:
                                                                            cIdx < grp.cols.length - 1
                                                                              ? '1px solid #e2e8f0'
                                                                              : 'none',
                                                                          fontWeight: hasVal ? 700 : 400,
                                                                          color: mKey ? '#000000' : '#94a3b8',
                                                                          fontFamily: 'monospace',
                                                                          minWidth: hasGrpHorizontalScroll ? '72px' : 0,
                                                                          whiteSpace: 'nowrap',
                                                                          overflow: 'hidden',
                                                                          textOverflow: 'ellipsis',
                                                                          boxSizing: 'border-box'
                                                                        }}
                                                                      >
                                                                        {hasVal ? (colUnit ? `${String(val)} ${colUnit}` : String(val)) : '--'}
                                                                      </td>
                                                                    );
                                                                  })}
                                                                </tr>
                                                              );
                                                            });
                                                          })
                                                        )}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table footer info */}
              <div
                style={{
                  padding: '12px 18px',
                  backgroundColor: '#f8fafc',
                  borderTop: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.8rem',
                  color: '#64748b'
                }}
              >
                <div>
                  Tổng cộng: <strong>{projectGroups.length}</strong> Dự án
                </div>
                <div>
                  <strong>Mỗi hàng là một Dự án • Click để mở rộng để xem chi tiết thiết bị</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KHUNG NHẬP TÊN NHÓM & TẠO NHÓM KHI NHẤN + THÊM NHÓM */}
      {addGroupMenu && (
        <>
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9998
            }}
            onClick={() => setAddGroupMenu(null)}
          />
          <div
            style={{
              position: 'fixed',
              top: `${addGroupMenu.top}px`,
              left: `${addGroupMenu.left}px`,
              zIndex: 9999,
              backgroundColor: '#ffffff',
              borderRadius: '10px',
              border: '1px solid #bfdbfe',
              boxShadow: '0 12px 28px rgba(15, 23, 42, 0.18)',
              padding: '10px',
              width: '272px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const firstDev = addGroupMenu.devices[0];
              const firstKey = firstDev ? firstDev.device_code || String(firstDev.device_id) : '';
              const firstRows = firstKey && deviceRowsMap[firstKey] ? deviceRowsMap[firstKey] : firstDev ? [firstDev] : [];
              const existingGroups = firstDev ? parseDeviceGroups(resolveDeviceGroupsRaw(firstDev, firstRows)) : [];

              return (
                <>
                  <div
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#1e3a8a',
                      paddingBottom: '4px',
                      borderBottom: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>Tạo nhóm thiết bị</span>
                    <button
                      type="button"
                      onClick={() => setAddGroupMenu(null)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#64748b',
                        cursor: 'pointer',
                        padding: '0 2px',
                        display: 'inline-flex',
                        alignItems: 'center'
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      autoFocus
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (savingGroup || !newGroupName.trim()) return;
                          setConfirmActionModal({
                            message: 'Bạn chắc chắn chưa ?',
                            onConfirm: () => handleCreateDeviceGroup()
                          });
                        }
                      }}
                      placeholder="Nhập tên nhóm..."
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.78rem',
                        color: '#0f172a',
                        outline: 'none'
                      }}
                    />
                    <button
                      type="button"
                      disabled={savingGroup || !newGroupName.trim()}
                      onClick={() => {
                        if (savingGroup || !newGroupName.trim()) return;
                        setConfirmActionModal({
                          message: 'Bạn chắc chắn chưa ?',
                          onConfirm: () => handleCreateDeviceGroup()
                        });
                      }}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#1D58BB',
                        color: '#ffffff',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: savingGroup || !newGroupName.trim() ? 'not-allowed' : 'pointer',
                        opacity: savingGroup || !newGroupName.trim() ? 0.6 : 1,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {savingGroup ? '...' : 'Tạo nhóm'}
                    </button>
                  </div>
                  {existingGroups.length > 0 && (
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        paddingTop: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        maxHeight: '150px',
                        overflowY: 'auto'
                      }}
                    >
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b' }}>
                        Nhóm đã tạo ({existingGroups.length}):
                      </div>
                      {existingGroups.map((grp) => (
                        <div
                          key={grp.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                            padding: '4px 6px',
                            borderRadius: '6px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            fontSize: '0.73rem'
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 600,
                              color: '#0f172a',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              flex: 1
                            }}
                            title={grp.name}
                          >
                            {grp.name}
                          </span>
                          <span
                            style={{
                              fontSize: '0.66rem',
                              color: '#1D58BB',
                              backgroundColor: '#eff6ff',
                              padding: '1px 5px',
                              borderRadius: '10px',
                              fontWeight: 700,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {grp.channels.length} TB
                          </span>
                          <button
                            type="button"
                            disabled={savingGroup}
                            onClick={() => handleDeleteDeviceGroup(grp.id)}
                            title={`Xoá nhóm ${grp.name}`}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#dc2626',
                              cursor: 'pointer',
                              padding: '0 2px',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </>
      )}

      {/* KHUNG CHỌN LOẠI THIẾT BỊ & NHÓM KHI NHẤN + THÊM THIẾT BỊ */}
      {addColMenu && (
        <>
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9998
            }}
            onClick={() => {
              setAddColMenu(null);
              setAddColUnitPicker(null);
              setAddColIconPicker(null);
            }}
          />
          {(() => {
            let maxNum = 0;
            addColMenu.currentCols.forEach((c) => {
              const n = parseInt(c.replace(/^m/i, ''), 10) || 0;
              if (n > maxNum) maxNum = n;
            });
            const nextCol = `m${maxNum + 1}`;
            const nextFeedbackCol = `m${maxNum + 2}`;
            const firstDev = addColMenu.devices[0];
            const firstKey = firstDev ? firstDev.device_code || String(firstDev.device_id) : '';
            const firstRows = firstKey && deviceRowsMap[firstKey] ? deviceRowsMap[firstKey] : firstDev ? [firstDev] : [];
            const availableGroups = firstDev ? parseDeviceGroups(resolveDeviceGroupsRaw(firstDev, firstRows)) : [];

            const meterUnitOptions: { label: string; value: string }[] = [
              { label: 'A', value: 'A' },
              { label: 'mA', value: 'mA' },
              { label: 'W', value: 'W' },
              { label: 'kW', value: 'kW' },
              { label: 'V', value: 'V' },
              { label: 'mV', value: 'mV' },
              { label: 'Wh', value: 'Wh' },
              { label: 'kWh', value: 'kWh' },
              { label: 'mm3', value: 'mm3' },
              { label: 'cm3', value: 'cm3' },
              { label: 'dm3', value: 'dm3' },
              { label: 'lít', value: 'lít' },
              { label: 'bar', value: 'bar' },
              { label: 'Pa', value: 'Pa' },
              { label: 'psi', value: 'psi' },
              { label: 'độ C', value: '°C' },
              { label: '%', value: '%' },
              { label: 'giây', value: 'giây' },
              { label: 'phút', value: 'phút' },
              { label: 'giờ', value: 'giờ' }
            ];
            const setupUnitOptions: { label: string; value: string }[] = [
              { label: 'độ C', value: '°C' }
            ];
            const activeUnitOptions = addColUnitPicker === 'setup' ? setupUnitOptions : meterUnitOptions;
            const unitPanelWidth =
              addColUnitPicker === 'setup'
                ? 140
                : addColUnitPicker === 'control' || addColUnitPicker === 'timer'
                  ? 210
                  : 228;
            const canPlaceRight =
              typeof window === 'undefined' || addColMenu.left + 232 + 8 + unitPanelWidth <= window.innerWidth - 12;
            const unitPanelLeft = canPlaceRight
              ? addColMenu.left + 232 + 8
              : Math.max(12, addColMenu.left - unitPanelWidth - 8);

            const iconPanelWidth = 196;
            const iconPanelLeft = (() => {
              if (!addColIconPicker) return unitPanelLeft;
              const winW = typeof window === 'undefined' ? 1440 : window.innerWidth;
              if (addColIconPicker.colType === 'alarm' || !addColUnitPicker) {
                const rightPos = addColMenu.left + 232 + 8;
                if (rightPos + iconPanelWidth <= winW - 12) return rightPos;
                return Math.max(12, addColMenu.left - iconPanelWidth - 8);
              }
              const rightOfUnit = unitPanelLeft + unitPanelWidth + 8;
              if (rightOfUnit + iconPanelWidth <= winW - 12) return rightOfUnit;
              const leftOfUnit = unitPanelLeft - iconPanelWidth - 8;
              if (leftOfUnit >= 12 && (leftOfUnit + iconPanelWidth <= addColMenu.left || leftOfUnit >= addColMenu.left + 232)) {
                return leftOfUnit;
              }
              const leftOfMenu = addColMenu.left - iconPanelWidth - 8;
              if (leftOfMenu >= 12) return leftOfMenu;
              return Math.max(12, winW - iconPanelWidth - 12);
            })();

            const iconTheme =
              addColIconPicker?.colType === 'setup'
                ? { title: 'Chọn icon Dải nhiệt độ', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0', hoverBg: '#d1fae5' }
                : addColIconPicker?.colType === 'control'
                  ? { title: 'Chọn icon Công tắc', color: '#b45309', bg: '#fffbeb', border: '#fde68a', hoverBg: '#fef3c7' }
                  : addColIconPicker?.colType === 'timer'
                    ? { title: 'Chọn icon Hẹn giờ', color: '#7c3aed', bg: '#faf5ff', border: '#ddd6fe', hoverBg: '#f3e8ff' }
                    : addColIconPicker?.colType === 'alarm'
                      ? { title: 'Chọn icon Cảnh báo', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', hoverBg: '#fee2e2' }
                      : { title: 'Chọn icon Đo lường', color: '#1D58BB', bg: '#eff6ff', border: '#bfdbfe', hoverBg: '#dbeafe' };

            return (
              <>
                <div
                  style={{
                    position: 'fixed',
                    top: `${addColMenu.top}px`,
                    left: `${addColMenu.left}px`,
                    zIndex: 9999,
                    backgroundColor: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #bfdbfe',
                    boxShadow: '0 12px 28px rgba(15, 23, 42, 0.18)',
                    padding: '8px',
                    width: '232px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      color: '#64748b',
                      padding: '2px 4px',
                      borderBottom: '1px solid #f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>Chọn loại thiết bị</span>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        color: '#1D58BB',
                        backgroundColor: '#eff6ff',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        border: '1px solid #bfdbfe'
                      }}
                    >
                      {nextCol}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                      padding: '2px 2px 4px 2px',
                      borderBottom: '1px solid #f1f5f9'
                    }}
                  >
                    <label style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>
                      Thuộc nhóm:
                    </label>
                    <select
                      value={selectedAddGroupId}
                      onChange={(e) => setSelectedAddGroupId(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '5px 7px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        color: '#0f172a',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <option value="">-- Chưa phân nhóm --</option>
                      {availableGroups.map((grp) => (
                        <option key={grp.id} value={grp.id}>
                          {grp.name} ({grp.channels.length} TB)
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAddColIconPicker(null);
                      setAddColUnitPicker((prev) => (prev === 'meter' ? null : 'meter'));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border:
                        addColUnitPicker === 'meter'
                          ? '2px solid #1D58BB'
                          : '1px solid #bfdbfe',
                      backgroundColor:
                        addColUnitPicker === 'meter' ? '#dbeafe' : '#eff6ff',
                      color: '#1D58BB',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>Đo lường</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>+{nextCol}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddColIconPicker(null);
                      setAddColUnitPicker((prev) => (prev === 'control' ? null : 'control'));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border:
                        addColUnitPicker === 'control'
                          ? '2px solid #d97706'
                          : '1px solid #fde68a',
                      backgroundColor:
                        addColUnitPicker === 'control' ? '#fef3c7' : '#fffbeb',
                      color: '#d97706',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>Công tắc</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>+{nextCol}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddColIconPicker(null);
                      setAddColUnitPicker((prev) => (prev === 'setup' ? null : 'setup'));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border:
                        addColUnitPicker === 'setup'
                          ? '2px solid #059669'
                          : '1px solid #a7f3d0',
                      backgroundColor:
                        addColUnitPicker === 'setup' ? '#d1fae5' : '#ecfdf5',
                      color: '#059669',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>Dải nhiệt độ</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>+{nextCol}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddColIconPicker(null);
                      setAddColUnitPicker((prev) => (prev === 'timer' ? null : 'timer'));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border:
                        addColUnitPicker === 'timer'
                          ? '2px solid #7c3aed'
                          : '1px solid #ddd6fe',
                      backgroundColor:
                        addColUnitPicker === 'timer' ? '#f3e8ff' : '#faf5ff',
                      color: '#7c3aed',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>Hẹn giờ</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>+{nextCol}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddColUnitPicker(null);
                      setAddColIconPicker((prev) =>
                        prev?.colType === 'alarm' ? null : { colType: 'alarm' }
                      );
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border:
                        addColIconPicker?.colType === 'alarm'
                          ? '2px solid #dc2626'
                          : '1px solid #fecaca',
                      backgroundColor:
                        addColIconPicker?.colType === 'alarm' ? '#fee2e2' : '#fef2f2',
                      color: '#dc2626',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span>Cảnh báo</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>+{nextCol}</span>
                  </button>
                </div>

                {/* BẢNG PHỤ BÊN CẠNH KHI NHẤN ĐO LƯỜNG / CÔNG TẮC / DẢI NHIỆT ĐỘ / HẸN GIỜ */}
                {addColUnitPicker && (
                  <div
                    style={{
                      position: 'fixed',
                      top: `${addColMenu.top}px`,
                      left: `${unitPanelLeft}px`,
                      zIndex: 10000,
                      backgroundColor: '#ffffff',
                      borderRadius: '10px',
                      border:
                        addColUnitPicker === 'setup'
                          ? '1px solid #a7f3d0'
                          : addColUnitPicker === 'control'
                            ? '1px solid #fde68a'
                            : addColUnitPicker === 'timer'
                              ? '1px solid #ddd6fe'
                              : '1px solid #bfdbfe',
                      boxShadow: '0 12px 28px rgba(15, 23, 42, 0.2)',
                      padding: '8px',
                      width: `${unitPanelWidth}px`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color:
                          addColUnitPicker === 'setup'
                            ? '#047857'
                            : addColUnitPicker === 'control'
                              ? '#b45309'
                              : addColUnitPicker === 'timer'
                                ? '#7c3aed'
                                : '#1D58BB',
                        padding: '2px 4px',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span>
                        {addColUnitPicker === 'setup'
                          ? 'Đơn vị nhiệt độ'
                          : addColUnitPicker === 'control'
                            ? 'Chế độ công tắc'
                            : addColUnitPicker === 'timer'
                              ? 'Chế độ hẹn giờ'
                              : 'Chọn đơn vị đo'}
                      </span>
                      <span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                        {nextCol}
                      </span>
                    </div>
                    {addColUnitPicker === 'control' || addColUnitPicker === 'timer' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setAddColIconPicker({
                              colType: addColUnitPicker,
                              withFeedback: false
                            })
                          }
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '7px',
                            border:
                              addColIconPicker?.colType === addColUnitPicker &&
                              addColIconPicker?.withFeedback === false
                                ? `2px solid ${addColUnitPicker === 'timer' ? '#7c3aed' : '#b45309'}`
                                : addColUnitPicker === 'timer'
                                  ? '1px solid #ddd6fe'
                                  : '1px solid #fde68a',
                            backgroundColor:
                              addColUnitPicker === 'timer' ? '#faf5ff' : '#fffbeb',
                            color: addColUnitPicker === 'timer' ? '#7c3aed' : '#b45309',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <span>Không phản hồi</span>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                            +{nextCol}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAddColIconPicker({
                              colType: addColUnitPicker,
                              withFeedback: true
                            })
                          }
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '7px',
                            border:
                              addColIconPicker?.colType === addColUnitPicker &&
                              addColIconPicker?.withFeedback === true
                                ? '2px solid #0f766e'
                                : '1px solid #99f6e4',
                            backgroundColor: '#f0fdfa',
                            color: '#0f766e',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <span>Có phản hồi</span>
                          <span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                            +{nextCol}, +{nextFeedbackCol}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns:
                            addColUnitPicker === 'setup' ? '1fr' : 'repeat(3, 1fr)',
                          gap: '5px'
                        }}
                      >
                        {activeUnitOptions.map((opt) => {
                          const isSelectedOpt =
                            addColIconPicker?.colType === addColUnitPicker &&
                            addColIconPicker?.selectedUnit === opt.value;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() =>
                                setAddColIconPicker({
                                  colType: addColUnitPicker,
                                  selectedUnit: opt.value
                                })
                              }
                              style={{
                                padding: '6px 4px',
                                borderRadius: '6px',
                                border: isSelectedOpt
                                  ? `2px solid ${addColUnitPicker === 'setup' ? '#047857' : '#1D58BB'}`
                                  : addColUnitPicker === 'setup'
                                    ? '1px solid #a7f3d0'
                                    : '1px solid #bfdbfe',
                                backgroundColor: isSelectedOpt
                                  ? addColUnitPicker === 'setup'
                                    ? '#d1fae5'
                                    : '#dbeafe'
                                  : addColUnitPicker === 'setup'
                                    ? '#ecfdf5'
                                    : '#eff6ff',
                                color: addColUnitPicker === 'setup' ? '#047857' : '#1D58BB',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                textAlign: 'center',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* BẢNG CHỌN ICON CHO TỪNG LOẠI THIẾT BỊ */}
                {addColIconPicker && (
                  <div
                    style={{
                      position: 'fixed',
                      top: `${addColMenu.top}px`,
                      left: `${iconPanelLeft}px`,
                      zIndex: 10001,
                      backgroundColor: '#ffffff',
                      borderRadius: '10px',
                      border: `1px solid ${iconTheme.border}`,
                      boxShadow: '0 14px 32px rgba(15, 23, 42, 0.24)',
                      padding: '8px',
                      width: `${iconPanelWidth}px`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: iconTheme.color,
                        padding: '2px 4px',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px'
                      }}
                    >
                      <span>{iconTheme.title}</span>
                      <span style={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                        {addColIconPicker.withFeedback ? `${nextCol}, ${nextFeedbackCol}` : nextCol}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: '6px',
                        maxHeight: '260px',
                        overflowY: 'auto'
                      }}
                    >
                      {getDeviceIconsByCategory(addColIconPicker.colType).map((iconDef) => {
                        const IconComp = iconDef.Icon;
                        return (
                          <button
                            key={iconDef.id}
                            type="button"
                            aria-label={iconDef.label}
                            onClick={() =>
                              handleSelectAddColumnType(
                                addColIconPicker.colType,
                                addColIconPicker.selectedUnit,
                                Boolean(addColIconPicker.withFeedback),
                                iconDef.id
                              )
                            }
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              height: '38px',
                              padding: '6px',
                              borderRadius: '7px',
                              border: `1px solid ${iconTheme.border}`,
                              backgroundColor: iconTheme.bg,
                              color: iconTheme.color,
                              cursor: 'pointer'
                            }}
                            title={iconDef.label}
                          >
                            <IconComp size={18} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}

      {/* DROPDOWN LIST CHI TIẾT CÁC KÊNH GHI CHÚ (Đo lường / Công tắc / Dải nhiệt độ) */}
      {noteDropdownMenu && (
        <>
          <div
            onClick={() => setNoteDropdownMenu(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9997,
              backgroundColor: 'transparent'
            }}
          />
          <div
            style={{
              position: 'fixed',
              top: `${noteDropdownMenu.top}px`,
              left: `${noteDropdownMenu.left}px`,
              width: `${noteDropdownMenu.width}px`,
              zIndex: 9998,
              backgroundColor: '#ffffff',
              borderRadius: '10px',
              border: '1px solid #bfdbfe',
              boxShadow: '0 12px 28px rgba(15, 23, 42, 0.18)',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: '#eff6ff',
                borderBottom: '1px solid #dbeafe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                fontSize: '0.74rem',
                fontWeight: 700,
                color: '#1e3a8a'
              }}
            >
              <span>Danh sách kênh ({noteDropdownMenu.entries.length} kênh)</span>
              <span style={{ fontFamily: 'monospace', fontSize: '0.7rem', color: '#475569' }}>
                {noteDropdownMenu.device_code}
              </span>
            </div>
            <div
              style={{
                maxHeight: '230px',
                overflowY: 'auto',
                padding: '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}
            >
              {noteDropdownMenu.entries.map((entry) => (
                <div
                  key={entry.mKey}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '5px 8px',
                    borderRadius: '6px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    fontSize: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <span
                      style={{
                        minWidth: '76px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        border: `1px solid ${entry.border}`,
                        backgroundColor: entry.bg,
                        color: entry.color,
                        fontWeight: 700,
                        fontSize: '0.67rem',
                        textAlign: 'center',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {entry.typeLabel}
                    </span>
                    {entry.groupName && (
                      <span
                        style={{
                          padding: '1px 6px',
                          borderRadius: '4px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                          fontWeight: 600,
                          fontSize: '0.65rem',
                          whiteSpace: 'nowrap',
                          maxWidth: '96px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                        title={`Nhóm: ${entry.groupName}`}
                      >
                        {entry.groupName}
                      </span>
                    )}
                    <span
                      style={{
                        minWidth: '30px',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: '#0f172a',
                        fontSize: '0.75rem'
                      }}
                    >
                      {entry.mKey}
                    </span>
                  </div>
                  <span
                    style={{
                      fontWeight: entry.label ? 600 : 400,
                      fontStyle: entry.label ? 'normal' : 'italic',
                      color: entry.label ? '#0f172a' : '#94a3b8',
                      fontSize: '0.74rem',
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {entry.label || 'Chưa gắn tên'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* BẢNG CHỌN CÁC NHÓM MUỐN XOÁ */}
      {deleteGroupModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setDeleteGroupModal(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '460px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '16px 20px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  Chọn Nhóm Muốn Xoá
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteGroupModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '16px 20px', maxHeight: '340px', overflowY: 'auto' }}>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1', color: '#334155', fontWeight: 700 }}>
                      <th style={{ padding: '10px 14px', width: '48px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={
                            deleteGroupModal.groups.length > 0 &&
                            deleteGroupModal.selected.length === deleteGroupModal.groups.length
                          }
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDeleteGroupModal((prev) =>
                              prev
                                ? {
                                  ...prev,
                                  selected: checked ? prev.groups.map((g) => g.id) : []
                                }
                                : null
                            );
                          }}
                          style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                          title="Chọn tất cả các nhóm"
                        />
                      </th>
                      <th style={{ padding: '10px 10px', width: '54px', textAlign: 'center' }}>STT</th>
                      <th style={{ padding: '10px 12px' }}>Tên nhóm</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center', width: '90px' }}>Thiết bị</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deleteGroupModal.groups.map((grp, idx) => {
                      const isSelected = deleteGroupModal.selected.includes(grp.id);
                      return (
                        <tr
                          key={grp.id}
                          onClick={() => {
                            setDeleteGroupModal((prev) => {
                              if (!prev) return null;
                              const exists = prev.selected.includes(grp.id);
                              return {
                                ...prev,
                                selected: exists
                                  ? prev.selected.filter((id) => id !== grp.id)
                                  : [...prev.selected, grp.id]
                              };
                            });
                          }}
                          style={{
                            borderBottom: idx < deleteGroupModal.groups.length - 1 ? '1px solid #e2e8f0' : 'none',
                            backgroundColor: isSelected ? '#fef2f2' : '#ffffff',
                            cursor: 'pointer',
                            transition: 'background-color 0.12s'
                          }}
                        >
                          <td style={{ padding: '10px 14px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                setDeleteGroupModal((prev) => {
                                  if (!prev) return null;
                                  const exists = prev.selected.includes(grp.id);
                                  return {
                                    ...prev,
                                    selected: exists
                                      ? prev.selected.filter((id) => id !== grp.id)
                                      : [...prev.selected, grp.id]
                                  };
                                });
                              }}
                              style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                            />
                          </td>
                          <td style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: isSelected ? '#dc2626' : '#1D58BB', fontSize: '0.86rem' }}>
                            {grp.name}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#475569', fontSize: '0.78rem', fontWeight: 600 }}>
                            {grp.channels.length} TB
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: '8px', fontSize: '0.74rem', color: '#dc2626', fontWeight: 500 }}>
                Xoá nhóm sẽ xoá đồng thời nhóm và toàn bộ các thiết bị (m) chứa trong nhóm khỏi database
              </div>
            </div>

            <div
              style={{
                padding: '12px 20px',
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Đã chọn: <strong style={{ color: '#dc2626' }}>{deleteGroupModal.selected.length}</strong> nhóm
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setDeleteGroupModal(null)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  disabled={deleteGroupModal.selected.length === 0}
                  onClick={() => {
                    if (deleteGroupModal.selected.length === 0) return;
                    setConfirmActionModal({
                      message: 'Bạn đã chắc chắn chưa ?',
                      onConfirm: () => handleConfirmDeleteGroups()
                    });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: deleteGroupModal.selected.length === 0 ? '#cbd5e1' : '#dc2626',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: deleteGroupModal.selected.length === 0 ? 'not-allowed' : 'pointer'
                  }}
                >
                  <Trash2 size={14} />
                  <span>Xoá ({deleteGroupModal.selected.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BẢNG CHỌN CÁC CỘT M MUỐN XOÁ */}
      {deleteColModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setDeleteColModal(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '440px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden'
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
                justifyContent: 'space-between'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  Chọn Cột Thông Số (m) Muốn Xoá
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteColModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Bảng danh sách các cột m xếp theo hàng */}
            <div style={{ padding: '16px 20px', maxHeight: '340px', overflowY: 'auto' }}>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #cbd5e1', color: '#334155', fontWeight: 700 }}>
                      <th style={{ padding: '10px 14px', width: '50px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={
                            deleteColModal.columns.length > 0 &&
                            deleteColModal.selected.length === deleteColModal.columns.length
                          }
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDeleteColModal((prev) =>
                              prev
                                ? {
                                  ...prev,
                                  selected: checked ? [...prev.columns] : []
                                }
                                : null
                            );
                          }}
                          style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                          title="Chọn tất cả các hàng"
                        />
                      </th>
                      <th style={{ padding: '10px 14px', width: '70px', textAlign: 'center' }}>STT</th>
                      <th style={{ padding: '10px 14px' }}>Cột thông số (m)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deleteColModal.columns.map((colKey, idx) => {
                      const isSelected = deleteColModal.selected.includes(colKey);
                      return (
                        <tr
                          key={colKey}
                          onClick={() => {
                            setDeleteColModal((prev) => {
                              if (!prev) return null;
                              const exists = prev.selected.includes(colKey);
                              return {
                                ...prev,
                                selected: exists
                                  ? prev.selected.filter((c) => c !== colKey)
                                  : [...prev.selected, colKey]
                              };
                            });
                          }}
                          style={{
                            borderBottom: idx < deleteColModal.columns.length - 1 ? '1px solid #e2e8f0' : 'none',
                            backgroundColor: isSelected ? '#fef2f2' : '#ffffff',
                            cursor: 'pointer',
                            transition: 'background-color 0.12s'
                          }}
                        >
                          <td style={{ padding: '10px 14px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                setDeleteColModal((prev) => {
                                  if (!prev) return null;
                                  const exists = prev.selected.includes(colKey);
                                  return {
                                    ...prev,
                                    selected: exists
                                      ? prev.selected.filter((c) => c !== colKey)
                                      : [...prev.selected, colKey]
                                  };
                                });
                              }}
                              style={{ cursor: 'pointer', width: '15px', height: '15px' }}
                            />
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontWeight: 700, color: isSelected ? '#dc2626' : '#1D58BB', fontSize: '0.9rem' }}>
                            Cột {colKey}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer nút Xoá */}
            <div
              style={{
                padding: '12px 20px',
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Đã chọn: <strong style={{ color: '#dc2626' }}>{deleteColModal.selected.length}</strong> cột
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setDeleteColModal(null)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  disabled={deleteColModal.selected.length === 0}
                  onClick={handleConfirmDeleteColumns}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: deleteColModal.selected.length === 0 ? '#cbd5e1' : '#dc2626',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: deleteColModal.selected.length === 0 ? 'not-allowed' : 'pointer'
                  }}
                >
                  <Trash2 size={14} />
                  <span>Xoá ({deleteColModal.selected.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CỬA SỔ HIỂN THỊ NỘI DUNG GHI CHÚ (NOTE) */}
      {viewingNoteModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setViewingNoteModal(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '16px 20px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  Nội Dung Ghi Chú Thiết Bị
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                  Thiết bị: <strong>{viewingNoteModal.device_name}</strong> ({viewingNoteModal.device_code})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingNoteModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px' }}>
              {(() => {
                const modalMap = parseNoteMapping(viewingNoteModal.note);
                const cMap = viewingNoteModal.controlMap || {};
                const sMap = viewingNoteModal.setupMap || {};
                const tMap = viewingNoteModal.timerMap || {};
                const aMap = viewingNoteModal.alarmMap || {};
                const modalCols = viewingNoteModal.mCols && viewingNoteModal.mCols.length > 0
                  ? viewingNoteModal.mCols
                  : Object.keys(modalMap);
                const getModalType = (k: string) => {
                  const lk = k.toLowerCase();
                  if (lk in aMap) return 'Cảnh báo';
                  if (lk in tMap) return 'Hẹn giờ';
                  if (lk in sMap) return 'Dải nhiệt độ';
                  if (lk in cMap) return 'Công tắc';
                  return 'Đo lường';
                };
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {modalCols.length > 0 && (
                      <div style={{ border: '1px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#eff6ff', borderBottom: '1px solid #cbd5e1', color: '#1e40af', fontWeight: 700 }}>
                              <th style={{ padding: '8px 12px', width: '110px' }}>Loại kênh</th>
                              <th style={{ padding: '8px 12px', width: '74px' }}>Cột m</th>
                              <th style={{ padding: '8px 12px' }}>Thông số hiển thị trên App</th>
                            </tr>
                          </thead>
                          <tbody>
                            {modalCols.map((k, idx) => {
                              const val = modalMap[k.toLowerCase()] || modalMap[k] || '';
                              return (
                                <tr key={k} style={{ borderBottom: idx < modalCols.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                                  <td style={{ padding: '8px 12px', fontWeight: 600, color: '#334155' }}>{getModalType(k)}</td>
                                  <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#1D58BB' }}>{k}</td>
                                  <td style={{ padding: '8px 12px', fontWeight: val ? 600 : 400, fontStyle: val ? 'normal' : 'italic', color: val ? '#0f172a' : '#94a3b8' }}>
                                    {val || 'Chưa gắn tên'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {viewingNoteModal.note && (
                      <div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '4px' }}>
                          Dữ liệu JSON lưu cấu hình kênh:
                        </div>
                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#f8fafc',
                            color: '#0f172a',
                            fontFamily: 'monospace',
                            fontSize: '0.8rem',
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            maxHeight: '160px',
                            overflowY: 'auto'
                          }}
                        >
                          {viewingNoteModal.note}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div
              style={{
                padding: '12px 20px',
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '8px'
              }}
            >
              <button
                type="button"
                onClick={() => {
                  const targetId = viewingNoteModal.device_id;
                  const targetNote = viewingNoteModal.note;
                  const tMap = viewingNoteModal.timerMap || {};
                  const aMap = viewingNoteModal.alarmMap || {};
                  const sMap = viewingNoteModal.setupMap || {};
                  const cMap = viewingNoteModal.controlMap || {};
                  const initTypes: Record<string, 'meter' | 'control' | 'setup' | 'timer' | 'alarm'> = {};
                  (viewingNoteModal.mCols || []).forEach((colKey) => {
                    const lk = colKey.toLowerCase();
                    initTypes[lk] = lk in aMap ? 'alarm' : lk in tMap ? 'timer' : lk in sMap ? 'setup' : lk in cMap ? 'control' : 'meter';
                  });
                  const targetDev = telemetryList.find((item) => item.device_id === targetId);
                  const targetDevKey = targetDev ? targetDev.device_code || String(targetDev.device_id) : '';
                  const targetGroups = targetDev
                    ? parseDeviceGroups(resolveDeviceGroupsRaw(targetDev, deviceRowsMap[targetDevKey] || [targetDev]))
                    : [];
                  const firstGroupId = targetGroups[0]?.id || '__ungrouped__';
                  const firstExpandKey = `${targetId}::${firstGroupId}`;
                  setViewingNoteModal(null);
                  setEditingNoteGroupKey(firstExpandKey);
                  setExpandedNoteGroups((prev) => ({ ...prev, [firstExpandKey]: true }));
                  setNoteDraftMap(parseNoteMapping(targetNote));
                  setNoteTypeDraftMap(initTypes);
                  setNoteGroupNameDraft(targetGroups[0]?.name || '');
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1px solid #f59e0b',
                  backgroundColor: '#fffbeb',
                  color: '#d97706',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Sửa ghi chú
              </button>
              <button
                type="button"
                onClick={() => setViewingNoteModal(null)}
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
      )}

      {/* Modal Biểu đồ lịch sử viễn trắc (telemetry_history) */}
      {selectedChartProject && (
        <ProjectTelemetryChartModal
          project={selectedChartProject}
          onClose={() => setSelectedChartProject(null)}
        />
      )}

      {/* Modal Xuất bảng kênh cấu hình cho IoTGateway công trường */}
      {exportChannelProject && (
        <ChannelExportModal
          project={exportChannelProject}
          onClose={() => setExportChannelProject(null)}
        />
      )}

      {/* Bảng thông báo xác nhận thao tác */}
      {confirmActionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 10020,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setConfirmActionModal(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              maxWidth: '380px',
              width: '100%',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.22)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '14px 18px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
                Thông báo
              </h3>
              <button
                type="button"
                onClick={() => setConfirmActionModal(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8',
                  padding: '2px'
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: '20px 18px', fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', textAlign: 'center' }}>
              {confirmActionModal.message}
            </div>
            <div
              style={{
                padding: '12px 18px',
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '8px'
              }}
            >
              <button
                type="button"
                onClick={() => setConfirmActionModal(null)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmActionModal.onConfirm;
                  setConfirmActionModal(null);
                  action();
                }}
                style={{
                  padding: '7px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#1D58BB',
                  color: '#ffffff',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thông báo yêu cầu trình duyệt từ nhân viên */}
      <DashPopup />
    </div>
  );
};

export default DashOperate;
