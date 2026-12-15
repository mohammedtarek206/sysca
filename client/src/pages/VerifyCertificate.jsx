import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api';
import { Award, XCircle } from 'lucide-react';

const VerifyCertificate = () => {
  const { certificateId } = useParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/certificates/verify/${certificateId}`)
      .then(res => setResult(res.data))
      .catch(err => setResult({ valid: false, message: err.response?.data?.message || 'Not found' }))
      .finally(() => setLoading(false));
  }, [certificateId]);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <div className="glass-card" style={{ maxWidth: '480px', width: '100%', padding: '36px', textAlign: 'center' }}>
        {loading ? (
          <p>Verifying Certificate...</p>
        ) : result?.valid ? (
          <>
            <Award size={56} color="var(--success)" style={{ margin: '0 auto 16px' }} />
            <h2>Valid Certificate</h2>
            <p style={{ color: 'var(--primary)', fontWeight: '700', margin: '8px 0 16px' }}>{result.certificate.certificateId}</p>
            <h3>{result.certificate.studentName}</h3>
            <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>Course: <strong>{result.certificate.courseName}</strong></p>
            {result.certificate.grade && <p style={{ marginTop: '4px' }}>Grade: <strong>{result.certificate.grade}</strong></p>}
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '12px' }}>
              Issued: {new Date(result.certificate.issueDate).toLocaleDateString()}
            </p>
          </>
        ) : (
          <>
            <XCircle size={56} color="var(--error)" style={{ margin: '0 auto 16px' }} />
            <h2>Certificate Invalid or Revoked</h2>
            <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>
              {result?.certificate?.revocationReason || result?.message || 'Unable to verify certificate.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyCertificate;
