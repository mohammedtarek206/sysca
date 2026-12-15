import React, { useContext, useState, useEffect } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';
import {
  Users, GraduationCap, BookOpen, DollarSign, TrendingUp, Calendar,
  CheckSquare, FileText, CreditCard, ArrowUpRight, Clock, Award,
  QrCode, Layers, Activity, Trophy
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AuthContext } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';

const StatCard = ({ title, value, icon, color, subtext, onClick }) => (
  <div
    className="glass-card animate-fade-in"
    style={{
      padding: '22px',
      flex: '1 1 210px',
      cursor: onClick ? 'pointer' : 'default',
      position: 'relative',
      overflow: 'hidden'
    }}
    onClick={onClick}
  >
    <div style={{
      position: 'absolute', top: '-20px', right: '-20px', width: '70px', height: '70px',
      background: color, filter: 'blur(35px)', opacity: 0.15, zIndex: 0
    }} />
    <div style={{ position: 'relative', zIndex: 1 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <div style={{
          color, background: `${color}15`, padding: '10px', borderRadius: '12px',
          display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${color}25`
        }}>{icon}</div>
        {subtext && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600' }}>{subtext}</span>}
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', fontWeight: '500', marginBottom: '6px' }}>{title}</p>
      <h2 style={{ fontSize: '1.7rem', fontWeight: '800', letterSpacing: '-0.02em' }}>{value}</h2>
    </div>
  </div>
);

const Dashboard = () => {
  const { t, i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [stats, setStats] = useState({});
  const [filters, setFilters] = useState({ startDate: '', endDate: '', studentStatus: '' });
  const [portalData, setPortalData] = useState(null);
  const [qrInput, setQrInput] = useState('');
  const [qrMessage, setQrMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  const fetchDashboardData = async (activeFilters = filters) => {
    if (!user) return;
    try {
      setLoading(true);
      if (user.role === 'admin') {
        const params = new URLSearchParams();
        if (activeFilters.startDate) params.set('startDate', activeFilters.startDate);
        if (activeFilters.endDate) params.set('endDate', activeFilters.endDate);
        if (activeFilters.studentStatus) params.set('studentStatus', activeFilters.studentStatus);
        const res = await api.get(`/stats?${params.toString()}`);
        setStats(res.data);
      } else if (user.role === 'instructor') {
        const res = await api.get('/portal/trainer');
        setPortalData(res.data);
      } else if (user.role === 'student') {
        const res = await api.get('/portal/student');
        setPortalData(res.data);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQrCheckin = async (e) => {
    e.preventDefault();
    if (!qrInput.trim()) return;
    try {
      const res = await api.post('/attendance/qr-checkin', { qrToken: qrInput.trim() });
      setQrMessage(res.data.message);
      setQrInput('');
      fetchDashboardData();
    } catch (err) {
      setQrMessage(err.response?.data?.message || 'Check-in failed');
    }
  };

  const renderAdminDashboard = () => (
    <>
      {/* Analytics Filter Bar */}
      <div className="glass-card" style={{ padding: '16px 20px', marginBottom: '24px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--primary)' }}>
          {isRTL ? 'تصفية التحليلات:' : 'Analytics Filters:'}
        </span>
        <input
          type="date"
          value={filters.startDate}
          onChange={e => setFilters(f => ({ ...f, startDate: e.target.value }))}
          style={{ width: '160px', padding: '8px 12px' }}
        />
        <input
          type="date"
          value={filters.endDate}
          onChange={e => setFilters(f => ({ ...f, endDate: e.target.value }))}
          style={{ width: '160px', padding: '8px 12px' }}
        />
        <select
          value={filters.studentStatus}
          onChange={e => setFilters(f => ({ ...f, studentStatus: e.target.value }))}
          style={{ width: '160px', padding: '8px 12px' }}
        >
          <option value="">{isRTL ? 'كل حالات الطلاب' : 'All Student Status'}</option>
          <option value="active">{isRTL ? 'نشط' : 'Active'}</option>
          <option value="graduated">{isRTL ? 'متخرج' : 'Graduated'}</option>
          <option value="pending">{isRTL ? 'قيد الانتظار' : 'Pending'}</option>
        </select>
        <button className="primary-btn" style={{ padding: '8px 16px' }} onClick={() => fetchDashboardData(filters)}>
          {isRTL ? 'تطبيق' : 'Apply'}
        </button>
      </div>

      {/* Primary KPIs */}
      <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <StatCard title={t('dashboard.totalStudents')} value={stats.totalStudents || 0} subtext={`${isRTL ? 'نشط:' : 'Active:'} ${stats.activeStudents || 0}`} icon={<Users size={22} />} color="var(--primary)" onClick={() => navigate('/students')} />
        <StatCard title={isRTL ? 'الدفعات والكورسات' : 'Courses & Batches'} value={`${stats.activeCourses || 0} / ${stats.activeBatches || 0}`} subtext={`${isRTL ? 'المدربون:' : 'Trainers:'} ${stats.totalTrainers || 0}`} icon={<BookOpen size={22} />} color="var(--secondary)" onClick={() => navigate('/batches')} />
        <StatCard title={isRTL ? 'نسبة الحضور' : 'Attendance Rate'} value={`${stats.attendanceStats?.rate || 0}%`} subtext={`${isRTL ? 'إتمام:' : 'Completion:'} ${stats.courseCompletionRate || 0}%`} icon={<CheckSquare size={22} />} color="var(--accent)" onClick={() => navigate('/attendance')} />
        <StatCard title={isRTL ? 'الإيرادات المحصلة' : 'Collected Revenue'} value={`${(stats.collectedRevenue || 0).toLocaleString()} ${t('common.currency')}`} subtext={`${isRTL ? 'مستحقات:' : 'Due:'} ${(stats.outstandingBalances || 0).toLocaleString()}`} icon={<DollarSign size={22} />} color="var(--success)" onClick={() => navigate('/payments')} />
      </div>

      {/* Secondary KPIs */}
      <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '28px' }}>
        <StatCard title={isRTL ? 'تسجيلات جديدة' : 'New Registrations'} value={stats.newRegistrations || 0} icon={<ArrowUpRight size={20} />} color="var(--primary)" />
        <StatCard title={isRTL ? 'الطلاب الخريجون' : 'Completed Students'} value={stats.completedStudents || 0} icon={<Award size={20} />} color="var(--success)" />
        <StatCard title={isRTL ? 'مصروفات الأكاديمية' : 'Academy Expenses'} value={`${(stats.academyExpenses || 0).toLocaleString()} ${t('common.currency')}`} icon={<CreditCard size={20} />} color="var(--warning)" onClick={() => navigate('/expenses')} />
        <StatCard title={isRTL ? 'متوسط الأداء الأكاديمي' : 'Avg Student Score'} value={`${stats.studentPerformance || 0}%`} icon={<GraduationCap size={20} />} color="var(--secondary)" onClick={() => navigate('/exams')} />
      </div>

      {/* Real Revenue Chart + Quick Links */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
        <div className="glass-card" style={{ padding: '28px', minHeight: '340px' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '20px' }}>
            {isRTL ? 'الإيرادات الشهرية الفعلية' : 'Actual Monthly Revenue'}
          </h3>
          {stats.monthlyTrend && stats.monthlyTrend.length > 0 ? (
            <div style={{ width: '100%', height: '240px' }}>
              <ResponsiveContainer>
                <AreaChart data={stats.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="month" stroke="var(--text-muted)" />
                  <YAxis stroke="var(--text-muted)" />
                  <Tooltip />
                  <Area type="monotone" dataKey="revenue" stroke="#00f5d4" fill="rgba(0,245,212,0.2)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ height: '220px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dim)' }}>
              <TrendingUp size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
              <p>{isRTL ? 'لا توجد بيانات مدفوعات مسجلة في هذه الفترة بعد' : 'No payment records in this period yet'}</p>
            </div>
          )}
        </div>

        <div className="glass-card" style={{ padding: '28px' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '20px' }}>{t('dashboard.quickLinks')}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {[
              { label: isRTL ? 'إدارة الطلاب' : 'Students', path: '/students', icon: <Users size={18} /> },
              { label: isRTL ? 'الدفعات والجلسات' : 'Batches & Sessions', path: '/batches', icon: <Layers size={18} /> },
              { label: isRTL ? 'الواجبات' : 'Assignments', path: '/assignments', icon: <FileText size={18} /> },
              { label: isRTL ? 'التقارير المالية' : 'Financial Reports', path: '/reports', icon: <DollarSign size={18} /> },
              { label: isRTL ? 'سجل التدقيق والأمان' : 'Audit Logs', path: '/audit-logs', icon: <Activity size={18} /> },
              { label: isRTL ? 'لوحة الشرف والنقاط' : 'Leaderboard', path: '/gamification', icon: <Trophy size={18} /> }
            ].map((item, idx) => (
              <button key={idx} className="secondary-btn" onClick={() => navigate(item.path)} style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'flex-start', padding: '14px' }}>
                {item.icon} <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  const renderTrainerDashboard = () => {
    const s = portalData?.stats || {};
    return (
      <>
        <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '28px' }}>
          <StatCard title={isRTL ? 'الكورسات المسندة' : 'Assigned Courses'} value={s.coursesCount || 0} icon={<BookOpen size={22} />} color="var(--primary)" onClick={() => navigate('/courses')} />
          <StatCard title={isRTL ? 'الدفعات المسندة' : 'Assigned Batches'} value={s.batchesCount || 0} icon={<Layers size={22} />} color="var(--secondary)" onClick={() => navigate('/batches')} />
          <StatCard title={isRTL ? 'طلابي' : 'My Students'} value={s.studentsCount || 0} icon={<Users size={22} />} color="var(--success)" />
          <StatCard title={isRTL ? 'واجبات بانتظار التقييم' : 'Pending Grading'} value={s.pendingGradingCount || 0} icon={<FileText size={22} />} color="var(--warning)" onClick={() => navigate('/assignments')} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px' }}>{isRTL ? 'الجلسات القادمة' : 'Upcoming Sessions'}</h3>
            {(portalData?.upcomingSessions || []).length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد جلسات قادمة' : 'No upcoming sessions'}</p>
            ) : portalData.upcomingSessions.map(sess => (
              <div key={sess._id} style={{ padding: '12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <p style={{ fontWeight: '700' }}>{sess.title}</p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{sess.course?.name} • {sess.mode}</p>
                </div>
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)' }}>
                  {new Date(sess.date).toLocaleDateString()} ({sess.startTime})
                </span>
              </div>
            ))}
          </div>

          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px' }}>{isRTL ? 'قائمة طلابي (بيانات أكاديمية)' : 'My Students'}</h3>
            {(portalData?.students || []).slice(0, 8).map(st => (
              <div key={st._id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontWeight: '700' }}>{st.name}</p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{st.studentCode || '—'}</p>
                </div>
                <button className="secondary-btn" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => navigate(`/students/${st._id}/history`)}>
                  {isRTL ? 'الأداء والملاحظات' : 'Performance'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  const renderStudentDashboard = () => {
    const s = portalData?.stats || {};
    const st = portalData?.student || {};
    return (
      <>
        <div className="glass-card" style={{ padding: '20px 24px', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <p style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: '700' }}>
              {st.studentCode || `ID: ${user?.id?.slice(-6).toUpperCase()}`} • {isRTL ? 'تاريخ الانضمام:' : 'Joined:'} {st.joiningDate ? new Date(st.joiningDate).toLocaleDateString() : '—'}
            </p>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              {isRTL ? 'النقاط:' : 'Points:'} <strong>{st.points || 0}</strong> • {isRTL ? 'المستوى:' : 'Level:'} <strong>{st.level || 1}</strong>
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="secondary-btn" onClick={() => navigate(`/students/${user.id}/history`)}>
              <Activity size={16} /> {isRTL ? 'رحلتي الأكاديمية' : 'Academy Journey'}
            </button>
            <button className="primary-btn" onClick={() => navigate('/gamification')}>
              <Trophy size={16} /> {isRTL ? 'الإنجازات' : 'Achievements'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '24px' }}>
          <StatCard title={isRTL ? 'الكورسات النشطة' : 'Active Courses'} value={s.activeCourses || 0} subtext={`${isRTL ? 'المكتملة:' : 'Completed:'} ${s.completedCourses || 0}`} icon={<BookOpen size={22} />} color="var(--primary)" />
          <StatCard title={isRTL ? 'نسبة الحضور' : 'Attendance'} value={`${s.attendancePercentage || 0}%`} subtext={`${s.totalTrainingHours || 0} ${isRTL ? 'ساعة تدريب' : 'hrs'}`} icon={<CheckSquare size={22} />} color="var(--success)" />
          <StatCard title={isRTL ? 'الأداء الأكاديمي' : 'Academic Score'} value={`${s.academicPerformance || 0}%`} icon={<GraduationCap size={22} />} color="var(--secondary)" onClick={() => navigate('/exams')} />
          <StatCard title={isRTL ? 'الرصيد المتبقي' : 'Outstanding Balance'} value={`${(s.outstandingBalance || 0).toLocaleString()} ${t('common.currency')}`} icon={<CreditCard size={22} />} color="var(--warning)" onClick={() => navigate(`/statement/student/${user.id}`)} />
        </div>

        {/* QR Attendance Check-in & Upcoming Sessions */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px', marginBottom: '24px' }}>
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <QrCode size={20} color="var(--primary)" /> {isRTL ? 'تسجيل الحضور برمز QR' : 'QR Attendance Check-in'}
            </h3>
            <form onSubmit={handleQrCheckin} style={{ display: 'flex', gap: '10px' }}>
              <input
                type="text"
                value={qrInput}
                onChange={e => setQrInput(e.target.value)}
                placeholder={isRTL ? 'الصق رمز الحضور هنا...' : 'Paste session QR token...'}
              />
              <button type="submit" className="primary-btn" style={{ whiteSpace: 'nowrap' }}>
                {isRTL ? 'تسجيل' : 'Check In'}
              </button>
            </form>
            {qrMessage && <p style={{ marginTop: '10px', fontSize: '0.88rem', color: 'var(--primary)' }}>{qrMessage}</p>}
          </div>

          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '12px' }}>{isRTL ? 'الجلسات القادمة' : 'Upcoming Sessions'}</h3>
            {(portalData?.upcomingSessions || []).length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد جلسات مجدولة قريباً' : 'No upcoming sessions'}</p>
            ) : portalData.upcomingSessions.map(sess => (
              <div key={sess._id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <p style={{ fontWeight: '700' }}>{sess.title}</p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{sess.course?.name} • {sess.mode}</p>
                </div>
                <span style={{ fontSize: '0.82rem', color: 'var(--primary)' }}>{new Date(sess.date).toLocaleDateString()} {sess.startTime}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="glass-card" style={{ padding: '24px' }}>
          <h3 style={{ marginBottom: '12px' }}>{isRTL ? 'أحدث الأنشطة' : 'Recent Activities'}</h3>
          {(portalData?.recentActivities || []).length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد أنشطة حديثة' : 'No recent activities'}</p>
          ) : portalData.recentActivities.map((act, i) => (
            <div key={i} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
              <span>{act.title}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(act.date).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      </>
    );
  };

  return (
    <div className="animate-fade-in">
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '2.2rem', fontWeight: '800', marginBottom: '8px' }}>
          {t('dashboard.welcome', { name: user?.name })}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>
          {t('dashboard.subtitle')}
        </p>
      </div>

      {loading ? (
        <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>{t('common.loading')}</div>
      ) : (
        <>
          {user?.role === 'admin' && renderAdminDashboard()}
          {user?.role === 'instructor' && renderTrainerDashboard()}
          {user?.role === 'student' && renderStudentDashboard()}
        </>
      )}
    </div>
  );
};

export default Dashboard;
