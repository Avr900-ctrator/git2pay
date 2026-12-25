import { NextResponse } from 'next/server';
import { fetchGitHubWork, parseGitHubUrl, diffToBullets, type GitHubWork } from '@/lib/github';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BULLET_RE = /^\s*(?:[-*+•]|\d+[.)])\s+/;

interface ParseBody {
  githubUrl?: string;
  manualText?: string;
  hourlyRate?: number;
}

function manualBullets(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(BULLET_RE, '').trim())
    .filter((l) => l.length > 3)
    .slice(0, 10);
}

function rateFor(hours: number, rate?: number): number {
  if (rate && rate > 0) return rate;
  return 75;
}

function bulletsToItems(bullets: string[], rate: number) {
  const per = bullets.length > 0 ? Math.round((8 * bullets.length) / bullets.length) : 8;
  return bullets.map((b) => ({
    description: b.length > 180 ? b.slice(0, 177) + '…' : b,
    rate,
    quantity: per,
  }));
}

export async function POST(req: Request) {
  let body: ParseBody;
  try {
    body = (await req.json()) as ParseBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const rate = rateFor(8, body.hourlyRate);

  try {
    if (body.githubUrl && body.githubUrl.trim()) {
      const ref = parseGitHubUrl(body.githubUrl);
      if (!ref) {
        return NextResponse.json(
          { error: 'That does not look like a GitHub PR or commit URL. Expected github.com/owner/repo/pull/123.' },
          { status: 400 }
        );
      }
      const work: GitHubWork = await fetchGitHubWork(ref);
      const bullets = diffToBullets(work);
      return NextResponse.json({
        source: 'github',
        bullets,
        suggestedItems: bulletsToItems(bullets, rate),
        pow: {
          source: 'github',
          url: work.url,
          repo: work.repo,
          prNumber: ref.kind === 'pr' ? Number(ref.number) : undefined,
          title: work.title,
          summary: bullets.join(' '),
          additions: work.additions,
          deletions: work.deletions,
          filesChanged: work.filesChanged,
          commits: work.commits,
        },
      });
    }

    if (body.manualText && body.manualText.trim()) {
      const bullets = manualBullets(body.manualText);
      if (bullets.length === 0) {
        return NextResponse.json({ error: 'Add at least one line describing the work.' }, { status: 400 });
      }
      return NextResponse.json({
        source: 'manual',
        bullets,
        suggestedItems: bulletsToItems(bullets, rate),
        pow: { source: 'manual', summary: bullets.join(' ') },
      });
    }

    return NextResponse.json({ error: 'Provide a GitHub URL or manual work summary.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch from GitHub.';
    return NextResponse.json({ error: message, fallback: 'manual' }, { status: 502 });
  }
}
