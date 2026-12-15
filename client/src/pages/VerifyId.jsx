import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api';
import { ShieldCheck, XCircle, BookOpen } from 'lucide-react';

const VerifyId = () => {
  const { token } = useParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/users/verify-id/${token}`)
      .then(res => setResult(res.data))
      .catch(err => setResult({ valid: false, message: err.response?.data?.message || 'Verification failed' }))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <div className="glass-card" style={{ maxWidth: '440px', width: '100%', padding: '36px', textAlign: 'center' }}>
        {loading ? (
          <p>Verifying Student ID...</p>
        ) : result?.valid ? (
          <>
            <ShieldCheck size={56} color="var(--success)" style={{ margin: '0 auto 16px' }} />
            <h2 style={{ marginBottom: '8px' }}>Verified Active Student</h2>
            <p style={{ color: 'var(--primary)', fontWeight: '700', marginBottom: '16px' }}>{result.student.studentCode}</p>
            <h3 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>{result.student.name}</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>Status: {result.student.status}</p>
            {result.student.courses?.length > 0 && (
              <div style={{ textAlign: 'left', background: 'var(--glass)', padding: '12px', borderRadius: '12px' }}>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={14} /> Enrolled Courses:
                </p>
                {result.student.courses.map((c, i) => <div key={i} style={{ fontSize: '0.9rem', fontWeight: '600' }}>• {c}</div>)}
              </div>
            )}
          </>
        ) : (
          <>
            <XCircle size={56} color="var(--error)" style={{ margin: '0 auto 16px' }} />
            <h2>Invalid or Inactive ID</h2>
            <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>{result?.message || 'Unable to verify student card.'}</p>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyId;
