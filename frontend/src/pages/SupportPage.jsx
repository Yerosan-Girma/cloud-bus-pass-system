import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AdminLayout, PassengerLayout } from '../components/layout/RoleLayouts.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { apiClient } from '../services/apiClient.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function SupportPage({ admin = false }) {
  const Layout = admin ? AdminLayout : PassengerLayout;
  const url = admin ? '/admin/support' : '/support/me';
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const inbox = useQuery({
    queryKey: ['support', url, user.id, page],
    queryFn: async () => (await apiClient.get(url, { params: { page } })).data.data,
    refetchInterval: 30000
  });
  async function update(id, body, form) {
    setBusy(true);
    try {
      if (form) {
        await apiClient.post('/admin/support/' + id + '/replies', body);
        form.reset();
      } else await apiClient.patch('/admin/support/' + id, body);
      await inbox.refetch();
      toast.success('Inquiry updated');
    } catch (error) { toast.error(error.message); }
    finally { setBusy(false); }
  }
  return <Layout>
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-page-heading font-heading">{admin ? 'Support inbox' : 'My support requests'}</h1>
      {!admin && <Link className="inline-block text-teal-800 underline" to="/contact">Start an inquiry</Link>}
      {inbox.isLoading && <p>Loading inquiries…</p>}
      {inbox.isError && <Button onClick={() => inbox.refetch()}>Retry loading inquiries</Button>}
      {inbox.data?.count === 0 && <p>No inquiries yet.</p>}
      {inbox.data?.rows.map(t => <Card key={t.id} title={t.subject} subtitle={t.category + ' · ' + t.status}>
        <div className="space-y-3 break-words text-sm">
          <p className="text-slate-500">{t.id} · {new Date(t.createdAt).toLocaleDateString()}</p>
          {admin && <p>{t.name} · {t.email}</p>}
          <p className="whitespace-pre-wrap">{t.message}</p>
          {t.replies.map((r,i) => <p key={i} className="rounded-lg bg-teal-50 p-3 whitespace-pre-wrap"><strong>Support · {new Date(r.sentAt).toLocaleString()}</strong><br/>{r.message}</p>)}
          {admin && <>
            <select aria-label="Inquiry status" disabled={busy} value={t.status} className="rounded border p-2"
              onChange={e => update(t.id, { status: e.target.value })}>
              <option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option>
            </select>
            {t.userId ? <form onSubmit={e => {
              e.preventDefault();
              update(t.id, { message: e.currentTarget.elements.reply.value }, e.currentTarget);
            }}>
              <textarea required minLength={2} maxLength={4000} name="reply" aria-label="Reply" className="my-2 w-full rounded border p-3"/>
              <Button type="submit" disabled={busy}>Send reply</Button>
            </form> : <a className="ml-3 underline" href={'mailto:' + t.email}>Email guest</a>}
          </>}
        </div>
      </Card>)}
      <div className="flex items-center gap-3">
        <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>{page}</span>
        <Button disabled={!inbox.data || page * 20 >= inbox.data.count} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </div>
  </Layout>;
}
