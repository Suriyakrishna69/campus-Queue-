import { useState, type FormEvent } from 'react';
import { Database, Pencil, Plus, QrCode, Shield, Trash2 } from 'lucide-react';
import type { AdminRecord, CounterRecord, QueueStatsRecord, ServiceRecord } from '../types';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  getCounterServingCodeToday,
  getTodayDateKey,
  sanitizeErrorMessage,
} from '../utils/queueLogic';
import { getServiceTheme } from '../utils/serviceTheme';
import type { CounterInput, ServiceInput } from '../services/adminService';
import { ServiceQrModal } from './ServiceQrModal';

interface AdminManagePanelProps {
  services: ServiceRecord[];
  counters: CounterRecord[];
  queueStats?: Record<string, QueueStatsRecord>;
  admins: AdminRecord[];
  currentUserEmail: string;
  onSeedDefaults: () => Promise<number>;
  onCreateService: (input: ServiceInput) => Promise<void>;
  onUpdateService: (serviceId: string, input: ServiceInput) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
  onCreateCounter: (service: ServiceRecord, input: CounterInput) => Promise<void>;
  onUpdateCounter: (counter: CounterRecord, updates: { name?: string; number?: number; isOpen?: boolean }) => Promise<void>;
  onDeleteCounter: (counter: CounterRecord) => Promise<void>;
  onAddAdmin: (email: string, displayName: string) => Promise<void>;
  onRemoveAdmin: (adminId: string) => Promise<void>;
}

export function AdminManagePanel({
  services,
  counters,
  queueStats,
  admins,
  currentUserEmail,
  onSeedDefaults,
  onCreateService,
  onUpdateService,
  onDeleteService,
  onCreateCounter,
  onUpdateCounter,
  onDeleteCounter,
  onAddAdmin,
  onRemoveAdmin,
}: AdminManagePanelProps) {
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Service form state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcCode, setSvcCode] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcAvg, setSvcAvg] = useState('5');
  const [svcActive, setSvcActive] = useState(true);
  const [savingService, setSavingService] = useState(false);

  // Counter form state
  const [counterServiceId, setCounterServiceId] = useState<string>(services[0]?.id ?? '');
  const [counterName, setCounterName] = useState('');
  const [counterNumber, setCounterNumber] = useState('1');
  const [counterOpen, setCounterOpen] = useState(true);
  const [savingCounter, setSavingCounter] = useState(false);
  const [editingCounterId, setEditingCounterId] = useState<string | null>(null);
  const [editCounterName, setEditCounterName] = useState('');

  // Admin form state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminName, setAdminName] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Inline delete confirm ID & QR preview service
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState<string | null>(null);
  const [qrService, setQrService] = useState<ServiceRecord | null>(null);

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSvcName('');
    setSvcCode('');
    setSvcDesc('');
    setSvcAvg('5');
    setSvcActive(true);
  };

  const handleSeed = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      const added = await onSeedDefaults();
      setFeedback({
        kind: 'ok',
        text: added > 0 ? `Seeded ${added} default campus services and counters.` : 'All default services already exist.',
      });
    } catch (err) {
      setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Seed failed.') });
    } finally {
      setSeeding(false);
    }
  };

  const handleServiceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingService(true);
    setFeedback(null);
    try {
      const payload: ServiceInput = {
        name: svcName,
        code: svcCode.toUpperCase(),
        description: svcDesc,
        avgServiceMinutes: Number(svcAvg) || 5,
        isActive: svcActive,
        sortOrder: editingServiceId
          ? (services.find((s) => s.id === editingServiceId)?.sortOrder ?? 1)
          : services.length + 1,
      };
      if (editingServiceId) {
        await onUpdateService(editingServiceId, payload);
        setFeedback({ kind: 'ok', text: `Updated ${payload.name}.` });
      } else {
        await onCreateService(payload);
        setFeedback({ kind: 'ok', text: `Created service ${payload.name} (${payload.code}).` });
      }
      resetServiceForm();
    } catch (err) {
      setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Could not save service.') });
    } finally {
      setSavingService(false);
    }
  };

  const handleCounterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = services.some((s) => s.id === counterServiceId) ? counterServiceId : services[0]?.id;
    const service = services.find((s) => s.id === targetId);
    if (!service) {
      setFeedback({ kind: 'error', text: 'Create a service first before adding counters.' });
      return;
    }
    setSavingCounter(true);
    setFeedback(null);
    try {
      await onCreateCounter(service, {
        serviceId: service.id,
        name: counterName,
        number: Number(counterNumber) || 1,
        isOpen: counterOpen,
      });
      setCounterName('');
      setCounterNumber(String((Number(counterNumber) || 1) + 1));
      setFeedback({ kind: 'ok', text: `Added counter to ${service.name}.` });
    } catch (err) {
      setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Could not add counter.') });
    } finally {
      setSavingCounter(false);
    }
  };

  const handleAddAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAdmin(true);
    setFeedback(null);
    try {
      await onAddAdmin(adminEmail, adminName);
      setAdminEmail('');
      setAdminName('');
      setFeedback({ kind: 'ok', text: 'Administrator email added.' });
    } catch (err) {
      setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Could not add administrator.') });
    } finally {
      setSavingAdmin(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#14142B]">Services &amp; Counters</h2>
          <p className="text-sm text-[#4A4A68]">Create, edit, open, close, and delete services or counters.</p>
        </div>
        <button
          type="button"
          onClick={handleSeed}
          disabled={seeding}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4C4A5] bg-[#FFFCF5] text-[#14142B] text-sm font-semibold hover:bg-[#F3E9D7] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
          {seeding ? 'Seeding...' : 'Seed default services'}
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.kind === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'border-[#86C996] bg-[#E6F4E9] text-[#14532D]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleServiceSubmit} className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#14142B]">
              {editingServiceId ? 'Edit Service' : 'New Service'}
            </h3>
            {editingServiceId && (
              <button
                type="button"
                onClick={resetServiceForm}
                className="text-[13px] font-semibold text-[#4A4A68] hover:text-[#14142B] cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="svc-name" className="block text-[13px] font-semibold text-[#353552] mb-1">
                Service name
              </label>
              <input
                id="svc-name"
                type="text"
                required
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder="e.g. Library"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
              />
            </div>
            <div>
              <label htmlFor="svc-code" className="block text-[13px] font-semibold text-[#353552] mb-1">
                Prefix code
              </label>
              <input
                id="svc-code"
                type="text"
                required
                maxLength={5}
                value={svcCode}
                onChange={(e) => setSvcCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                placeholder="LIB"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white font-mono text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="svc-desc" className="block text-[13px] font-semibold text-[#353552] mb-1">
              Description
            </label>
            <input
              id="svc-desc"
              type="text"
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              placeholder="Short summary for students"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="svc-avg" className="block text-[13px] font-semibold text-[#353552] mb-1">
                Avg. service time (min)
              </label>
              <input
                id="svc-avg"
                type="number"
                min={1}
                max={180}
                required
                value={svcAvg}
                onChange={(e) => setSvcAvg(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white font-mono text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
              />
            </div>
            <label className="flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#353552] cursor-pointer">
              <input
                type="checkbox"
                checked={svcActive}
                onChange={(e) => setSvcActive(e.target.checked)}
                className="w-4 h-4 accent-[#14142B]"
              />
              Visible to students
            </label>
          </div>
          <button
            type="submit"
            disabled={savingService}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {savingService ? 'Saving...' : editingServiceId ? 'Save service' : 'Add service'}
          </button>
        </form>

        <form onSubmit={handleCounterSubmit} className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-[#14142B]">New Counter</h3>
          <div>
            <label htmlFor="cnt-svc" className="block text-[13px] font-semibold text-[#353552] mb-1">
              Service
            </label>
            <select
              id="cnt-svc"
              value={services.some((s) => s.id === counterServiceId) ? counterServiceId : (services[0]?.id ?? '')}
              onChange={(e) => setCounterServiceId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] text-sm bg-white text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="cnt-name" className="block text-[13px] font-semibold text-[#353552] mb-1">
                Counter name
              </label>
              <input
                id="cnt-name"
                type="text"
                required
                value={counterName}
                onChange={(e) => setCounterName(e.target.value)}
                placeholder="e.g. Desk 3"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
              />
            </div>
            <div>
              <label htmlFor="cnt-num" className="block text-[13px] font-semibold text-[#353552] mb-1">
                Number
              </label>
              <input
                id="cnt-num"
                type="number"
                min={1}
                max={999}
                required
                value={counterNumber}
                onChange={(e) => setCounterNumber(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white font-mono text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 min-h-[40px] text-sm font-medium text-[#353552] cursor-pointer">
            <input
              type="checkbox"
              checked={counterOpen}
              onChange={(e) => setCounterOpen(e.target.checked)}
              className="w-4 h-4 accent-[#14142B]"
            />
            Start counter open
          </label>
          <button
            type="submit"
            disabled={savingCounter || services.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {savingCounter ? 'Adding...' : 'Add counter'}
          </button>
        </form>
      </div>

      <section className="space-y-4">
        <h3 className="text-base font-bold text-[#14142B]">Existing Services &amp; Counters</h3>
        {services.length === 0 ? (
          <div className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-8 text-center text-sm text-[#4A4A68]">
            No services yet. Click “Seed default services” above to create Admin Office, Library, Laboratory, and Cafeteria.
          </div>
        ) : (
          <div className="space-y-4">
            {services.map((service, idx) => {
              const theme = getServiceTheme(service, idx);
              const svcCounters = counters
                .filter((c) => c.serviceId === service.id)
                .sort((a, b) => a.number - b.number);
              return (
                <div key={service.id} className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#ECE1CB] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: theme.headerBg }}
                          aria-hidden="true"
                        />
                        <h4 className="text-base font-bold text-[#14142B]">{service.name}</h4>
                        <span className="font-mono text-[13px] text-[#4A4A68]">{service.code}</span>
                      </div>
                      <p className="text-[13px] text-[#4A4A68] mt-0.5 tabular-nums">
                        {service.avgServiceMinutes} min avg · {service.isActive ? 'Active' : 'Hidden'} · {svcCounters.length} counters
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQrService(service)}
                        aria-label={`View QR code for ${service.name}`}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D4C4A5] bg-[#FBF4E4] text-[13px] font-semibold text-[#14142B] hover:bg-[#EFE4CF] cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        QR
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingServiceId(service.id);
                          setSvcName(service.name);
                          setSvcCode(service.code);
                          setSvcDesc(service.description);
                          setSvcAvg(String(service.avgServiceMinutes));
                          setSvcActive(service.isActive);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        aria-label={`Edit ${service.name}`}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D4C4A5] text-[13px] font-semibold text-[#14142B] hover:bg-[#F3E9D7] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Edit
                      </button>

                      {confirmDeleteServiceId === service.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onDeleteService(service.id);
                                setConfirmDeleteServiceId(null);
                                setFeedback({ kind: 'ok', text: `Deleted ${service.name}.` });
                              } catch (err) {
                                setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Delete failed.') });
                              }
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-700 text-white text-[13px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteServiceId(null)}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#D4C4A5] text-[13px] text-[#353552] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteServiceId(service.id)}
                          aria-label={`Delete ${service.name}`}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-300 text-[13px] font-semibold text-rose-900 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {svcCounters.length > 0 && (
                    <div className="divide-y divide-[#ECE1CB]">
                      {svcCounters.map((counter) => (
                        <div
                          key={counter.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          {editingCounterId === counter.id ? (
                            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                              <input
                                type="text"
                                value={editCounterName}
                                onChange={(e) => setEditCounterName(e.target.value)}
                                className="min-h-[38px] px-3 rounded-lg border border-[#D4C4A5] bg-white text-sm text-[#14142B] flex-1"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await onUpdateCounter(counter, { name: editCounterName });
                                    setEditingCounterId(null);
                                  } catch (err) {
                                    setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Update failed.') });
                                  }
                                }}
                                className="min-h-[38px] px-3 rounded-lg bg-[#14142B] text-[#FFF8EC] text-[13px] font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCounterId(null)}
                                className="min-h-[38px] px-2.5 rounded-lg border border-[#D4C4A5] text-[13px] text-[#353552] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                              <span className="font-mono text-[13px] text-[#4A4A68] tabular-nums">
                                #{counter.number}
                              </span>
                              <span className="text-sm font-semibold text-[#14142B]">
                                {counter.name}
                              </span>
                              <span className={`text-[13px] font-semibold ${counter.isOpen ? 'text-[#065F46]' : 'text-[#5A5A75]'}`}>
                                {counter.isOpen ? 'Open' : 'Closed'}
                              </span>
                              {getCounterServingCodeToday(
                                counter,
                                queueStats?.[service.id],
                                getTodayDateKey()
                              ) && (
                                <span className="font-mono text-[13px] font-semibold text-[#14142B] tabular-nums">
                                  Serving{' '}
                                  {getCounterServingCodeToday(
                                    counter,
                                    queueStats?.[service.id],
                                    getTodayDateKey()
                                  )}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onUpdateCounter(counter, { isOpen: !counter.isOpen })}
                              className="min-h-[36px] px-3 rounded-lg border border-[#D4C4A5] text-[13px] font-semibold text-[#14142B] hover:bg-[#F3E9D7] cursor-pointer"
                            >
                              {counter.isOpen ? 'Close' : 'Open'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCounterId(counter.id);
                                setEditCounterName(counter.name);
                              }}
                              aria-label={`Rename ${counter.name}`}
                              className="min-h-[36px] px-2.5 rounded-lg border border-[#D4C4A5] text-[13px] text-[#14142B] hover:bg-[#F3E9D7] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await onDeleteCounter(counter);
                                } catch (err) {
                                  setFeedback({ kind: 'error', text: sanitizeErrorMessage(err, 'Delete failed.') });
                                }
                              }}
                              aria-label={`Delete ${counter.name}`}
                              className="min-h-[36px] px-2.5 rounded-lg border border-rose-300 text-[13px] text-rose-900 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-[#FFFCF5] border border-[#DFD2BA] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#14142B]" aria-hidden="true" />
          <h3 className="text-base font-bold text-[#14142B]">Admin Access</h3>
        </div>
        <p className="text-[13px] text-[#4A4A68]">
          Emails listed here receive admin privileges automatically on Google Sign-In. Students cannot edit this list.
        </p>

        <form onSubmit={handleAddAdminSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="email"
            required
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="staff@college.edu"
            aria-label="Administrator email"
            className="sm:col-span-5 min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
          />
          <input
            type="text"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="Optional name"
            aria-label="Administrator name"
            className="sm:col-span-4 min-h-[44px] px-3 rounded-xl border border-[#D4C4A5] bg-white text-sm text-[#14142B] focus:outline-none focus:ring-2 focus:ring-[#14142B]"
          />
          <button
            type="submit"
            disabled={savingAdmin}
            className="sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-[#14142B] text-[#FFF8EC] text-sm font-semibold hover:bg-[#232346] disabled:opacity-60 cursor-pointer"
          >
            {savingAdmin ? 'Adding...' : 'Add admin'}
          </button>
        </form>

        <div className="divide-y divide-[#ECE1CB] border-t border-[#ECE1CB]">
          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14142B] break-all">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
              <p className="text-[13px] text-[#4A4A68]">Primary owner (protected)</p>
            </div>
          </div>
          {admins
            .filter((a) => a.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL)
            .map((admin) => (
              <div key={admin.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#14142B] break-all">{admin.email}</p>
                  {admin.displayName && <p className="text-[13px] text-[#4A4A68]">{admin.displayName}</p>}
                </div>
                {admin.email.toLowerCase() !== currentUserEmail.toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => onRemoveAdmin(admin.id)}
                    className="min-h-[40px] px-3 rounded-lg border border-rose-300 text-[13px] font-semibold text-rose-900 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
        </div>
      </section>

      {qrService && (
        <ServiceQrModal service={qrService} onClose={() => setQrService(null)} />
      )}
    </div>
  );
}
