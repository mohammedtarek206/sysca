import React, { useState, useEffect, useContext } from 'react';
import api from '../api';
import { AuthContext } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { Trophy, Award, Star, Settings } from 'lucide-react';

const Gamification = () => {
  const { user } = useContext(AuthContext);
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';

  const [leaders, setLeaders] = useState([]);
  const [history, setHistory] = useState([]);
  const [rules, setRules] = useState(null);

  useEffect(() => {
    loadData();
  }, [user]);

  const loadData = async () => {
    try {
      const [lRes, rRes] = await Promise.all([
        api.get('/gamification/leaderboard'),
        api.get('/gamification/rules')
      ]);
      setLeaders(lRes.data);
      setRules(rRes.data);
      if (user?.role === 'student') {
        const hRes = await api.get(`/gamification/history/${user.id}`);
        setHistory(hRes.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const saveRules = async (e) => {
    e.preventDefault();
    try {
      await api.put('/gamification/rules', rules);
      alert(isRTL ? 'تم حفظ القواعد' : 'Rules saved');
    } catch (err) {
      alert('Failed to save rules');
    }
  };

  return (
    <div className="animate-fade-in">
      <h1 style={{ fontSize: '2rem', fontWeight: '800', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Trophy size={28} color="var(--primary)" /> {isRTL ? 'لوحة الشرف والإنجازات' : 'Leaderboard & Achievements'}
      </h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
        <div className="glass-card" style={{ padding: '24px' }}>
          <h3 style={{ marginBottom: '16px' }}>{isRTL ? 'أفضل الطلاب' : 'Top Students'}</h3>
          {leaders.map((st, idx) => (
            <div key={st._id} style={{ padding: '12px', borderRadius: '12px', background: 'var(--glass)', marginBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ width: '28px', height: '28px', borderRadius: '50%', background: idx < 3 ? 'var(--primary)' : 'var(--card-border)', color: idx < 3 ? '#050508' : 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800' }}>
                  {idx + 1}
                </span>
                <div>
                  <p style={{ fontWeight: '700' }}>{st.name}</p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Lv.{st.level || 1} • {(st.badges || []).join(', ') || '—'}</p>
                </div>
              </div>
              <strong style={{ color: 'var(--primary)' }}>{st.points || 0} pts</strong>
            </div>
          ))}
        </div>

        {user?.role === 'student' && (
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px' }}>{isRTL ? 'سجل نقاطي' : 'My Points History'}</h3>
            {history.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>{isRTL ? 'لا توجد نقاط مسجلة بعد' : 'No points history yet'}</p>
            ) : history.map(h => (
              <div key={h._id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--glass)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                <span>{h.reason}</span>
                <strong style={{ color: 'var(--success)' }}>+{h.points}</strong>
              </div>
            ))}
          </div>
        )}

        {user?.role === 'admin' && rules && (
          <div className="glass-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Settings size={18} /> {isRTL ? 'إعدادات النقاط' : 'Point Rules'}
            </h3>
            <form onSubmit={saveRules} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <label>{isRTL ? 'نقاط الحضور' : 'Attendance Present'}</label>
              <input type="number" value={rules.attendancePresent} onChange={e => setRules({ ...rules, attendancePresent: Number(e.target.value) })} />
              <label>{isRTL ? 'نقاط تسليم الواجب' : 'Assignment Submitted'}</label>
              <input type="number" value={rules.assignmentSubmitted} onChange={e => setRules({ ...rules, assignmentSubmitted: Number(e.target.value) })} />
              <label>{isRTL ? 'نقاط اجتياز الامتحان' : 'Exam Passed'}</label>
              <input type="number" value={rules.examPassed} onChange={e => setRules({ ...rules, examPassed: Number(e.target.value) })} />
              <label>{isRTL ? 'نقاط إتمام الكورس' : 'Course Completed'}</label>
              <input type="number" value={rules.courseCompleted} onChange={e => setRules({ ...rules, courseCompleted: Number(e.target.value) })} />
              <button type="submit" className="primary-btn">{isRTL ? 'حفظ القواعد' : 'Save Rules'}</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default Gamification;
