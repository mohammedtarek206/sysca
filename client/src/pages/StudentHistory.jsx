import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../api';
import { AuthContext } from '../context/AuthContext';
import {
  ArrowRight, Calendar, Clock, BookOpen, CheckCircle2, XCircle,
  Award, CreditCard, FileText, Shield, User, GraduationCap, Activity
} from 'lucide-react';

const StudentHistory = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';

  const targetId = id || user?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('timeline');
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    if (targetId) fetchHistory();
  }, [targetId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/users/${targetId}/history`);
      setData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    try {
      await api.post(`/users/${targetId}/academic-notes`, { note: noteText });
      setNoteText('');
      fetchHistory();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add note');
    }
  };

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US') : '—';
  const fmtDateTime = (d) => d ? new Date(d).toLocaleString(isRTL ? 'ar-EG' : 'en-US') : '—';

  if (loading) {
    return <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>{isRTL ? 'جاري التحميل...' : 'Loading...'}</div>;
  }

  if (!data?.student) {
    return <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>{isRTL ? 'لم يتم العثور على الطالب' : 'Student not found'}</div>;
  }

  const { student, dates, enrollments, attendance, attendanceSummary, examResults, submissions, payments, financialSummary, certificates, timeline } = data;

  const tabs = [
    { key: 'timeline', label: isRTL ? 'الخط الزمني الشامل' : 'Timeline', icon: <Activity size={16} /> },
    { key: 'courses', label: isRTL ? 'الكورسات والدفعات' : 'Courses & Batches', icon: <BookOpen size={16} /> },
    { key: 'attendance', label: isRTL ? 'سجل الحضور' : 'Attendance', icon: <Calendar size={16} /> },
    { key: 'academics', label: isRTL ? 'الامتحانات والواجبات' : 'Exams & Assignments', icon: <GraduationCap size={16} /> },
    ...(financialSummary ? [{ key: 'finance', label: isRTL ? 'السجل المالي' : 'Financials', icon: <CreditCard size={16} /> }] : []),
    { key: 'certificates', label: isRTL ? 'الشهادات والملاحظات' : 'Certificates & Notes', icon: <Award size={16} /> }
  ];

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {user?.role === 'admin' && (
            <button onClick={() => navigate('/students')} className="secondary-btn" style={{ padding: '10px 14px' }}>
              <ArrowRight size={18} style={{ transform: isRTL ? 'none' : 'rotate(180deg)' }} />
            </button>
          )}
          <div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: '800' }}>{student.name}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {student.studentCode || `#${student._id.slice(-6).toUpperCase()}`} • {student.email} • {student.phone}
            </p>
          </div>
        </div>
        <span style={{
          padding: '6px 14px',
          borderRadius: '100px',
          background: student.studentStatus === 'active' ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
          color: student.studentStatus === 'active' ? 'var(--success)' : 'var(--warning)',
          fontWeight: '700',
          fontSize: '0.85rem'
        }}>
          {student.studentStatus || 'active'}
        </span>
      </div>

      {/* Distinct Dates Card */}
      <div className="glass-card" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ marginBottom: '16px', fontSize: '1.1rem', color: 'var(--primary)' }}>
          {isRTL ? 'التواريخ الأساسية في رحلة الطالب' : 'Key Journey Milestones'}
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
          {[
            { label: isRTL ? 'تاريخ التسجيل' : 'Registration Date', value: fmtDate(dates.registrationDate) },
            { label: isRTL ? 'تاريخ الانضمام للأكاديمية' : 'Academy Joining Date', value: fmtDate(dates.joiningDate) },
            { label: isRTL ? 'تاريخ تفعيل الحساب' : 'Activation Date', value: fmtDate(dates.activationDate) },
            { label: isRTL ? 'أول تسجيل دخول' : 'First Login', value: fmtDateTime(dates.firstLoginAt) },
            { label: isRTL ? 'آخر تسجيل دخول' : 'Last Login', value: fmtDateTime(dates.lastLoginAt) },
            { label: isRTL ? 'نسبة الحضور' : 'Attendance Rate', value: `${attendanceSummary.percentage}%` }
          ].map((item, idx) => (
            <div key={idx} style={{ background: 'var(--glass)', padding: '14px', borderRadius: '12px', border: '1px solid var(--card-border)' }}>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>{item.label}</p>
              <p style={{ fontWeight: '700', fontSize: '0.95rem' }}>{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Student Profile Summary */}
      <div className="glass-card" style={{ padding: '20px', marginBottom: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'الرقم القومي:' : 'National ID:'}</span> <strong>{student.nationalIdMasked || '—'}</strong></div>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'تاريخ الميلاد:' : 'DOB:'}</span> <strong>{fmtDate(student.dateOfBirth)}</strong></div>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'محافظة الميلاد:' : 'Birth Gov:'}</span> <strong>{student.birthGovernorate || '—'}</strong></div>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'هاتف ولي الأمر:' : 'Parent Phone:'}</span> <strong>{student.parentPhone || '—'}</strong></div>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'المؤهل:' : 'Education:'}</span> <strong>{student.educationalLevel || '—'}</strong></div>
        <div><span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{isRTL ? 'النقاط والمستوى:' : 'Points / Level:'}</span> <strong>{student.points || 0} pts (Lv.{student.level || 1})</strong></div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={activeTab === tab.key ? 'primary-btn' : 'secondary-btn'}
            style={{ padding: '10px 16px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="glass-card" style={{ padding: '24px' }}>
        {activeTab === 'timeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {timeline.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد أحداث مسجلة بعد.' : 'No timeline events recorded yet.'}</p>
            ) : timeline.map((ev, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', borderRadius: '12px', background: 'var(--glass)', border: '1px solid var(--card-border)' }}>
                <div>
                  <p style={{ fontWeight: '700' }}>{ev.title}</p>
                  {ev.detail && <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{ev.detail}</p>}
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--primary)', whiteSpace: 'nowrap' }}>{fmtDateTime(ev.date)}</span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'courses' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {enrollments.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد تسجيلات كورسات.' : 'No course enrollments.'}</p>
            ) : enrollments.map(enr => (
              <div key={enr._id} style={{ padding: '16px', borderRadius: '12px', background: 'var(--glass)', border: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <p style={{ fontWeight: '700', fontSize: '1.05rem' }}>{enr.course?.name}</p>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {isRTL ? 'تاريخ التسجيل:' : 'Enrolled:'} {fmtDate(enr.enrollmentDate)} | {isRTL ? 'تاريخ البدء:' : 'Start:'} {fmtDate(enr.actualStartDate)} | {isRTL ? 'الإتمام:' : 'Completed:'} {fmtDate(enr.completionDate)}
                  </p>
                </div>
                <span style={{ padding: '4px 12px', borderRadius: '100px', background: 'rgba(0,245,212,0.1)', color: 'var(--primary)', height: 'fit-content', fontSize: '0.82rem', fontWeight: '700' }}>
                  {enr.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'attendance' && (
          <div>
            <div style={{ display: 'flex', gap: '16px', marginBottom: '20px', flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--success)' }}>{isRTL ? 'حضور:' : 'Present:'} <strong>{attendanceSummary.present}</strong></span>
              <span style={{ color: 'var(--warning)' }}>{isRTL ? 'تأخير:' : 'Late:'} <strong>{attendanceSummary.late}</strong></span>
              <span style={{ color: 'var(--error)' }}>{isRTL ? 'غياب:' : 'Absent:'} <strong>{attendanceSummary.absent}</strong></span>
              <span style={{ color: 'var(--primary)' }}>{isRTL ? 'بعذر:' : 'Excused:'} <strong>{attendanceSummary.excused}</strong></span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {attendance.map(a => (
                <div key={a._id} style={{ padding: '12px 16px', borderRadius: '10px', background: 'var(--glass)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{a.course?.name} {a.session?.title ? `- ${a.session.title}` : ''}</span>
                  <span style={{ fontWeight: '700' }}>{a.status} ({fmtDate(a.date)})</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'academics' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
            <div>
              <h4 style={{ marginBottom: '12px', color: 'var(--primary)' }}>{isRTL ? 'نتائج الامتحانات' : 'Exam Results'}</h4>
              {examResults.length === 0 ? <p style={{ color: 'var(--text-muted)' }}>—</p> : examResults.map(r => (
                <div key={r._id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{r.exam?.title}</span>
                  <strong>{r.score} / {r.maxScore || r.exam?.maxScore || 100}</strong>
                </div>
              ))}
            </div>
            <div>
              <h4 style={{ marginBottom: '12px', color: 'var(--secondary)' }}>{isRTL ? 'الواجبات المسلمة' : 'Assignment Submissions'}</h4>
              {submissions.length === 0 ? <p style={{ color: 'var(--text-muted)' }}>—</p> : submissions.map(s => (
                <div key={s._id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{s.assignment?.title}</span>
                  <strong>{s.score !== undefined ? `${s.score}/${s.assignment?.maxScore || 100}` : s.status}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'finance' && financialSummary && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '20px' }}>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--glass)' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{isRTL ? 'إجمالي المطلوب' : 'Total Required'}</p>
                <h3>{financialSummary.totalRequired.toLocaleString()} EGP</h3>
              </div>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--glass)' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{isRTL ? 'إجمالي المدفوع' : 'Total Paid'}</p>
                <h3 style={{ color: 'var(--success)' }}>{financialSummary.totalPaid.toLocaleString()} EGP</h3>
              </div>
              <div style={{ padding: '14px', borderRadius: '12px', background: 'var(--glass)' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{isRTL ? 'المتبقي' : 'Outstanding'}</p>
                <h3 style={{ color: 'var(--warning)' }}>{financialSummary.outstandingBalance.toLocaleString()} EGP</h3>
              </div>
            </div>
            {payments.map(p => (
              <div key={p._id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                <span>{p.course?.name || 'General'} ({p.paymentMethod}) - {p.type}</span>
                <strong>{p.amount} EGP ({p.status})</strong>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'certificates' && (
          <div>
            <h4 style={{ marginBottom: '12px', color: 'var(--primary)' }}>{isRTL ? 'الشهادات' : 'Certificates'}</h4>
            {certificates.length === 0 ? <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>—</p> : certificates.map(c => (
              <div key={c._id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                <span>{c.course?.name} ({c.certificateId})</span>
                <span>{c.status} - {fmtDate(c.issueDate)}</span>
              </div>
            ))}

            <h4 style={{ marginTop: '20px', marginBottom: '12px', color: 'var(--secondary)' }}>{isRTL ? 'الملاحظات الأكاديمية' : 'Academic Notes'}</h4>
            {(student.academicNotes || []).map((n, idx) => (
              <div key={idx} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px' }}>
                <p>{n.note}</p>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{n.trainer?.name} • {fmtDateTime(n.createdAt)}</p>
              </div>
            ))}
            {(user?.role === 'admin' || user?.role === 'instructor') && (
              <form onSubmit={handleAddNote} style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <input
                  type="text"
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  placeholder={isRTL ? 'أضف ملاحظة أكاديمية...' : 'Add academic note...'}
                />
                <button type="submit" className="primary-btn" style={{ whiteSpace: 'nowrap' }}>
                  {isRTL ? 'إضافة' : 'Add'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentHistory;
