import type { LucideIcon } from 'lucide-react';
import {
  Thermometer,
  Droplets,
  Zap,
  Activity,
  Gauge,
  BatteryCharging,
  Waves,
  Wind,
  Sun,
  Flame,
  BarChart3,
  Cpu,
  Power,
  Lightbulb,
  Fan,
  AirVent,
  Snowflake,
  Droplet,
  Plug,
  ToggleRight,
  Tv,
  Blinds,
  Lock,
  DoorOpen,
  ThermometerSun,
  ThermometerSnowflake,
  SlidersHorizontal,
  Clock,
  Timer,
  AlarmClock,
  CalendarClock,
  Hourglass,
  RefreshCw,
  AlertTriangle,
  BellRing,
  Siren,
  ShieldAlert,
  WifiOff
} from 'lucide-react';

export type DeviceIconCategory = 'meter' | 'control' | 'setup' | 'timer' | 'alarm';

export interface DeviceIconDef {
  id: string;
  label: string;
  category: DeviceIconCategory;
  Icon: LucideIcon;
}

export const DEVICE_ICON_CATALOG: DeviceIconDef[] = [
  // Đo lường (meter)
  { id: 'thermometer', label: 'Nhiệt độ', category: 'meter', Icon: Thermometer },
  { id: 'droplets', label: 'Độ ẩm', category: 'meter', Icon: Droplets },
  { id: 'zap', label: 'Điện áp', category: 'meter', Icon: Zap },
  { id: 'activity', label: 'Dòng điện', category: 'meter', Icon: Activity },
  { id: 'gauge', label: 'Áp suất', category: 'meter', Icon: Gauge },
  { id: 'battery_charging', label: 'Công suất', category: 'meter', Icon: BatteryCharging },
  { id: 'waves', label: 'Lưu lượng', category: 'meter', Icon: Waves },
  { id: 'wind', label: 'Gió / Khí', category: 'meter', Icon: Wind },
  { id: 'sun', label: 'Ánh sáng', category: 'meter', Icon: Sun },
  { id: 'flame', label: 'Gas / Nhiệt', category: 'meter', Icon: Flame },
  { id: 'bar_chart', label: 'Sản lượng', category: 'meter', Icon: BarChart3 },
  { id: 'cpu', label: 'Cảm biến', category: 'meter', Icon: Cpu },

  // Công tắc (control)
  { id: 'power', label: 'Nguồn', category: 'control', Icon: Power },
  { id: 'lightbulb', label: 'Đèn', category: 'control', Icon: Lightbulb },
  { id: 'fan', label: 'Quạt', category: 'control', Icon: Fan },
  { id: 'air_vent', label: 'Điều hoà', category: 'control', Icon: AirVent },
  { id: 'snowflake', label: 'Làm lạnh', category: 'control', Icon: Snowflake },
  { id: 'droplet', label: 'Bơm / Van', category: 'control', Icon: Droplet },
  { id: 'plug', label: 'Ổ cắm', category: 'control', Icon: Plug },
  { id: 'toggle', label: 'Công tắc', category: 'control', Icon: ToggleRight },
  { id: 'tv', label: 'Thiết bị', category: 'control', Icon: Tv },
  { id: 'blinds', label: 'Rèm cửa', category: 'control', Icon: Blinds },
  { id: 'lock', label: 'Khoá cửa', category: 'control', Icon: Lock },
  { id: 'door_open', label: 'Cổng / Cửa', category: 'control', Icon: DoorOpen },

  // Dải nhiệt độ (setup)
  { id: 'thermometer_sun', label: 'Dải nhiệt', category: 'setup', Icon: ThermometerSun },
  { id: 'thermometer_snowflake', label: 'Làm lạnh', category: 'setup', Icon: ThermometerSnowflake },
  { id: 'flame_heat', label: 'Gia nhiệt', category: 'setup', Icon: Flame },
  { id: 'sliders', label: 'Ngưỡng cài', category: 'setup', Icon: SlidersHorizontal },
  { id: 'air_conditioner', label: 'Điều hoà', category: 'setup', Icon: AirVent },
  { id: 'thermometer_basic', label: 'Nhiệt kế', category: 'setup', Icon: Thermometer },

  // Hẹn giờ (timer)
  { id: 'clock', label: 'Đồng hồ', category: 'timer', Icon: Clock },
  { id: 'timer', label: 'Bộ đếm', category: 'timer', Icon: Timer },
  { id: 'alarm_clock', label: 'Báo giờ', category: 'timer', Icon: AlarmClock },
  { id: 'calendar_clock', label: 'Lịch chạy', category: 'timer', Icon: CalendarClock },
  { id: 'hourglass', label: 'Đếm ngược', category: 'timer', Icon: Hourglass },
  { id: 'refresh_cycle', label: 'Chu kỳ lặp', category: 'timer', Icon: RefreshCw },

  // Cảnh báo (alarm)
  { id: 'alert_triangle', label: 'Cảnh báo', category: 'alarm', Icon: AlertTriangle },
  { id: 'bell_ring', label: 'Chuông báo', category: 'alarm', Icon: BellRing },
  { id: 'siren', label: 'Báo động', category: 'alarm', Icon: Siren },
  { id: 'flame_alarm', label: 'Báo cháy', category: 'alarm', Icon: Flame },
  { id: 'droplet_alarm', label: 'Rò nước', category: 'alarm', Icon: Droplets },
  { id: 'zap_alarm', label: 'Sự cố điện', category: 'alarm', Icon: Zap },
  { id: 'shield_alert', label: 'An ninh', category: 'alarm', Icon: ShieldAlert },
  { id: 'wifi_off', label: 'Mất tín hiệu', category: 'alarm', Icon: WifiOff }
];

const ICON_BY_ID: Record<string, DeviceIconDef> = DEVICE_ICON_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, DeviceIconDef>
);

export const getDeviceIconsByCategory = (category: DeviceIconCategory): DeviceIconDef[] =>
  DEVICE_ICON_CATALOG.filter((item) => item.category === category);

export const getDeviceIconById = (id?: string | null): DeviceIconDef | null => {
  if (!id) return null;
  const key = String(id).trim();
  return ICON_BY_ID[key] || null;
};

export const getDefaultDeviceIcon = (category: DeviceIconCategory): DeviceIconDef => {
  const list = getDeviceIconsByCategory(category);
  return list[0] || DEVICE_ICON_CATALOG[0];
};
