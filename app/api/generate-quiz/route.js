export const dynamic = 'force-dynamic';

// Retired: questions now come from /api/daily-quiz.
export async function GET() {
  return Response.json({ error: 'This endpoint is retired' }, { status: 410 });
}
