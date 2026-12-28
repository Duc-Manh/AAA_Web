import React, { useState, useEffect, useCallback, useRef } from 'react';
import '../dash/Dash.css';
import './LicensePage.css';
import {
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Copy,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Eye,
  X,
  Ban,
  FileKey2,
  Cpu,
  ChevronDown,
  ChevronUp,
  Upload
} from 'lucide-react';
import { DashAside } from '../../components/common/DashAside';
import { DashHeader } from '../../components/common/DashHeader';
import { EmpAside } from '../../components/common/EmpAside';
import { EmpHeader } from '../../components/common/EmpHeader';

interface LicenseProjectMeta {
  code: string;
  name: string;
  description: string;
}

export interface LicenseItem {
  id: number;
  license_code: string;
  project_code: string;
  project_name: string;
  customer_name: string;
  customer_phone: string;
  machine_id: string;
  plan_type: 'trial' | 'term' | 'perpetual';
  duration_days: number | null;
  issued_at: string | null;
  expires_at: string | null;
  features: Record<string, any>;
  license_key: string;
  lic_file: Record<string, any> | null;
  status: 'pending' | 'active' | 'rejected' | 'revoked';
  effective_status: 'pending' | 'active' | 'expired' | 'rejected' | 'revoked';
  is_expired: boolean;
  remaining_days: number | null;
  requested_by: string;
  approved_by: string;
  approved_at: string | null;
  rejected_reason: string;
  note: string;
  created_at: string;
}

interface LicenseStats {
  total: number;
  pending: number;
  active: number;
  expired: number;
  revoked: number;
  rejected: number;
}

interface CurrentUserData {
  id?: number;
  full_name?: string;
  gmail?: string;
  username?: string;
  authen?: number;
}

interface LicenseWorkspaceProps {
  mode: 'admin' | 'employee';
}

const DEFAULT_PROJECTS: LicenseProjectMeta[] = [
  {
    code: 'AAA_BIA5H',
    name: 'Nhà máy bia Ngũ Hành (BMS HMI Local)',
    description: 'Hệ thống điều khiển & giám sát BMS/HMI chạy offline mạng LAN (SQLite + MQTT)'
  },
  {
    code: 'AAA_BMS_LOCAL',
    name: 'Hệ thống BMS Local 3AHOME',
    description: 'Phần mềm BMS điều khiển tập trung tại công trình không cần Internet'
  },
  {
    code: 'AAA_IOT_LOCAL',
    name: 'Cụm IoT Gateway Offline 3AHOME',
    description: 'Trạm thu thập & điều khiển IoT Gateway cục bộ'
  }
];

function formatDateTime(val?: string | null): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatDateOnly(val?: string | null): string {
  if (!val) return 'Vĩnh viễn';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
}

function planLabel(plan: string): string {
  if (plan === 'perpetual') return 'Vĩnh viễn';
  if (plan === 'trial') return 'Dùng thử';
  return 'Có thời hạn';
}

function statusMeta(effective: string): { label: string; cls: string } {
  switch (effective) {
    case 'pending':
      return { label: 'Chờ duyệt', cls: 'pending' };
    case 'active':
      return { label: 'Đang hiệu lực', cls: 'active' };
    case 'expired':
      return { label: 'Hết hạn', cls: 'expired' };
    case 'rejected':
      return { label: 'Từ chối', cls: 'rejected' };
    case 'revoked':
      return { label: 'Đã thu hồi', cls: 'revoked' };
    default:
      return { label: effective, cls: 'rejected' };
  }
}

export const LicenseWorkspace: React.FC<LicenseWorkspaceProps> = ({ mode }) => {
  const isAdmin = mode === 'admin';

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUserData | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [projects, setProjects] = useState<LicenseProjectMeta[]>(DEFAULT_PROJECTS);
  const [publicKeyPem, setPublicKeyPem] = useState('');
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [stats, setStats] = useState<LicenseStats>({
    total: 0,
    pending: 0,
    active: 0,
    expired: 0,
    revoked: 0,
    rejected: 0
  });

  const [licenses, setLicenses] = useState<LicenseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');

  // Modal tạo / yêu cầu license
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formProjectCode, setFormProjectCode] = useState('AAA_BIA5H');
  const [formCustomProjectCode, setFormCustomProjectCode] = useState('');
  const [formProjectName, setFormProjectName] = useState(DEFAULT_PROJECTS[0].name);
  const [formCustomerName, setFormCustomerName] = useState('');
  const [formCustomerPhone, setFormCustomerPhone] = useState('');
  const [formMachineId, setFormMachineId] = useState('');
  const [formPlanType, setFormPlanType] = useState<'trial' | 'term' | 'perpetual'>('term');
  const [formDurationDays, setFormDurationDays] = useState('365');
  const [formExpiresDate, setFormExpiresDate] = useState('');
  const [formNote, setFormNote] = useState('');

  // Modal xem key & tải .lic
  const [viewingItem, setViewingItem] = useState<LicenseItem | null>(null);

  // Modal Admin duyệt yêu cầu
  const [approvingItem, setApprovingItem] = useState<LicenseItem | null>(null);
  const [approvePlanType, setApprovePlanType] = useState<'trial' | 'term' | 'perpetual'>('term');
  const [approveDurationDays, setApproveDurationDays] = useState('365');
  const [approveNote, setApproveNote] = useState('');

  // Modal Admin từ chối / thu hồi
  const [actionModal, setActionModal] = useState<{
    type: 'reject' | 'revoke';
    item: LicenseItem;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');

  // Modal kiểm tra / giải mã nhanh key
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [verifying, setVerifying] = useState(false);
  const verifyFileInputRef = useRef<HTMLInputElement | null>(null);

  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3000);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const raw = localStorage.getItem('aaa_admin_auth') || sessionStorage.getItem('aaa_admin_auth');
    if (raw) {
      try {
        setCurrentUser(JSON.parse(raw));
      } catch {
        // ignore
      }
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [metaRes, listRes] = await Promise.all([
        fetch('/api/licenses/meta'),
        fetch('/api/licenses')
      ]);

      if (metaRes.ok) {
        const metaJson = await metaRes.json();
        if (metaJson.success) {
          if (Array.isArray(metaJson.projects) && metaJson.projects.length > 0) {
            setProjects(metaJson.projects);
          }
          if (metaJson.publicKeyPem) setPublicKeyPem(metaJson.publicKeyPem);
          if (metaJson.stats) setStats(metaJson.stats);
        }
      }

      if (listRes.ok) {
        const listJson = await listRes.json();
        if (listJson.success && Array.isArray(listJson.data)) {
          setLicenses(listJson.data);
        }
      } else {
        const errJson = await listRes.json().catch(() => null);
        triggerToast(errJson?.message || 'Không thể tải danh sách license (kiểm tra đăng nhập & kết nối backend).');
      }
    } catch {
      triggerToast('Không thể kết nối máy chủ AAA_Backend để tải danh sách license.');
    } finally {
      setLoading(false);
    }
  }, [triggerToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openCreateModal = () => {
    setFormProjectCode('AAA_BIA5H');
    setFormCustomProjectCode('');
    const p = projects.find((x) => x.code === 'AAA_BIA5H') || DEFAULT_PROJECTS[0];
    setFormProjectName(p.name);
    setFormCustomerName('');
    setFormCustomerPhone('');
    setFormMachineId('');
    setFormPlanType('term');
    setFormDurationDays('365');
    setFormExpiresDate('');
    setFormNote('');
    setCreateOpen(true);
  };

  const handleProjectSelectChange = (val: string) => {
    setFormProjectCode(val);
    if (val !== '__CUSTOM__') {
      const found = projects.find((p) => p.code === val);
      if (found) setFormProjectName(found.name);
    } else {
      setFormProjectName('');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCode = formProjectCode === '__CUSTOM__' ? formCustomProjectCode.trim().toUpperCase() : formProjectCode;
    if (!effectiveCode) {
      triggerToast('Vui lòng nhập mã dự án.');
      return;
    }
    if (!formMachineId.trim() || formMachineId.trim().length < 6) {
      triggerToast('Vui lòng nhập Mã máy (Machine ID) hợp lệ lấy từ màn hình kích hoạt của dự án.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_code: effectiveCode,
          project_name: formProjectName.trim() || effectiveCode,
          customer_name: formCustomerName.trim(),
          customer_phone: formCustomerPhone.trim(),
          machine_id: formMachineId.trim().toUpperCase(),
          plan_type: formPlanType,
          duration_days: formPlanType === 'perpetual' ? null : Number(formDurationDays) || 365,
          expires_at: formPlanType === 'perpetual' ? null : formExpiresDate || null,
          note: formNote.trim(),
          as_request: !isAdmin
        })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        triggerToast(json?.message || 'Không thể tạo license.');
        return;
      }

      setCreateOpen(false);
      triggerToast(json.message || 'Thành công!');
      await fetchAll();

      // Nếu Admin tạo & ký ngay thì mở popup xem/copy key luôn
      if (isAdmin && json.data?.license_key) {
        setViewingItem(json.data);
      }
    } catch {
      triggerToast('Lỗi kết nối khi tạo license.');
    } finally {
      setSubmitting(false);
    }
  };

  const openApproveModal = (item: LicenseItem) => {
    setApprovingItem(item);
    setApprovePlanType(item.plan_type || 'term');
    setApproveDurationDays(String(item.duration_days || (item.plan_type === 'trial' ? 14 : 365)));
    setApproveNote(item.note || '');
  };

  const handleConfirmApprove = async () => {
    if (!approvingItem) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/licenses/${approvingItem.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_type: approvePlanType,
          duration_days: approvePlanType === 'perpetual' ? null : Number(approveDurationDays) || 365,
          note: approveNote.trim()
        })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        triggerToast(json?.message || 'Không thể duyệt yêu cầu.');
        return;
      }
      setApprovingItem(null);
      triggerToast(json.message || 'Đã duyệt và ký số thành công!');
      await fetchAll();
      if (json.data?.license_key) {
        setViewingItem(json.data);
      }
    } catch {
      triggerToast('Lỗi kết nối khi duyệt yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRejectOrRevoke = async () => {
    if (!actionModal) return;
    setSubmitting(true);
    try {
      const endpoint =
        actionModal.type === 'reject'
          ? `/api/licenses/${actionModal.item.id}/reject`
          : `/api/licenses/${actionModal.item.id}/revoke`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: actionReason.trim() })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        triggerToast(json?.message || 'Thao tác thất bại.');
        return;
      }
      setActionModal(null);
      setActionReason('');
      triggerToast(json.message || 'Đã cập nhật trạng thái.');
      await fetchAll();
    } catch {
      triggerToast('Lỗi kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: LicenseItem) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bản ghi license "${item.license_code}" không?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/licenses/${item.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        triggerToast(json?.message || 'Không thể xóa bản ghi.');
        return;
      }
      triggerToast('Đã xóa bản ghi license.');
      await fetchAll();
    } catch {
      triggerToast('Lỗi kết nối máy chủ.');
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      triggerToast(`Đã sao chép ${label}!`);
    } catch {
      triggerToast('Trình duyệt không hỗ trợ sao chép tự động, vui lòng copy thủ công.');
    }
  };

  const handleDownloadLicFile = (item: LicenseItem) => {
    if (!item.license_key) {
      triggerToast('License chưa được ký hoặc không có khóa.');
      return;
    }
    const contentObj = item.lic_file || {
      format: '3AHOME_OFFLINE_LICENSE',
      version: 1,
      licenseCode: item.license_code,
      projectCode: item.project_code,
      projectName: item.project_name,
      customerName: item.customer_name,
      machineId: item.machine_id,
      planType: item.plan_type,
      issuedAt: item.issued_at,
      expiresAt: item.expires_at,
      licenseKey: item.license_key
    };
    const blob = new Blob([JSON.stringify(contentObj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.project_code}_${item.license_code}.lic`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerToast(`Đã tải tệp ${item.project_code}_${item.license_code}.lic`);
  };

  const handleVerifyKey = async () => {
    if (!verifyInput.trim()) {
      triggerToast('Vui lòng dán chuỗi License Key hoặc chọn file .lic để kiểm tra.');
      return;
    }
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await fetch('/api/licenses/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: verifyInput.trim() })
      });
      const json = await res.json().catch(() => null);
      if (json?.result) {
        setVerifyResult(json.result);
      } else {
        setVerifyResult({ valid: false, message: json?.message || 'Không thể kiểm tra license.' });
      }
    } catch {
      setVerifyResult({ valid: false, message: 'Lỗi kết nối máy chủ kiểm tra.' });
    } finally {
      setVerifying(false);
    }
  };

  const handlePickVerifyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setVerifyInput(text);
    e.target.value = '';
  };

  const filteredLicenses = licenses.filter((item) => {
    const matchStatus =
      statusFilter === 'all' || item.effective_status === statusFilter || item.status === statusFilter;
    const matchProject = projectFilter === 'all' || item.project_code === projectFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchQ =
      !q ||
      item.license_code.toLowerCase().includes(q) ||
      item.project_code.toLowerCase().includes(q) ||
      item.project_name.toLowerCase().includes(q) ||
      item.customer_name.toLowerCase().includes(q) ||
      item.machine_id.toLowerCase().includes(q) ||
      item.requested_by.toLowerCase().includes(q);
    return matchStatus && matchProject && matchQ;
  });

  const availableProjectCodes = Array.from(
    new Set([...projects.map((p) => p.code), ...licenses.map((l) => l.project_code)])
  );

  const displayName = currentUser?.full_name || currentUser?.username || (isAdmin ? 'Admin 3A' : 'Nhân viên 3A');

  return (
    <div className="dash-layout">
      {isAdmin ? (
        <DashAside
          activeTab="license"
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
          triggerToast={triggerToast}
        />
      ) : (
        <EmpAside
          activeTab="license"
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
          triggerToast={triggerToast}
        />
      )}

      {isMobileOpen && (
        <div
          className="dash-mobile-overlay"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="dash-main">
        {isAdmin ? (
          <DashHeader
            title="Quản lý License Offline"
            subtitle="Phê duyệt, ký số Ed25519 và cấp phát bản quyền offline cho các dự án local (AAA_Bia5h, BMS...)"
            isMobileOpen={isMobileOpen}
            setIsMobileOpen={setIsMobileOpen}
            currentFullName={displayName}
            triggerToast={triggerToast}
          />
        ) : (
          <EmpHeader
            title="Quản lý License Offline"
            subtitle="Đề xuất cấp bản quyền cho dự án và tải tệp kích hoạt (.lic) sau khi Quản trị viên phê duyệt"
            isMobileOpen={isMobileOpen}
            setIsMobileOpen={setIsMobileOpen}
            currentUser={currentUser}
            currentFullName={displayName}
            triggerToast={triggerToast}
          />
        )}

        <main className="lic-page-body">
          {/* Thống kê tổng quan */}
          <section className="lic-stats-grid">
            <div className="lic-stat-card">
              <div>
                <div className="lic-stat-label">Tổng số License</div>
                <div className="lic-stat-value">{stats.total}</div>
              </div>
              <div className="lic-stat-icon blue">
                <KeyRound size={22} />
              </div>
            </div>

            <div className="lic-stat-card">
              <div>
                <div className="lic-stat-label">Chờ Admin duyệt</div>
                <div className="lic-stat-value">{stats.pending}</div>
              </div>
              <div className="lic-stat-icon amber">
                <Clock size={22} />
              </div>
            </div>

            <div className="lic-stat-card">
              <div>
                <div className="lic-stat-label">Đang hiệu lực</div>
                <div className="lic-stat-value">{stats.active}</div>
              </div>
              <div className="lic-stat-icon green">
                <ShieldCheck size={22} />
              </div>
            </div>

            <div className="lic-stat-card">
              <div>
                <div className="lic-stat-label">Hết hạn / Thu hồi</div>
                <div className="lic-stat-value">{stats.expired + stats.revoked}</div>
              </div>
              <div className="lic-stat-icon rose">
                <ShieldAlert size={22} />
              </div>
            </div>
          </section>

          {/* Bảng danh sách & bộ lọc */}
          <section className="lic-card">
            <div className="lic-toolbar">
              <div className="lic-toolbar-left">
                <div className="lic-search-box">
                  <Search size={16} />
                  <input
                    type="text"
                    placeholder="Tìm mã license, dự án, khách hàng, Machine ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <select
                  className="lic-select"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                >
                  <option value="all">Tất cả dự án</option>
                  {availableProjectCodes.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>

                <select
                  className="lic-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="pending">Chờ duyệt</option>
                  <option value="active">Đang hiệu lực</option>
                  <option value="expired">Hết hạn</option>
                  <option value="rejected">Từ chối</option>
                  <option value="revoked">Đã thu hồi</option>
                </select>
              </div>

              <div className="lic-toolbar-right">
                <button
                  type="button"
                  className="lic-btn lic-btn-secondary"
                  onClick={() => {
                    setVerifyInput('');
                    setVerifyResult(null);
                    setVerifyOpen(true);
                  }}
                >
                  <FileKey2 size={16} />
                  <span>Kiểm tra Key</span>
                </button>

                <button
                  type="button"
                  className="lic-btn lic-btn-secondary"
                  onClick={fetchAll}
                  disabled={loading}
                >
                  <RefreshCw size={16} />
                  <span>Làm mới</span>
                </button>

                <button
                  type="button"
                  className="lic-btn lic-btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={17} />
                  <span>{isAdmin ? 'Cấp License mới' : 'Tạo yêu cầu License'}</span>
                </button>
              </div>
            </div>

            {!isAdmin && (
              <div className="lic-banner-note" style={{ marginTop: '14px' }}>
                <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                <span>
                  <strong>Quy trình phân quyền:</strong> Nhân viên gửi yêu cầu cấp/gia hạn license theo <strong>Mã máy (Machine ID)</strong> của công trình. Sau khi <strong>Quản trị viên</strong> duyệt và ký số Ed25519, bạn có thể sao chép chuỗi key hoặc tải tệp <code>.lic</code> ngay tại bảng bên dưới để mang xuống kích hoạt offline trên <strong>AAA_Bia5h</strong>.
                </span>
              </div>
            )}

            <div className="lic-table-wrap">
              <table className="lic-table">
                <thead>
                  <tr>
                    <th>Mã License / Dự án</th>
                    <th>Khách hàng &amp; Mã máy</th>
                    <th>Gói &amp; Thời hạn</th>
                    <th>Trạng thái</th>
                    <th>Đề xuất / Phê duyệt</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && licenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="lic-empty">
                        Đang tải dữ liệu license từ máy chủ...
                      </td>
                    </tr>
                  ) : filteredLicenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="lic-empty">
                        Chưa có bản ghi license nào phù hợp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredLicenses.map((item) => {
                      const st = statusMeta(item.effective_status);
                      return (
                        <tr key={item.id}>
                          <td>
                            <div className="lic-code">{item.license_code}</div>
                            <div style={{ fontWeight: 600, marginTop: '2px' }}>{item.project_name}</div>
                            <div className="lic-sub-text">Mã dự án: {item.project_code}</div>
                          </td>

                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {item.customer_name || 'Chưa nhập tên khách hàng'}
                            </div>
                            {item.customer_phone && (
                              <div className="lic-sub-text">SĐT: {item.customer_phone}</div>
                            )}
                            <div className="lic-machine-pill" title="Mã phần cứng máy đích">
                              <Cpu size={13} />
                              <span>{item.machine_id}</span>
                            </div>
                          </td>

                          <td>
                            <span className={`lic-plan-tag ${item.plan_type}`}>
                              {planLabel(item.plan_type)}
                            </span>
                            <div className="lic-sub-text">
                              Hạn dùng: <strong>{formatDateOnly(item.expires_at)}</strong>
                            </div>
                            {item.plan_type !== 'perpetual' && item.remaining_days !== null && item.status === 'active' && (
                              <div className="lic-sub-text">
                                {item.remaining_days >= 0
                                  ? `Còn ${item.remaining_days} ngày`
                                  : `Quá hạn ${Math.abs(item.remaining_days)} ngày`}
                              </div>
                            )}
                          </td>

                          <td>
                            <span className={`lic-badge ${st.cls}`}>{st.label}</span>
                            {item.rejected_reason && (
                              <div className="lic-sub-text" style={{ color: '#be123c', maxWidth: '200px' }}>
                                Lý do: {item.rejected_reason}
                              </div>
                            )}
                          </td>

                          <td>
                            <div className="lic-sub-text" style={{ marginTop: 0 }}>
                              Đề xuất: <strong>{item.requested_by || '—'}</strong>
                            </div>
                            <div className="lic-sub-text">Lúc: {formatDateTime(item.created_at)}</div>
                            {item.approved_by && (
                              <div className="lic-sub-text">
                                Duyệt: <strong>{item.approved_by}</strong>
                              </div>
                            )}
                          </td>

                          <td>
                            <div className="lic-actions-cell">
                              {item.status === 'active' && item.license_key && (
                                <>
                                  <button
                                    type="button"
                                    className="lic-btn lic-btn-secondary lic-btn-sm"
                                    onClick={() => setViewingItem(item)}
                                    title="Xem & sao chép mã kích hoạt"
                                  >
                                    <Eye size={14} />
                                    <span>Xem Key</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="lic-btn lic-btn-primary lic-btn-sm"
                                    onClick={() => handleDownloadLicFile(item)}
                                    title="Tải tệp .lic để chép USB kích hoạt offline"
                                  >
                                    <Download size={14} />
                                    <span>Tải .lic</span>
                                  </button>
                                </>
                              )}

                              {isAdmin && item.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    className="lic-btn lic-btn-success lic-btn-sm"
                                    onClick={() => openApproveModal(item)}
                                  >
                                    <CheckCircle2 size={14} />
                                    <span>Duyệt &amp; Ký</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="lic-btn lic-btn-danger lic-btn-sm"
                                    onClick={() => {
                                      setActionModal({ type: 'reject', item });
                                      setActionReason('');
                                    }}
                                  >
                                    <XCircle size={14} />
                                    <span>Từ chối</span>
                                  </button>
                                </>
                              )}

                              {!isAdmin && item.status === 'pending' && (
                                <span className="lic-sub-text" style={{ fontStyle: 'italic' }}>
                                  Chờ Admin phê duyệt
                                </span>
                              )}

                              {isAdmin && item.status === 'active' && (
                                <button
                                  type="button"
                                  className="lic-btn lic-btn-secondary lic-btn-sm"
                                  onClick={() => {
                                    setActionModal({ type: 'revoke', item });
                                    setActionReason('');
                                  }}
                                  title="Thu hồi trạng thái trên sổ quản lý"
                                >
                                  <Ban size={14} />
                                  <span>Thu hồi</span>
                                </button>
                              )}

                              {isAdmin && (
                                <button
                                  type="button"
                                  className="lic-btn lic-btn-secondary lic-btn-sm"
                                  onClick={() => handleDelete(item)}
                                  title="Xóa bản ghi"
                                  style={{ color: '#dc2626' }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Public Key cho Admin để nhúng vào các dự án offline mới */}
          {isAdmin && publicKeyPem && (
            <section className="lic-pubkey-card">
              <div
                className="lic-pubkey-header"
                onClick={() => setShowPublicKey((prev) => !prev)}
                role="button"
                tabIndex={0}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <ShieldCheck size={18} color="#1d58bb" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>
                      Public Key Ed25519 xác thực Offline (nhúng trong AAA_Bia5h &amp; các dự án local)
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      Private Key được giữ bảo mật tuyệt đối trên AAA_Backend (.env). Chỉ nhúng Public Key này vào phần mềm khách hàng.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="lic-btn lic-btn-secondary lic-btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCopyText(publicKeyPem, 'Public Key PEM');
                    }}
                  >
                    <Copy size={14} />
                    <span>Copy Public Key</span>
                  </button>
                  {showPublicKey ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </div>
              </div>
              {showPublicKey && <pre className="lic-pubkey-pre">{publicKeyPem}</pre>}
            </section>
          )}
        </main>
      </div>

      {/* MODAL TẠO / YÊU CẦU LICENSE */}
      {createOpen && (
        <div
          className="lic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <div className="lic-modal">
            <div className="lic-modal-header">
              <h3>{isAdmin ? 'Cấp & Ký License Offline Mới' : 'Tạo Yêu Cầu Cấp License Offline'}</h3>
              <button type="button" className="lic-modal-close" onClick={() => setCreateOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <div className="lic-modal-body">
                <div className="lic-form-grid">
                  <div className="lic-field">
                    <label>Dự án áp dụng *</label>
                    <select
                      value={formProjectCode}
                      onChange={(e) => handleProjectSelectChange(e.target.value)}
                    >
                      {projects.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Nhập mã dự án mới...</option>
                    </select>
                  </div>

                  {formProjectCode === '__CUSTOM__' ? (
                    <div className="lic-field">
                      <label>Mã dự án mới *</label>
                      <input
                        type="text"
                        required
                        placeholder="VD: AAA_NHA_MAY_02"
                        value={formCustomProjectCode}
                        onChange={(e) => setFormCustomProjectCode(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="lic-field">
                      <label>Tên dự án / công trình *</label>
                      <input
                        type="text"
                        required
                        value={formProjectName}
                        onChange={(e) => setFormProjectName(e.target.value)}
                      />
                    </div>
                  )}

                  {formProjectCode === '__CUSTOM__' && (
                    <div className="lic-field full">
                      <label>Tên dự án / công trình *</label>
                      <input
                        type="text"
                        required
                        placeholder="Tên hiển thị của dự án"
                        value={formProjectName}
                        onChange={(e) => setFormProjectName(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="lic-field full">
                    <label>Mã máy (Machine ID lấy từ màn hình khóa HMI của dự án) *</label>
                    <input
                      type="text"
                      required
                      placeholder="VD: 3A-BIA5H-XXXX-XXXX-XXXX"
                      value={formMachineId}
                      onChange={(e) => setFormMachineId(e.target.value.toUpperCase())}
                      style={{ fontFamily: 'monospace', fontWeight: 700 }}
                    />
                  </div>

                  <div className="lic-field">
                    <label>Tên khách hàng / Chủ đầu tư</label>
                    <input
                      type="text"
                      placeholder="VD: Công ty Bia Ngũ Hành"
                      value={formCustomerName}
                      onChange={(e) => setFormCustomerName(e.target.value)}
                    />
                  </div>

                  <div className="lic-field">
                    <label>Số điện thoại liên hệ</label>
                    <input
                      type="text"
                      placeholder="VD: 09xxxxxxxx"
                      value={formCustomerPhone}
                      onChange={(e) => setFormCustomerPhone(e.target.value)}
                    />
                  </div>

                  <div className="lic-field">
                    <label>Loại gói License *</label>
                    <select
                      value={formPlanType}
                      onChange={(e) => {
                        const v = e.target.value as 'trial' | 'term' | 'perpetual';
                        setFormPlanType(v);
                        if (v === 'trial') setFormDurationDays('14');
                        if (v === 'term') setFormDurationDays('365');
                      }}
                    >
                      <option value="trial">Dùng thử (Trial)</option>
                      <option value="term">Có thời hạn (Theo ngày / năm)</option>
                      <option value="perpetual">Vĩnh viễn (Perpetual)</option>
                    </select>
                  </div>

                  {formPlanType !== 'perpetual' && (
                    <div className="lic-field">
                      <label>Số ngày sử dụng (hoặc chọn ngày hết hạn bên dưới)</label>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={formDurationDays}
                        onChange={(e) => setFormDurationDays(e.target.value)}
                      />
                    </div>
                  )}

                  {formPlanType !== 'perpetual' && (
                    <div className="lic-field full">
                      <label>Ngày hết hạn cụ thể (tùy chọn — bỏ trống sẽ tự tính theo số ngày)</label>
                      <input
                        type="date"
                        value={formExpiresDate}
                        onChange={(e) => setFormExpiresDate(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="lic-field full">
                    <label>Ghi chú triển khai</label>
                    <textarea
                      rows={2}
                      placeholder="Ghi chú hợp đồng, vị trí lắp đặt, người phụ trách..."
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="lic-modal-footer">
                <button
                  type="button"
                  className="lic-btn lic-btn-secondary"
                  onClick={() => setCreateOpen(false)}
                >
                  Hủy
                </button>
                <button type="submit" className="lic-btn lic-btn-primary" disabled={submitting}>
                  <KeyRound size={16} />
                  <span>
                    {submitting
                      ? 'Đang xử lý...'
                      : isAdmin
                        ? 'Tạo & Ký License ngay'
                        : 'Gửi yêu cầu chờ duyệt'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADMIN DUYỆT & KÝ LICENSE */}
      {isAdmin && approvingItem && (
        <div
          className="lic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setApprovingItem(null);
          }}
        >
          <div className="lic-modal" style={{ maxWidth: '500px' }}>
            <div className="lic-modal-header">
              <h3>Phê duyệt &amp; Ký số License {approvingItem.license_code}</h3>
              <button type="button" className="lic-modal-close" onClick={() => setApprovingItem(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="lic-modal-body">
              <div style={{ fontSize: '0.86rem', lineHeight: 1.6 }}>
                <div>
                  <strong>Dự án:</strong> {approvingItem.project_name} ({approvingItem.project_code})
                </div>
                <div>
                  <strong>Khách hàng:</strong> {approvingItem.customer_name || '—'}
                </div>
                <div>
                  <strong>Mã máy:</strong> <code>{approvingItem.machine_id}</code>
                </div>
                <div>
                  <strong>Nhân viên đề xuất:</strong> {approvingItem.requested_by}
                </div>
              </div>

              <div className="lic-form-grid">
                <div className="lic-field">
                  <label>Loại gói duyệt</label>
                  <select
                    value={approvePlanType}
                    onChange={(e) => setApprovePlanType(e.target.value as 'trial' | 'term' | 'perpetual')}
                  >
                    <option value="trial">Dùng thử (Trial)</option>
                    <option value="term">Có thời hạn</option>
                    <option value="perpetual">Vĩnh viễn</option>
                  </select>
                </div>

                {approvePlanType !== 'perpetual' && (
                  <div className="lic-field">
                    <label>Số ngày hiệu lực</label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={approveDurationDays}
                      onChange={(e) => setApproveDurationDays(e.target.value)}
                    />
                  </div>
                )}

                <div className="lic-field full">
                  <label>Ghi chú phê duyệt</label>
                  <textarea
                    rows={2}
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="lic-modal-footer">
              <button
                type="button"
                className="lic-btn lic-btn-secondary"
                onClick={() => setApprovingItem(null)}
              >
                Đóng
              </button>
              <button
                type="button"
                className="lic-btn lic-btn-success"
                onClick={handleConfirmApprove}
                disabled={submitting}
              >
                <CheckCircle2 size={16} />
                <span>{submitting ? 'Đang ký...' : 'Xác nhận Duyệt & Ký số'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TỪ CHỐI / THU HỒI */}
      {isAdmin && actionModal && (
        <div
          className="lic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActionModal(null);
          }}
        >
          <div className="lic-modal" style={{ maxWidth: '460px' }}>
            <div className="lic-modal-header">
              <h3>
                {actionModal.type === 'reject'
                  ? `Từ chối yêu cầu ${actionModal.item.license_code}`
                  : `Thu hồi License ${actionModal.item.license_code}`}
              </h3>
              <button type="button" className="lic-modal-close" onClick={() => setActionModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="lic-modal-body">
              <div className="lic-field">
                <label>Lý do</label>
                <textarea
                  rows={3}
                  placeholder="Nhập lý do từ chối / thu hồi..."
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                />
              </div>
            </div>
            <div className="lic-modal-footer">
              <button
                type="button"
                className="lic-btn lic-btn-secondary"
                onClick={() => setActionModal(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="lic-btn lic-btn-danger"
                onClick={handleConfirmRejectOrRevoke}
                disabled={submitting}
              >
                {submitting ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XEM KEY & TẢI FILE .LIC */}
      {viewingItem && (
        <div
          className="lic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingItem(null);
          }}
        >
          <div className="lic-modal">
            <div className="lic-modal-header">
              <h3>Chi tiết License Offline — {viewingItem.license_code}</h3>
              <button type="button" className="lic-modal-close" onClick={() => setViewingItem(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="lic-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.85rem' }}>
                <div>
                  <strong>Dự án:</strong> {viewingItem.project_name} ({viewingItem.project_code})
                </div>
                <div>
                  <strong>Khách hàng:</strong> {viewingItem.customer_name || '—'}
                </div>
                <div>
                  <strong>Mã máy:</strong> <code>{viewingItem.machine_id}</code>
                </div>
                <div>
                  <strong>Hạn sử dụng:</strong> {formatDateOnly(viewingItem.expires_at)}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px', color: '#334155' }}>
                  Chuỗi License Key đã ký số (dán vào màn hình kích hoạt của {viewingItem.project_code}):
                </div>
                <div className="lic-key-box">{viewingItem.license_key}</div>
              </div>
            </div>
            <div className="lic-modal-footer">
              <button
                type="button"
                className="lic-btn lic-btn-secondary"
                onClick={() => handleCopyText(viewingItem.license_key, 'chuỗi License Key')}
              >
                <Copy size={16} />
                <span>Sao chép Key</span>
              </button>
              <button
                type="button"
                className="lic-btn lic-btn-primary"
                onClick={() => handleDownloadLicFile(viewingItem)}
              >
                <Download size={16} />
                <span>Tải tệp .lic</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KIỂM TRA & GIẢI MÃ KEY */}
      {verifyOpen && (
        <div
          className="lic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVerifyOpen(false);
          }}
        >
          <div className="lic-modal">
            <div className="lic-modal-header">
              <h3>Kiểm tra &amp; Giải mã License Key</h3>
              <button type="button" className="lic-modal-close" onClick={() => setVerifyOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="lic-modal-body">
              <div className="lic-field">
                <label>Dán chuỗi 3ALIC1... hoặc tải tệp .lic</label>
                <textarea
                  rows={4}
                  placeholder="3ALIC1.eyJ2IjoxLC..."
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  ref={verifyFileInputRef}
                  type="file"
                  accept=".lic,.json,.txt"
                  style={{ display: 'none' }}
                  onChange={handlePickVerifyFile}
                />
                <button
                  type="button"
                  className="lic-btn lic-btn-secondary lic-btn-sm"
                  onClick={() => verifyFileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>Chọn tệp .lic</span>
                </button>
                <button
                  type="button"
                  className="lic-btn lic-btn-primary lic-btn-sm"
                  onClick={handleVerifyKey}
                  disabled={verifying}
                >
                  <ShieldCheck size={14} />
                  <span>{verifying ? 'Đang kiểm tra...' : 'Xác thực chữ ký'}</span>
                </button>
              </div>

              {verifyResult && (
                <div className={`lic-verify-result ${verifyResult.valid ? 'ok' : 'fail'}`}>
                  <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                    {verifyResult.valid ? '✅ Chữ ký hợp lệ' : '❌ ' + (verifyResult.message || 'Không hợp lệ')}
                  </div>
                  {verifyResult.payload && (
                    <div style={{ display: 'grid', gap: '4px', fontSize: '0.82rem' }}>
                      <div>Mã License: <strong>{verifyResult.payload.id}</strong></div>
                      <div>Dự án: <strong>{verifyResult.payload.proj} — {verifyResult.payload.name}</strong></div>
                      <div>Mã máy: <code>{verifyResult.payload.mid}</code></div>
                      <div>Gói: <strong>{planLabel(verifyResult.payload.plan)}</strong></div>
                      <div>
                        Hạn dùng:{' '}
                        <strong>
                          {verifyResult.payload.exp
                            ? formatDateTime(new Date(verifyResult.payload.exp).toISOString())
                            : 'Vĩnh viễn'}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="lic-modal-footer">
              <button
                type="button"
                className="lic-btn lic-btn-secondary"
                onClick={() => setVerifyOpen(false)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="dash-toast-alert">
          <CheckCircle2 size={18} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
