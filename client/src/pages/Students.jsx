import React, { useState, useEffect } from 'react';
import api from '../api';
import { UserPlus, Search, Edit2, Trash2, Mail, Phone, BookOpen, FileText, QrCode, Printer, X, ShieldCheck, History, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Modal from '../components/Modal';

const emptyForm = {
  name: '',
  email: '',
  phone: '',
  password: '',
  nationalId: '',
  dateOfBirth: '',
  gender: '',
  birthGovernorate: '',
  birthGovernorateCode: '',
  parentPhone: '',
  address: '',
  educationalLevel: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  studentStatus: 'active',
  adminNotes: '',
  profileImage: ''
};

const Students = () => {
  const { t, i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [selectedStudentForCard, setSelectedStudentForCard] = useState(null);
  const [digitalCardData, setDigitalCardData] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [formData, setFormData] = useState(emptyForm);
  const [nidInfo, setNidInfo] = useState(null);
  const [nidError, setNidError] = useState('');

  useEffect(() => {
    fetchStudents();
    fetchCourses();
  }, []);

  const fetchStudents = async () => {
    try {
      const res = await api.get('/users?role=student');
      setStudents(res.data);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const res = await api.get('/courses');
      setCourses(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleNationalIdChange = async (value) => {
    const cleaned = value.replace(/\D/g, '').slice(0, 14);
    setFormData(prev => ({ ...prev, nationalId: cleaned }));
    setNidError('');
    setNidInfo(null);

    if (cleaned.length === 14) {
      try {
        const res = await api.post('/users/parse-national-id', {
          nationalId: cleaned,
          excludeUserId: editingStudent?._id
        });
        setNidInfo(res.data);
        const d = res.data.data;
        setFormData(prev => ({
          ...prev,
          nationalId: cleaned,
          dateOfBirth: d.dateOfBirth,
          gender: d.gender,
          birthGovernorate: d.birthGovernorate,
          birthGovernorateCode: d.governorateCode
        }));
      } catch (err) {
        setNidError(err.response?.data?.error || 'الرقم القومي غير صحيح / Invalid National ID');
      }
    } else if (cleaned.length > 0) {
      setNidError(isRTL ? `الرقم القومي يجب أن يكون 14 رقماً (${cleaned.length}/14)` : `Must be 14 digits (${cleaned.length}/14)`);
    }
  };

  const handleEdit = (student) => {
    setEditingStudent(student);
    setNidInfo(null);
    setNidError('');
    setFormData({
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      password: '',
      nationalId: '',
      dateOfBirth: student.dateOfBirth ? new Date(student.dateOfBirth).toISOString().slice(0, 10) : '',
      gender: student.gender || '',
      birthGovernorate: student.birthGovernorate || '',
      birthGovernorateCode: student.birthGovernorateCode || '',
      parentPhone: student.parentPhone || '',
      address: student.address || '',
      educationalLevel: student.educationalLevel || '',
      joiningDate: student.joiningDate ? new Date(student.joiningDate).toISOString().slice(0, 10) : '',
      studentStatus: student.studentStatus || 'active',
      adminNotes: student.adminNotes || '',
      profileImage: student.profileImage || ''
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (nidError || nidInfo?.isDuplicate) {
      alert(nidError || (isRTL ? 'الرقم القومي مسجل لطالب آخر بالفعل' : 'Duplicate National ID'));
      return;
    }
    try {
      const payload = { ...formData };
      if (!payload.nationalId) delete payload.nationalId;
      if (editingStudent) {
        await api.put(`/users/${editingStudent._id}`, payload);
      } else {
        await api.post('/users', { ...payload, role: 'student' });
      }
      setIsModalOpen(false);
      setEditingStudent(null);
      setFormData(emptyForm);
      setNidInfo(null);
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Action failed');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm(t('students.actions.confirmDelete'))) {
      try {
        await api.delete(`/users/${id}`);
        fetchStudents();
      } catch (err) {
        alert('Delete failed');
      }
    }
  };

  const openEnrollModal = (student) => {
    setSelectedStudent(student);
    setEnrolledCourses(student.enrolledCourses?.map(c => c._id || c) || []);
    setIsEnrollModalOpen(true);
  };

  const handleEnrollToggle = (courseId) => {
    setEnrolledCourses(prev =>
      prev.includes(courseId)
        ? prev.filter(id => id !== courseId)
        : [...prev, courseId]
    );
  };

  const saveEnrollment = async () => {
    try {
      await api.put(`/users/${selectedStudent._id}/enroll`, { courses: enrolledCourses });
      setIsEnrollModalOpen(false);
      fetchStudents();
    } catch (err) {
      alert('Enrollment failed');
    }
  };

  const openDigitalId = async (student) => {
    try {
      const res = await api.get(`/users/${student._id}/digital-id`);
      setDigitalCardData(res.data);
      setSelectedStudentForCard(student);
    } catch (err) {
      alert('Could not load digital ID');
    }
  };

  const filteredStudents = students.filter(student => {
    const matchesSearch =
      student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.phone.includes(searchTerm) ||
      (student.studentCode || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = !statusFilter || (student.studentStatus || 'active') === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (selectedStudentForCard && digitalCardData) {
    const verifyUrl = `${window.location.origin}/verify-id/${digitalCardData.qrToken}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(verifyUrl)}`;
    return (
      <div className="animate-fade-in no-print" style={{ padding: '20px' }}>
        <button onClick={() => { setSelectedStudentForCard(null); setDigitalCardData(null); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', marginBottom: '32px', background: 'none', border: 'none', cursor: 'pointer' }}>
          <X size={20} /> {t('common.close')}
        </button>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '40px' }}>
          <button className="primary-btn" onClick={() => window.print()}>
            <Printer size={18} /> {t('common.print')}
          </button>
        </div>

        <div className="id-card" style={{
          width: '430px',
          minHeight: '260px',
          margin: '0 auto',
          background: 'linear-gradient(135deg, #050508 0%, #12121a 100%)',
          borderRadius: '20px',
          border: '2px solid var(--primary)',
          padding: '24px',
          color: 'white',
          position: 'relative',
          display: 'flex',
          gap: '20px',
          direction: isRTL ? 'rtl' : 'ltr',
          fontFamily: 'Cairo, sans-serif',
          boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
          overflow: 'hidden'
        }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', color: 'var(--primary)', fontWeight: '800', marginBottom: '5px' }}>{isRTL ? 'بطاقة طالب رقمية' : 'Digital Student ID'}</h2>
              <div style={{ width: '40px', height: '2px', background: 'var(--primary)', marginBottom: '14px' }}></div>
            </div>

            <div>
              <p style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '4px' }}>{digitalCardData.name}</p>
              <p style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: '700' }}>{digitalCardData.studentCode}</p>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {digitalCardData.courses?.slice(0, 2).join(', ') || (isRTL ? 'طالب مسجل' : 'Enrolled Student')}
              </p>
              <span style={{ display: 'inline-block', marginTop: '6px', padding: '2px 10px', borderRadius: '100px', fontSize: '0.7rem', background: 'rgba(16,185,129,0.2)', color: '#10b981' }}>
                {digitalCardData.status}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} color="var(--primary)" />
              <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>SYSCA • {isRTL ? 'تحقق آمن' : 'Secure Verification'}</span>
            </div>
          </div>

          <div style={{ width: '125px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
            <div style={{ background: 'white', padding: '8px', borderRadius: '12px' }}>
              <img src={qrUrl} alt="QR Code" style={{ width: '104px', height: '104px' }} />
            </div>
            <span style={{ fontSize: '0.62rem', color: 'var(--text-dim)', textAlign: 'center' }}>Scan to Verify</span>
          </div>
        </div>

        <style>{`
          @media print {
            body * { visibility: hidden; }
            .id-card, .id-card * { visibility: visible; }
            .id-card { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(1.4); border: 2px solid #000 !important; background: #fff !important; color: #000 !important; }
            .no-print { display: none !important; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '12px' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: '800' }}>{t('students.title')}</h1>
        <button className="primary-btn" onClick={() => { setEditingStudent(null); setFormData(emptyForm); setNidInfo(null); setNidError(''); setIsModalOpen(true); }}>
          <UserPlus size={18} />
          {t('students.addNew')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '240px', position: 'relative' }}>
          <Search style={{ position: 'absolute', right: isRTL ? '16px' : 'auto', left: isRTL ? 'auto' : '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} size={20} />
          <input
            type="text"
            placeholder={t('students.searchPlaceholder')}
            style={{ paddingRight: isRTL ? '48px' : '16px', paddingLeft: isRTL ? '16px' : '48px' }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ width: '180px' }}>
          <option value="">{isRTL ? 'كل الحالات' : 'All Statuses'}</option>
          <option value="active">{isRTL ? 'نشط' : 'Active'}</option>
          <option value="pending">{isRTL ? 'قيد الانتظار' : 'Pending'}</option>
          <option value="suspended">{isRTL ? 'موقوف' : 'Suspended'}</option>
          <option value="graduated">{isRTL ? 'متخرج' : 'Graduated'}</option>
          <option value="inactive">{isRTL ? 'غير نشط' : 'Inactive'}</option>
        </select>
      </div>

      <div className="glass-card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>{t('students.table.name')}</th>
              <th>{t('students.table.contactInfo')}</th>
              <th>{isRTL ? 'الحالة' : 'Status'}</th>
              <th>{t('students.table.registrationDate')}</th>
              <th>{t('students.table.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" style={{ textAlign: 'center' }}>{t('common.loading')}</td></tr>
            ) : filteredStudents.length === 0 ? (
              <tr><td colSpan="5" style={{ textAlign: 'center' }}>{t('students.empty')}</td></tr>
            ) : filteredStudents.map(student => (
              <tr key={student._id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--primary-glow)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700' }}>
                      {student.name.charAt(0)}
                    </div>
                    <div>
                      <p style={{ fontWeight: '700' }}>{student.name}</p>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                        {student.studentCode || `ID: ${student._id.slice(-6).toUpperCase()}`}
                        {student.nationalIdMasked ? ` • ${student.nationalIdMasked}` : ''}
                      </p>
                    </div>
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                      <Phone size={14} color="var(--primary)" /> {student.phone}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      <Mail size={14} /> {student.email}
                    </div>
                  </div>
                </td>
                <td>
                  <span style={{
                    padding: '4px 10px',
                    borderRadius: '100px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    background: (student.studentStatus || 'active') === 'active' ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                    color: (student.studentStatus || 'active') === 'active' ? 'var(--success)' : 'var(--warning)'
                  }}>
                    {student.studentStatus || 'active'}
                  </span>
                </td>
                <td style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  {new Date(student.registrationDate || student.createdAt).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US')}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button title={isRTL ? 'السجل الشامل والخط الزمني' : 'Student History'} onClick={() => navigate(`/students/${student._id}/history`)} style={{ background: 'rgba(0, 245, 212, 0.12)', color: 'var(--primary)', padding: '8px', borderRadius: '8px' }}><History size={16} /></button>
                    <button title="Digital ID Card" onClick={() => openDigitalId(student)} style={{ background: 'rgba(0, 245, 212, 0.08)', color: 'var(--primary)', padding: '8px', borderRadius: '8px' }}><QrCode size={16} /></button>
                    <button title={t('students.enrollModal.title')} onClick={() => openEnrollModal(student)} style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--secondary)', padding: '8px', borderRadius: '8px' }}><BookOpen size={16} /></button>
                    <button title={t('common.edit')} onClick={() => handleEdit(student)} style={{ background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-muted)', padding: '8px', borderRadius: '8px' }}><Edit2 size={16} /></button>
                    <button title={t('students.actions.statement')} onClick={() => navigate(`/statement/student/${student._id}`)} style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--success)', padding: '8px', borderRadius: '8px' }}><FileText size={16} /></button>
                    <button title={t('common.delete')} onClick={() => handleDelete(student._id)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--error)', padding: '8px', borderRadius: '8px' }}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal with Egyptian National ID Intelligence */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingStudent ? t('students.modal.editTitle') : t('students.modal.addTitle')}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label>{isRTL ? 'الرقم القومي المصري (14 رقم - استخراج تلقائي للبيانات)' : 'Egyptian National ID (14 digits - Auto Extract)'}</label>
            <input
              type="text"
              maxLength={14}
              value={formData.nationalId}
              onChange={e => handleNationalIdChange(e.target.value)}
              placeholder={editingStudent?.nationalIdMasked ? `${editingStudent.nationalIdMasked} (${isRTL ? 'اتركه فارغاً للإبقاء' : 'leave blank to keep'})` : '29905140112358'}
            />
            {nidError && (
              <p style={{ color: 'var(--error)', fontSize: '0.82rem', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={14} /> {nidError}
              </p>
            )}
            {nidInfo?.valid && (
              <div style={{
                marginTop: '8px',
                padding: '12px',
                borderRadius: '10px',
                background: nidInfo.isDuplicate ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
                border: `1px solid ${nidInfo.isDuplicate ? 'var(--error)' : 'var(--success)'}`,
                fontSize: '0.82rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', marginBottom: '4px' }}>
                  <CheckCircle2 size={14} color={nidInfo.isDuplicate ? 'var(--error)' : 'var(--success)'} />
                  {nidInfo.isDuplicate
                    ? (isRTL ? `تحذير: الرقم القومي مسجل بالفعل باسم ${nidInfo.duplicateUser?.name}` : `Duplicate ID: already registered to ${nidInfo.duplicateUser?.name}`)
                    : (isRTL ? 'تم استخراج البيانات بنجاح (يرجى المراجعة قبل الحفظ):' : 'Extracted Info (review before saving):')}
                </div>
                <div>
                  {isRTL ? 'تاريخ الميلاد:' : 'DOB:'} <strong>{nidInfo.data.dateOfBirth}</strong> ({nidInfo.data.age} {isRTL ? 'سنة' : 'yrs'}) •
                  {' '}{isRTL ? 'النوع:' : 'Gender:'} <strong>{nidInfo.data.gender === 'male' ? (isRTL ? 'ذكر' : 'Male') : (isRTL ? 'أنثى' : 'Female')}</strong> •
                  {' '}{isRTL ? 'المحافظة:' : 'Governorate:'} <strong>{nidInfo.data.birthGovernorate} ({nidInfo.data.governorateCode})</strong>
                </div>
              </div>
            )}
          </div>

          <div>
            <label>{t('students.modal.labels.fullName')}</label>
            <input type="text" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder={t('students.modal.placeholders.name')} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label>{t('students.modal.labels.email')}</label>
              <input type="email" required value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} placeholder={t('students.modal.placeholders.email')} />
            </div>
            <div>
              <label>{t('students.modal.labels.phone')}</label>
              <input type="text" required value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} placeholder={t('students.modal.placeholders.phone')} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
            <div>
              <label>{isRTL ? 'تاريخ الميلاد' : 'Date of Birth'}</label>
              <input type="date" value={formData.dateOfBirth} onChange={e => setFormData({ ...formData, dateOfBirth: e.target.value })} />
            </div>
            <div>
              <label>{isRTL ? 'النوع' : 'Gender'}</label>
              <select value={formData.gender} onChange={e => setFormData({ ...formData, gender: e.target.value })}>
                <option value="">{isRTL ? 'اختر' : 'Select'}</option>
                <option value="male">{isRTL ? 'ذكر' : 'Male'}</option>
                <option value="female">{isRTL ? 'أنثى' : 'Female'}</option>
              </select>
            </div>
            <div>
              <label>{isRTL ? 'محافظة الميلاد' : 'Birth Governorate'}</label>
              <input type="text" value={formData.birthGovernorate} onChange={e => setFormData({ ...formData, birthGovernorate: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label>{isRTL ? 'هاتف ولي الأمر' : 'Parent Phone'}</label>
              <input type="text" value={formData.parentPhone} onChange={e => setFormData({ ...formData, parentPhone: e.target.value })} />
            </div>
            <div>
              <label>{isRTL ? 'المؤهل الدراسي' : 'Educational Level'}</label>
              <input type="text" value={formData.educationalLevel} onChange={e => setFormData({ ...formData, educationalLevel: e.target.value })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label>{isRTL ? 'تاريخ الانضمام للأكاديمية' : 'Joining Date'}</label>
              <input type="date" value={formData.joiningDate} onChange={e => setFormData({ ...formData, joiningDate: e.target.value })} />
            </div>
            <div>
              <label>{isRTL ? 'حالة الطالب' : 'Student Status'}</label>
              <select value={formData.studentStatus} onChange={e => setFormData({ ...formData, studentStatus: e.target.value })}>
                <option value="active">{isRTL ? 'نشط' : 'Active'}</option>
                <option value="pending">{isRTL ? 'قيد الانتظار' : 'Pending'}</option>
                <option value="suspended">{isRTL ? 'موقوف' : 'Suspended'}</option>
                <option value="graduated">{isRTL ? 'متخرج' : 'Graduated'}</option>
                <option value="inactive">{isRTL ? 'غير نشط' : 'Inactive'}</option>
              </select>
            </div>
          </div>

          <div>
            <label>{isRTL ? 'العنوان' : 'Address'}</label>
            <input type="text" value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} />
          </div>

          <div>
            <label>{isRTL ? 'ملاحظات إدارية' : 'Administrative Notes'}</label>
            <textarea rows={2} value={formData.adminNotes} onChange={e => setFormData({ ...formData, adminNotes: e.target.value })} />
          </div>

          <div>
            <label>{t('students.modal.labels.password')}</label>
            <input type="password" required={!editingStudent} value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} placeholder={t('students.modal.placeholders.password')} />
          </div>

          <button type="submit" className="primary-btn" style={{ width: '100%', marginTop: '6px' }}>
            {editingStudent ? t('students.modal.updateBtn') : t('students.modal.saveBtn')}
          </button>
        </form>
      </Modal>

      {/* Enrollment Modal */}
      <Modal isOpen={isEnrollModalOpen} onClose={() => setIsEnrollModalOpen(false)} title={t('students.enrollModal.title', { name: selectedStudent?.name })}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px' }}>
            {courses.map(course => (
              <label key={course._id} style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                background: 'var(--glass)',
                borderRadius: '12px',
                border: '1px solid',
                borderColor: enrolledCourses.includes(course._id) ? 'var(--primary)' : 'var(--card-border)',
                cursor: 'pointer'
              }}>
                <span style={{ fontWeight: '600' }}>{course.name}</span>
                <input
                  type="checkbox"
                  checked={enrolledCourses.includes(course._id)}
                  onChange={() => handleEnrollToggle(course._id)}
                  style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                />
              </label>
            ))}
          </div>
          <button onClick={saveEnrollment} className="primary-btn" style={{ width: '100%' }}>
            {t('students.enrollModal.saveBtn')}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default Students;
