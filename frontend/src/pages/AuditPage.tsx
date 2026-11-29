import React, { useEffect, useState } from 'react';
import { ShieldAlert, Users } from 'lucide-react';
import { api } from '../services/api';
import { Card, LoadingState, PageSection, SecondaryButton, StatusBadge, useToast } from '../components/UI';

export const AuditPage: React.FC = () => {
  const { showToast } = useToast();
  const [logs, setLogs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [logRes, userRes] = await Promise.all([
        api.get('/audit-logs', { params: { limit: 30 } }),
        api.get('/users', { params: { limit: 30 } })
      ]);
      setLogs(logRes.data.data.items || []);
      setUsers(userRes.data.data.items || []);
    } catch {
      showToast('Failed to load audit & user management', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleUser = async (id: string) => {
    try {
      await api.patch(`/users/${id}/toggle-status`);
      showToast('Account status updated');
      load();
    } catch {
      showToast('Failed to update user', 'error');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <PageSection>
      <div className="mb-8 text-center md:text-left">
        <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
          <ShieldAlert className="h-6 w-6 text-[#E50914]" />
          <span>System Audit Logs &amp; Access Control</span>
        </h1>
      </div>

      <Card className="mb-10">
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-[#E50914]" />
          <span>User Accounts ({users.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-[#A1A1AA]">
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 pr-4">Email</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="py-3 pr-4 text-xs font-semibold text-white">{u.name}</td>
                  <td className="py-3 pr-4 text-xs text-[#A1A1AA]">{u.email}</td>
                  <td className="py-3 pr-4 text-xs text-white">{u.role}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={u.isActive ? 'VERIFIED' : 'SUSPENDED'} />
                  </td>
                  <td className="py-3">
                    <SecondaryButton onClick={() => toggleUser(u._id)}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </SecondaryButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-white mb-4">Recent Security &amp; Operational Audit Trail</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-[#A1A1AA]">
                <th className="py-3 pr-4">Timestamp</th>
                <th className="py-3 pr-4">Actor</th>
                <th className="py-3 pr-4">Action</th>
                <th className="py-3">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {logs.map((l) => (
                <tr key={l._id}>
                  <td className="py-3 pr-4 text-xs text-[#A1A1AA]">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-xs text-white">
                    {l.actorEmail || 'System'} ({l.actorRole || 'SYS'})
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#FACC15]">{l.action}</td>
                  <td className="py-3 text-xs text-[#A1A1AA]">
                    {l.resourceType} {l.resourceId ? `(${l.resourceId.slice(-6)})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageSection>
  );
};
