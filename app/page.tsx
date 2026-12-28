import { loadAll } from '@/lib/data';
import Dashboard from '@/components/Dashboard';
export const revalidate = 3600; // re-fetch live data at most once an hour
export default async function Page() {
  const data = await loadAll();
  return <Dashboard data={data} />;
}
