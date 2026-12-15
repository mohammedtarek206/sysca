import React, { useState, useEffect, useContext } from 'react';
import api from '../api';
import { AuthContext } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import Modal from '../components/Modal';
import { FileText, Plus, Upload, CheckCircle2, Clock } from 'lucide-react';

const Assignments = () => {
  const { user } = useContext(AuthContext);
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';

  const [assignments, setAssignments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitModal, setSubmitModal] = useState(null);
  const [submissionsModal, setSubmissionsModal] = useState(null);
  const [submissions, setSubmissions] = useState([]);

  const [form, setForm] = useState({ title: '', description: '', course: '', deadline: '', maxScore: 100 });
  const [subForm, setSubForm] = useState({ fileUrl: '', projectLink: '', notes: '' });
  const [gradeInputs, setGradeInputs] = useState({});

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [aRes, cRes] = await Promise.all([api.get('/assignments'), api.get('/courses')]);
      setAssignments(aRes.data);
      setCourses(cRes.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/assignments', form);
      setIsCreateOpen(false);
      setForm({ title: '', description: '', course: '', deadline: '', maxScore: 100 });
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed');
    }
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/assignments/${submitModal._id}/submit`, subForm);
      setSubmitModal(null);
      setSubForm({ fileUrl: '', projectLink: '', notes: '' });
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Submission failed');
    }
  };

  const openSubmissions = async (assignment) => {
    setSubmissionsModal(assignment);
    try {
      const res = await api.get(`/assignments/${assignment._id}/submissions`);
      setSubmissions(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleGrade = async (subId) => {
    const g = gradeInputs[subId] || {};
    try {
      await api.put(`/assignments/submissions/${subId}/grade`, { score: g.score, feedback: g.feedback });
      openSubmissions(submissionsModal);
    } catch (err) {
      alert('Grading failed');
    }
  };

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: '800' }}>{isRTL ? 'الواجبات والمهام' : 'Assignments'}</h1>
        {(user?.role === 'admin' || user?.role === 'instructor') && (
          <button className="primary-btn" onClick={() => setIsCreateOpen(true)}>
            <Plus size={18} /> {isRTL ? 'إضافة واجب' : 'New Assignment'}
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
        {assignments.length === 0 ? (
          <div className="glass-card" style={{ padding: '40px', textAlign: 'center', gridColumn: '1 / -1' }}>
            {isRTL ? 'لا توجد واجبات حالياً' : 'No assignments yet'}
          </div>
        ) : assignments.map(a => (
          <div key={a._id} className="glass-card" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ color: 'var(--primary)', fontSize: '0.82rem', fontWeight: '700' }}>{a.course?.name}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Max: {a.maxScore}</span>
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '8px' }}>{a.title}</h3>
            {a.description && <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '12px' }}>{a.description}</p>}
            <p style={{ fontSize: '0.82rem', color: 'var(--warning)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={14} /> {isRTL ? 'الموعد النهائي:' : 'Deadline:'} {new Date(a.deadline).toLocaleDateString()}
            </p>

            {user?.role === 'student' ? (
              a.mySubmission ? (
                <div style={{ padding: '10px', borderRadius: '10px', background: 'rgba(16,185,129,0.1)', fontSize: '0.85rem' }}>
                  <CheckCircle2 size={14} color="var(--success)" style={{ display: 'inline', marginInlineEnd: '6px' }} />
                  {isRTL ? 'تم التسليم' : 'Submitted'} ({a.mySubmission.status})
                  {a.mySubmission.score !== undefined && <strong> • {a.mySubmission.score}/{a.maxScore}</strong>}
                  {a.mySubmission.feedback && <p style={{ marginTop: '4px', color: 'var(--text-muted)' }}>{a.mySubmission.feedback}</p>}
                </div>
              ) : (
                <button className="primary-btn" style={{ width: '100%' }} onClick={() => setSubmitModal(a)}>
                  <Upload size={16} /> {isRTL ? 'تسليم الواجب' : 'Submit Assignment'}
                </button>
              )
            ) : (
              <button className="secondary-btn" style={{ width: '100%' }} onClick={() => openSubmissions(a)}>
                <FileText size={16} /> {isRTL ? 'عرض التسليمات والتقييم' : 'View Submissions & Grade'}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Create Assignment Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title={isRTL ? 'إنشاء واجب جديد' : 'Create Assignment'}>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <input required placeholder={isRTL ? 'عنوان الواجب' : 'Title'} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          <select required value={form.course} onChange={e => setForm({ ...form, course: e.target.value })}>
            <option value="">{isRTL ? 'اختر الكورس' : 'Select Course'}</option>
            {courses.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <textarea rows={3} placeholder={isRTL ? 'الوصف والتعليمات' : 'Description'} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <input type="date" required value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} />
            <input type="number" required value={form.maxScore} onChange={e => setForm({ ...form, maxScore: Number(e.target.value) })} placeholder="Max Score" />
          </div>
          <button type="submit" className="primary-btn">{isRTL ? 'نشر الواجب' : 'Publish Assignment'}</button>
        </form>
      </Modal>

      {/* Student Submit Modal */}
      <Modal isOpen={!!submitModal} onClose={() => setSubmitModal(null)} title={submitModal?.title || 'Submit'}>
        <form onSubmit={handleSubmitWork} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <input placeholder={isRTL ? 'رابط الملف (Google Drive / PDF)' : 'File URL'} value={subForm.fileUrl} onChange={e => setSubForm({ ...subForm, fileUrl: e.target.value })} />
          <input placeholder={isRTL ? 'رابط المشروع (GitHub / Live URL)' : 'Project Link'} value={subForm.projectLink} onChange={e => setSubForm({ ...subForm, projectLink: e.target.value })} />
          <textarea rows={3} placeholder={isRTL ? 'ملاحظات الطالب' : 'Notes'} value={subForm.notes} onChange={e => setSubForm({ ...subForm, notes: e.target.value })} />
          <button type="submit" className="primary-btn">{isRTL ? 'إرسال التسليم' : 'Submit'}</button>
        </form>
      </Modal>

      {/* Grade Submissions Modal */}
      <Modal isOpen={!!submissionsModal} onClose={() => setSubmissionsModal(null)} title={submissionsModal?.title || 'Submissions'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {submissions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد تسليمات بعد' : 'No submissions yet'}</p>
          ) : submissions.map(sub => (
            <div key={sub._id} style={{ padding: '14px', borderRadius: '12px', background: 'var(--glass)', border: '1px solid var(--card-border)' }}>
              <p style={{ fontWeight: '700' }}>{sub.student?.name} ({sub.status})</p>
              {sub.fileUrl && <a href={sub.fileUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', fontSize: '0.85rem', display: 'block' }}>File: {sub.fileUrl}</a>}
              {sub.projectLink && <a href={sub.projectLink} target="_blank" rel="noreferrer" style={{ color: 'var(--secondary)', fontSize: '0.85rem', display: 'block' }}>Project: {sub.projectLink}</a>}
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                <input
                  type="number"
                  placeholder="Score"
                  defaultValue={sub.score}
                  style={{ width: '90px' }}
                  onChange={e => setGradeInputs(prev => ({ ...prev, [sub._id]: { ...prev[sub._id], score: e.target.value } }))}
                />
                <input
                  type="text"
                  placeholder={isRTL ? 'ملاحظات التقييم' : 'Feedback'}
                  defaultValue={sub.feedback}
                  onChange={e => setGradeInputs(prev => ({ ...prev, [sub._id]: { ...prev[sub._id], feedback: e.target.value } }))}
                />
                <button className="primary-btn" style={{ padding: '8px 14px' }} onClick={() => handleGrade(sub._id)}>
                  {isRTL ? 'حفظ' : 'Grade'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};

export default Assignments;
