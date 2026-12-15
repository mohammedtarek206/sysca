import React, { useState, useEffect, useContext } from 'react';
import api from '../api';
import { AuthContext } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import Modal from '../components/Modal';
import { Layers, Plus, Calendar, Video, MapPin, QrCode, Users } from 'lucide-react';

const Batches = () => {
  const { user } = useContext(AuthContext);
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';

  const [tab, setTab] = useState('batches');
  const [batches, setBatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [halls, setHalls] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [students, setStudents] = useState([]);
  const [isBatchModal, setIsBatchModal] = useState(false);
  const [isSessionModal, setIsSessionModal] = useState(false);
  const [isEnrollModal, setIsEnrollModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [qrResult, setQrResult] = useState(null);

  const [batchForm, setBatchForm] = useState({
    name: '', course: '', capacity: 30, mode: 'offline', hall: '', meetingLink: '', startDate: '', endDate: ''
  });
  const [sessionForm, setSessionForm] = useState({
    title: '', course: '', batch: '', date: new Date().toISOString().slice(0, 10),
    startTime: '14:00', endTime: '16:00', mode: 'offline', location: '', meetingLink: '', durationHours: 2
  });

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      const [bRes, sRes, cRes] = await Promise.all([
        api.get('/batches'),
        api.get('/sessions'),
        api.get('/courses')
      ]);
      setBatches(bRes.data);
      setSessions(sRes.data);
      setCourses(cRes.data);
      if (user?.role === 'admin') {
        const [hRes, tRes, stRes] = await Promise.all([
          api.get('/halls'),
          api.get('/users?role=instructor'),
          api.get('/users?role=student')
        ]);
        setHalls(hRes.data);
        setTrainers(tRes.data);
        setStudents(stRes.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    try {
      await api.post('/batches', batchForm);
      setIsBatchModal(false);
      setBatchForm({ name: '', course: '', capacity: 30, mode: 'offline', hall: '', meetingLink: '', startDate: '', endDate: '' });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    try {
      await api.post('/sessions', sessionForm);
      setIsSessionModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleEnrollBatch = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/batches/${selectedBatch._id}/enroll`, { studentId: enrollStudentId });
      setIsEnrollModal(false);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Enrollment failed');
    }
  };

  const generateQr = async (sessionId) => {
    try {
      const res = await api.post(`/sessions/${sessionId}/qr`, { ttlMinutes: 20 });
      setQrResult(res.data);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate QR');
    }
  };

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: '800' }}>
          {isRTL ? 'الدفعات والجلسات التدريبية' : 'Batches & Hybrid Sessions'}
        </h1>
        <div style={{ display: 'flex', gap: '10px' }}>
          {user?.role === 'admin' && (
            <button className="primary-btn" onClick={() => setIsBatchModal(true)}>
              <Plus size={18} /> {isRTL ? 'دفعة جديدة' : 'New Batch'}
            </button>
          )}
          {(user?.role === 'admin' || user?.role === 'instructor') && (
            <button className="secondary-btn" onClick={() => setIsSessionModal(true)}>
              <Calendar size={18} /> {isRTL ? 'جلسة جديدة' : 'New Session'}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <button className={tab === 'batches' ? 'primary-btn' : 'secondary-btn'} onClick={() => setTab('batches')}>
          <Layers size={16} /> {isRTL ? 'الدفعات' : 'Batches'} ({batches.length})
        </button>
        <button className={tab === 'sessions' ? 'primary-btn' : 'secondary-btn'} onClick={() => setTab('sessions')}>
          <Calendar size={16} /> {isRTL ? 'الجلسات' : 'Sessions'} ({sessions.length})
        </button>
      </div>

      {tab === 'batches' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '20px' }}>
          {batches.map(b => (
            <div key={b._id} className="glass-card" style={{ padding: '22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ color: 'var(--primary)', fontWeight: '700', fontSize: '0.82rem' }}>{b.code}</span>
                <span style={{ padding: '2px 10px', borderRadius: '100px', background: 'rgba(99,102,241,0.15)', color: 'var(--secondary)', fontSize: '0.78rem', fontWeight: '700' }}>
                  {b.mode}
                </span>
              </div>
              <h3 style={{ fontSize: '1.2rem', marginBottom: '6px' }}>{b.name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '12px' }}>{b.course?.name}</p>
              <p style={{ fontSize: '0.85rem', marginBottom: '12px' }}>
                <Users size={14} style={{ display: 'inline', marginInlineEnd: '6px' }} />
                {isRTL ? 'السعة:' : 'Capacity:'} <strong>{b.enrolledCount || 0} / {b.capacity}</strong>
              </p>
              {user?.role === 'admin' && (
                <button className="secondary-btn" style={{ width: '100%', padding: '8px' }} onClick={() => { setSelectedBatch(b); setIsEnrollModal(true); }}>
                  {isRTL ? 'تسجيل طالب في الدفعة' : 'Enroll Student'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'sessions' && (
        <div className="glass-card" style={{ padding: '20px', overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>{isRTL ? 'عنوان الجلسة' : 'Session'}</th>
                <th>{isRTL ? 'الكورس' : 'Course'}</th>
                <th>{isRTL ? 'النمط' : 'Mode'}</th>
                <th>{isRTL ? 'التاريخ والوقت' : 'Date & Time'}</th>
                <th>{isRTL ? 'المكان / الرابط' : 'Location / Link'}</th>
                {(user?.role === 'admin' || user?.role === 'instructor') && <th>QR</th>}
              </tr>
            </thead>
            <tbody>
              {sessions.map(s => (
                <tr key={s._id}>
                  <td><strong>{s.title}</strong></td>
                  <td>{s.course?.name}</td>
                  <td>{s.mode}</td>
                  <td>{new Date(s.date).toLocaleDateString()} ({s.startTime} - {s.endTime})</td>
                  <td>
                    {s.meetingLink && (
                      <a href={s.meetingLink} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '4px', marginInlineEnd: '8px' }}>
                        <Video size={14} /> Online
                      </a>
                    )}
                    {(s.location || s.hall?.name) && (
                      <span><MapPin size={14} style={{ display: 'inline' }} /> {s.hall?.name || s.location}</span>
                    )}
                  </td>
                  {(user?.role === 'admin' || user?.role === 'instructor') && (
                    <td>
                      <button className="secondary-btn" style={{ padding: '6px 10px', fontSize: '0.8rem' }} onClick={() => generateQr(s._id)}>
                        <QrCode size={14} /> QR
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* QR Modal */}
      <Modal isOpen={!!qrResult} onClose={() => setQrResult(null)} title={isRTL ? 'رمز الحضور المؤقت (QR)' : 'Session Attendance QR'}>
        {qrResult && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ background: 'white', padding: '16px', borderRadius: '16px', display: 'inline-block', marginBottom: '16px' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrResult.qrToken)}`}
                alt="Session QR"
                style={{ width: '200px', height: '200px' }}
              />
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
              {isRTL ? 'صالح حتى:' : 'Expires at:'} {new Date(qrResult.expiresAt).toLocaleTimeString()}
            </p>
            <input type="text" readOnly value={qrResult.qrToken} onClick={e => e.target.select()} />
          </div>
        )}
      </Modal>

      {/* Create Batch Modal */}
      <Modal isOpen={isBatchModal} onClose={() => setIsBatchModal(false)} title={isRTL ? 'إنشاء دفعة جديدة' : 'Create Batch'}>
        <form onSubmit={handleCreateBatch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <input required placeholder={isRTL ? 'اسم الدفعة' : 'Batch Name'} value={batchForm.name} onChange={e => setBatchForm({ ...batchForm, name: e.target.value })} />
          <select required value={batchForm.course} onChange={e => setBatchForm({ ...batchForm, course: e.target.value })}>
            <option value="">{isRTL ? 'اختر الكورس' : 'Select Course'}</option>
            {courses.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <select value={batchForm.mode} onChange={e => setBatchForm({ ...batchForm, mode: e.target.value })}>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <input type="number" min="1" value={batchForm.capacity} onChange={e => setBatchForm({ ...batchForm, capacity: Number(e.target.value) })} placeholder="Capacity" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <input type="date" value={batchForm.startDate} onChange={e => setBatchForm({ ...batchForm, startDate: e.target.value })} />
            <input type="date" value={batchForm.endDate} onChange={e => setBatchForm({ ...batchForm, endDate: e.target.value })} />
          </div>
          <input placeholder={isRTL ? 'رابط الأونلاين (اختياري)' : 'Meeting Link (optional)'} value={batchForm.meetingLink} onChange={e => setBatchForm({ ...batchForm, meetingLink: e.target.value })} />
          <button type="submit" className="primary-btn">{isRTL ? 'حفظ الدفعة' : 'Save Batch'}</button>
        </form>
      </Modal>

      {/* Create Session Modal */}
      <Modal isOpen={isSessionModal} onClose={() => setIsSessionModal(false)} title={isRTL ? 'جدولة جلسة تدريبية' : 'Schedule Training Session'}>
        <form onSubmit={handleCreateSession} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <input required placeholder={isRTL ? 'عنوان الجلسة' : 'Session Title'} value={sessionForm.title} onChange={e => setSessionForm({ ...sessionForm, title: e.target.value })} />
          <select required value={sessionForm.course} onChange={e => setSessionForm({ ...sessionForm, course: e.target.value })}>
            <option value="">{isRTL ? 'اختر الكورس' : 'Select Course'}</option>
            {courses.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <select value={sessionForm.mode} onChange={e => setSessionForm({ ...sessionForm, mode: e.target.value })}>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <input type="date" required value={sessionForm.date} onChange={e => setSessionForm({ ...sessionForm, date: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <input type="time" required value={sessionForm.startTime} onChange={e => setSessionForm({ ...sessionForm, startTime: e.target.value })} />
            <input type="time" required value={sessionForm.endTime} onChange={e => setSessionForm({ ...sessionForm, endTime: e.target.value })} />
          </div>
          <input placeholder={isRTL ? 'القاعة / المكان' : 'Classroom / Location'} value={sessionForm.location} onChange={e => setSessionForm({ ...sessionForm, location: e.target.value })} />
          <input placeholder={isRTL ? 'رابط الاجتماع الأونلاين' : 'Online Meeting Link'} value={sessionForm.meetingLink} onChange={e => setSessionForm({ ...sessionForm, meetingLink: e.target.value })} />
          <button type="submit" className="primary-btn">{isRTL ? 'إنشاء الجلسة' : 'Create Session'}</button>
        </form>
      </Modal>

      {/* Enroll in Batch Modal */}
      <Modal isOpen={isEnrollModal} onClose={() => setIsEnrollModal(false)} title={selectedBatch?.name || 'Enroll'}>
        <form onSubmit={handleEnrollBatch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <select required value={enrollStudentId} onChange={e => setEnrollStudentId(e.target.value)}>
            <option value="">{isRTL ? 'اختر الطالب' : 'Select Student'}</option>
            {students.map(st => <option key={st._id} value={st._id}>{st.name} ({st.studentCode || st.phone})</option>)}
          </select>
          <button type="submit" className="primary-btn">{isRTL ? 'تأكيد التسجيل' : 'Confirm Enrollment'}</button>
        </form>
      </Modal>
    </div>
  );
};

export default Batches;
