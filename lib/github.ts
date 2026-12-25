export interface GitHubRef {
  owner: string;
  repo: string;
  kind: 'pr' | 'commit';
  number: string;
}

const GH_RE =
  /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(pull|commit)\/([A-Za-z0-9]+)/;

export function parseGitHubUrl(url: string): GitHubRef | null {
  const m = GH_RE.exec(url.trim());
  if (!m) return null;
  return { owner: m[1], repo: m[2], kind: m[3] === 'pull' ? 'pr' : 'commit', number: m[4] };
}

export interface GitHubWork {
  title: string;
  body: string;
  repo: string;
  url: string;
  additions: number;
  deletions: number;
  filesChanged: number;
  commits: number;
}

const API = 'https://api.github.com';

async function ghFetch(path: string): Promise<unknown> {
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store',
  });
  if (res.status === 403 || res.status === 429) {
    throw new Error('GitHub rate limit reached. Wait a minute or paste your work summary manually below.');
  }
  if (!res.ok) {
    throw new Error(`GitHub returned ${res.status}. Check the URL — the repo must be public.`);
  }
  return res.json();
}

export async function fetchGitHubWork(ref: GitHubRef): Promise<GitHubWork> {
  const repo = `${ref.owner}/${ref.repo}`;
  if (ref.kind === 'pr') {
    const [pr, files] = await Promise.all([
      ghFetch(`/repos/${repo}/pulls/${ref.number}`) as Promise<Record<string, unknown>>,
      ghFetch(`/repos/${repo}/pulls/${ref.number}/files?per_page=100`) as Promise<unknown[]>,
    ]);
    const fileList = Array.isArray(files) ? files : [];
    const additions = Number(pr.additions) || fileList.reduce((s: number, f) => s + (Number((f as Record<string, unknown>).additions) || 0), 0);
    const deletions = Number(pr.deletions) || fileList.reduce((s: number, f) => s + (Number((f as Record<string, unknown>).deletions) || 0), 0);
    return {
      title: String(pr.title || `PR #${ref.number}`),
      body: String(pr.body || ''),
      repo,
      url: `https://github.com/${repo}/pull/${ref.number}`,
      additions,
      deletions,
      filesChanged: fileList.length || Number(pr.changed_files) || 0,
      commits: Number(pr.commits) || 0,
    };
  }
  const c = (await ghFetch(`/repos/${repo}/commits/${ref.number}`)) as Record<string, unknown>;
  const commit = (c.commit || {}) as Record<string, unknown>;
  const stats = (c.stats || {}) as Record<string, unknown>;
  const files = Array.isArray(c.files) ? c.files : [];
  const message = String(commit.message || 'Commit');
  return {
    title: message.split('\n')[0],
    body: message,
    repo,
    url: `https://github.com/${repo}/commit/${ref.number}`,
    additions: Number(stats.additions) || files.reduce((s: number, f) => s + (Number((f as Record<string, unknown>).additions) || 0), 0),
    deletions: Number(stats.deletions) || files.reduce((s: number, f) => s + (Number((f as Record<string, unknown>).deletions) || 0), 0),
    filesChanged: files.length,
    commits: 1,
  };
}

export function diffToBullets(work: GitHubWork): string[] {
  const bullets: string[] = [];
  const firstLine = work.title.trim();
  if (firstLine) {
    bullets.push(firstLine.charAt(0).toUpperCase() + firstLine.slice(1) + '.');
  }
  const body = (work.body || '').trim();
  if (body) {
    for (const raw of body.split('\n')) {
      const line = raw.trim().replace(/^[-*+]\s*/, '').replace(/^#+\s*/, '').trim();
      if (!line || line.length < 8) continue;
      if (/^(resolves|fixes|closes|see|---|<!--)/i.test(line)) continue;
      bullets.push(line.replace(/[#*`_]/g, '').slice(0, 160));
      if (bullets.length >= 6) break;
    }
  }
  if (bullets.length === 0) {
    bullets.push(
      `Delivered ${work.commits || 1} commit(s) across ${work.filesChanged || 'multiple'} file(s) in ${work.repo} (+${work.additions} / -${work.deletions} lines).`
    );
  }
  return bullets.slice(0, 6);
}
