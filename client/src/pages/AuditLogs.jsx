import React, { useState, useEffect } from 'react';
import api from '../api';
import { useTranslation } from 'react-i18next';
import { Shield, Download } from 'lucide-react';

const AuditLogs = () => {
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  const fetchLogs = async () => {
    try {
      const q = actionFilter ? `?action=${actionFilter}` : '';
      const res = await api.get(`/security/audit-logs${q}`);
      setLogs(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const downloadBackup = async () => {
    try {
      const res = await api.get('/security/backup');
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sysca-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Backup export failed');
    }
  };

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Shield size={26} color="var(--primary)" /> {isRTL ? 'سجل التدقيق والأمان' : 'Security & Audit Logs'}
        </h1>
        <button className="primary-btn" onClick={downloadBackup}>
          <Download size={18} /> {isRTL ? 'تصدير نسخة احتياطية آمنة' : 'Export Safe Backup'}
        </button>
      </div>

      <div style={{ marginBottom: '20px' }}>
        <select value={actionFilter} onChange={e => setActionFilter(e.target.value)} style={{ width: '260px' }}>
          <option value="">{isRTL ? 'كل العمليات' : 'All Actions'}</option>
          <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
          <option value="LOGIN_FAILED">LOGIN_FAILED</option>
          <option value="USER_CREATED">USER_CREATED</option>
          <option value="USER_UPDATED">USER_UPDATED</option>
          <option value="PAYMENT_CREATED">PAYMENT_CREATED</option>
          <option value="PAYMENT_REVERSED">PAYMENT_REVERSED</option>
          <option value="CERTIFICATE_ISSUED">CERTIFICATE_ISSUED</option>
          <option value="CERTIFICATE_REVOKED">CERTIFICATE_REVOKED</option>
        </select>
      </div>

      <div className="glass-card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>{isRTL ? 'الوقت' : 'Timestamp'}</th>
              <th>{isRTL ? 'المستخدم' : 'Actor'}</th>
              <th>{isRTL ? 'الإجراء' : 'Action'}</th>
              <th>{isRTL ? 'الهدف' : 'Target'}</th>
              <th>{isRTL ? 'السبب / التفاصيل' : 'Reason / Details'}</th>
            </tr>
          </thead>
          <tbody>
            {logs.map(l => (
              <tr key={l._id}>
                <td style={{ fontSize: '0.82rem' }}>{new Date(l.timestamp).toLocaleString()}</td>
                <td>{l.actor?.name || l.actorName || 'System'} ({l.actorRole || '—'})</td>
                <td><strong style={{ color: 'var(--primary)' }}>{l.action}</strong></td>
                <td>{l.targetType}</td>
                <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{l.reason || JSON.stringify(l.changes || {})}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AuditLogs;
