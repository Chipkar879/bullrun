export const dynamic = 'force-dynamic';

// Retired: scores are now worked out and saved by /api/daily-quiz.
export async function POST() {
  return Response.json({ error: 'This endpoint is retired' }, { status: 410 });
}
