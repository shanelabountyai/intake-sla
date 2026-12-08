import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  return (
    <main>
      <h1>Campaign intake desk</h1>
      <p><Link href={`/o/${ctx.slug}/desk`}>Open the desk</Link> to submit or work on requests, or <Link href={`/o/${ctx.slug}/settings/members`}>invite your team</Link>.</p>
    </main>
  );
}
