import { loadAll } from '@/lib/data';
export const revalidate = 3600;
export async function GET() { return Response.json(await loadAll()); }
