import React, { useState } from 'react';
import {
  Download,
  Upload,
  FileSpreadsheet,
  Database,
  ShieldCheck,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import type {
  NotificationSettings,
  PharmacyState,
  StoreProfile,
  UserRole,
} from '../types/pharmacy';
import {
  REQUIRED_CSV_COLUMNS,
  exportProductsToCsv,
  generateSampleCsv,
  parseAndValidateCsv,
  type CsvImportPreview,
  type ParsedCsvRow,
} from '../utils/csv';
import { formatMMK } from '../utils/calculations';

interface SettingsViewProps {
  state: PharmacyState;
  role: UserRole;
  canImportCsv: boolean;
  canManageSettings: boolean;
  onApplyCsvImport: (rows: ParsedCsvRow[], updateDuplicates: boolean) => { added: number; updated: number };
  onUpdateSettings: (patch: Partial<NotificationSettings>) => void;
  onUpdateStoreProfile: (patch: Partial<StoreProfile>) => void;
  onMarkBackupCreated: () => void;
  onRestoreBackup: (parsed: PharmacyState) => boolean;
  onResetDemo: () => void;
  onStartFresh: () => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function SettingsView({
  state,
  role,
  canImportCsv,
  canManageSettings,
  onApplyCsvImport,
  onUpdateSettings,
  onUpdateStoreProfile,
  onMarkBackupCreated,
  onRestoreBackup,
  onResetDemo,
  onStartFresh,
}: SettingsViewProps) {
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<CsvImportPreview | null>(null);
  const [updateDuplicates, setUpdateDuplicates] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmFresh, setConfirmFresh] = useState(false);

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setCsvText(content);
      setPreview(parseAndValidateCsv(content, state.products));
    };
    reader.readAsText(file);
  };

  const handlePreviewCsv = () => {
    setPreview(parseAndValidateCsv(csvText, state.products));
  };

  const handleCommitCsv = () => {
    if (!preview || preview.missingColumns.length > 0) return;
    const { added, updated } = onApplyCsvImport(preview.rows, updateDuplicates);
    setFeedback({
      type: 'ok',
      text: `CSV import complete: ${added} new product(s) added, ${updated} existing product(s) updated.`,
    });
    setPreview(null);
    setCsvText('');
  };

  const handleBackupDownload = () => {
    onMarkBackupCreated();
    downloadFile(
      `yoon-pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
    setFeedback({ type: 'ok', text: 'Full JSON backup file downloaded.' });
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as PharmacyState;
        const ok = onRestoreBackup(parsed);
        setFeedback(
          ok
            ? { type: 'ok', text: 'Backup restored successfully.' }
            : { type: 'err', text: 'Backup file format is invalid.' }
        );
      } catch {
        setFeedback({ type: 'err', text: 'Could not parse JSON backup file.' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* CSV Import & Export Module */}
      <section className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#0B2A21] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#047857]" />
              CSV Import & Export
            </h2>
            <p className="text-xs text-[#6A837A] mt-0.5">
              Required columns: {REQUIRED_CSV_COLUMNS.join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadFile('yoon-pharmacy-sample.csv', generateSampleCsv(), 'text/csv')}
              className="px-3.5 py-2 rounded-lg border border-[#CBD5D0] text-xs font-medium hover:bg-[#F1F5F3]"
            >
              Sample CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `yoon-pharmacy-products-${new Date().toISOString().slice(0, 10)}.csv`,
                  exportProductsToCsv(state.products),
                  'text/csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#062C22] text-white text-xs font-semibold hover:bg-[#0A3C2F]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {canImportCsv ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F1F5F3] hover:bg-[#E5ECE9] text-xs font-semibold text-[#0B2A21] cursor-pointer">
                <Upload className="w-4 h-4 text-[#047857]" />
                Choose CSV File
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={() => {
                  const sample = generateSampleCsv();
                  setCsvText(sample);
                  setPreview(parseAndValidateCsv(sample, state.products));
                }}
                className="text-xs font-medium text-[#047857] hover:underline"
              >
                Load sample CSV to test preview
              </button>
            </div>

            <textarea
              aria-label="Paste CSV content"
              rows={4}
              placeholder="Or paste CSV lines here with required header row..."
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#CBD5D0] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#047857]/30"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#355147]">
                <input
                  type="checkbox"
                  checked={updateDuplicates}
                  onChange={(e) => setUpdateDuplicates(e.target.checked)}
                  className="accent-[#047857]"
                />
                Update existing products when duplicates are detected
              </label>
              <button
                type="button"
                onClick={handlePreviewCsv}
                disabled={!csvText.trim()}
                className="px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] disabled:opacity-40 text-white text-xs font-semibold"
              >
                Preview & Validate
              </button>
            </div>

            {preview && (
              <div className="border border-[#D9E2DE] rounded-xl overflow-hidden">
                {preview.missingColumns.length > 0 ? (
                  <div className="p-4 bg-[#FEF2F2] text-xs text-[#991B1B]">
                    Missing required columns: <strong>{preview.missingColumns.join(', ')}</strong>
                  </div>
                ) : (
                  <>
                    <div className="px-4 py-3 bg-[#FAFBFB] border-b border-[#E2E8E5] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>
                        <strong className="text-[#047857]">{preview.newCount} new</strong> ·{' '}
                        <strong className="text-[#9E771E]">{preview.duplicateCount} duplicate</strong> ·{' '}
                        <strong className="text-[#B91C1C]">{preview.errorCount} error</strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleCommitCsv}
                        disabled={preview.newCount + (updateDuplicates ? preview.duplicateCount : 0) === 0}
                        className="px-3.5 py-1.5 rounded-lg bg-[#047857] disabled:opacity-40 text-white font-semibold"
                      >
                        Confirm Import
                      </button>
                    </div>
                    <div className="overflow-x-auto max-h-64">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-[#E2E8E5] text-[#5A7269]">
                            <th className="py-2 px-3">Row</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Name / Package</th>
                            <th className="py-2 px-3">Expiry</th>
                            <th className="py-2 px-3 text-right">Cost / Price</th>
                            <th className="py-2 px-3">Validation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF2F0]">
                          {preview.rows.map((row) => (
                            <tr key={row.rowIndex}>
                              <td className="py-2 px-3 font-mono">{row.rowIndex}</td>
                              <td className="py-2 px-3 font-semibold uppercase text-[10px]">
                                <span
                                  className={
                                    row.status === 'new'
                                      ? 'text-[#047857]'
                                      : row.status === 'duplicate'
                                      ? 'text-[#9E771E]'
                                      : 'text-[#B91C1C]'
                                  }
                                >
                                  {row.status}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-medium">{row.name || '—'}</div>
                                <div className="text-[#6A837A]">{row.packageSpec} · {row.unit}</div>
                              </td>
                              <td className="py-2 px-3 font-mono">{row.expiredDate || '—'}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {formatMMK(row.cost)} / {formatMMK(row.price)}
                              </td>
                              <td className="py-2 px-3 text-[11px] text-[#6A837A]">
                                {row.errors.length > 0 ? (
                                  <span className="text-[#B91C1C]">{row.errors.join('; ')}</span>
                                ) : row.warnings.length > 0 ? (
                                  <span className="text-[#9E771E]">{row.warnings.join('; ')}</span>
                                ) : (
                                  'Ready'
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="text-xs text-[#6A837A] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> CSV import is restricted to Owner and Pharmacist roles.
          </div>
        )}
      </section>

      {/* Store Profile & Notification Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-[#0B2A21]">
            Store Profile & Receipts
          </h2>
          <div className="space-y-3 text-sm">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium text-[#4C665C] mb-1">Pharmacy Name</label>
              <input
                id="st-name"
                disabled={!canManageSettings}
                value={state.storeProfile.name}
                onChange={(e) => onUpdateStoreProfile({ name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] disabled:bg-[#F6F8F7]"
              />
            </div>
            <div>
              <label htmlFor="st-phone" className="block text-xs font-medium text-[#4C665C] mb-1">Phone</label>
              <input
                id="st-phone"
                disabled={!canManageSettings}
                value={state.storeProfile.phone}
                onChange={(e) => onUpdateStoreProfile({ phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono disabled:bg-[#F6F8F7]"
              />
            </div>
            <div>
              <label htmlFor="st-addr" className="block text-xs font-medium text-[#4C665C] mb-1">Address</label>
              <input
                id="st-addr"
                disabled={!canManageSettings}
                value={state.storeProfile.address}
                onChange={(e) => onUpdateStoreProfile({ address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] disabled:bg-[#F6F8F7]"
              />
            </div>
            <div>
              <label htmlFor="st-markup" className="block text-xs font-medium text-[#4C665C] mb-1">
                Default Auto Markup %
              </label>
              <input
                id="st-markup"
                type="number"
                min={0}
                step="0.5"
                disabled={!canManageSettings}
                value={state.settings.defaultMarkupPercent}
                onChange={(e) =>
                  onUpdateSettings({ defaultMarkupPercent: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5D0] font-mono disabled:bg-[#F6F8F7]"
              />
            </div>
          </div>
        </section>

        {/* Backup, Restore & Test Data Isolation */}
        <section className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-base text-[#0B2A21] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#047857]" />
              Offline Data Backup & Restore
            </h2>
            <p className="text-xs text-[#6A837A] mt-1">
              All records persist locally in this browser. Download JSON backups regularly before clearing device data.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleBackupDownload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Backup Data (JSON)
            </button>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#CBD5D0] hover:bg-[#F1F5F3] text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" />
              Restore Backup
              <input type="file" accept="application/json,.json" onChange={handleRestoreFile} className="sr-only" />
            </label>
          </div>

          {state.lastBackupAt && (
            <div className="text-xs text-[#6A837A] font-mono">
              Last backup: {new Date(state.lastBackupAt).toLocaleString()}
            </div>
          )}

          <div className="pt-4 border-t border-[#E2E8E5] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B2A21]">
              <ShieldCheck className="w-4 h-4 text-[#9E771E]" />
              Test Data Separation ({state.storeProfile.isDemoData ? 'Currently using sample data' : 'Clean business mode'})
            </div>
            <p className="text-xs text-[#6A837A]">
              Keep sample data strictly separate from real pharmacy records.
            </p>
            <div className="flex flex-wrap gap-2">
              {!confirmFresh ? (
                <button
                  type="button"
                  disabled={!canManageSettings}
                  onClick={() => setConfirmFresh(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-40 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear All & Start Fresh
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onStartFresh();
                      setConfirmFresh(false);
                      setFeedback({ type: 'ok', text: 'Cleared test data. Ready for live pharmacy records.' });
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold"
                  >
                    Confirm Wipe
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmFresh(false)}
                    className="px-3 py-2 rounded-lg border border-[#CBD5D0] text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={!canManageSettings}
                onClick={() => {
                  onResetDemo();
                  setFeedback({ type: 'ok', text: 'Sample pharmacy dataset reloaded.' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CBD5D0] hover:bg-[#F1F5F3] disabled:opacity-40 text-xs font-medium"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload Sample Data
              </button>
            </div>
            <div className="text-[11px] text-[#6A837A]">
              Active role: <strong className="capitalize">{role}</strong>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
