import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Eye, FileText, RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_SITE_PAGES,
  getDefaultSitePage,
  sanitizePolicyHtml,
  type PolicySlug,
} from '../lib/sitePages.ts';
import { formatDateTime } from '../lib/format.ts';
import { supabase } from '../lib/supabase.ts';
import type { SitePage } from '../types.ts';

interface AdminSitePagesEditorProps {
  adminFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onNavigate: (path: string) => void;
  showToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AdminSitePagesEditor({
  adminFetch,
  onNavigate,
  showToast,
}: AdminSitePagesEditorProps) {
  const [pages, setPages] = useState<SitePage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState<PolicySlug>('privacy-policy');
  const [title, setTitle] = useState('');
  const [contentHtml, setContentHtml] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPages = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/site-pages');
      if (res.ok) {
        const data = await res.json();
        setPages((data.pages ?? []) as SitePage[]);
        return;
      }
      if (supabase) {
        const { data } = await supabase.from('site_pages').select('*').order('id');
        if (data) {
          setPages(
            data.map((r: Record<string, unknown>) => ({
              id: Number(r['id']),
              slug: String(r['slug']),
              title: String(r['title']),
              contentHtml: String(r['content_html'] ?? ''),
              updatedAt: String(r['updated_at'] ?? new Date().toISOString()),
            })),
          );
        }
      }
    } catch {
      showToast('Could not load site pages from database.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPages();
  }, []);

  useEffect(() => {
    const found = pages.find((p) => p.slug === selectedSlug);
    const fallback = getDefaultSitePage(selectedSlug);
    setTitle(found?.title ?? fallback?.title ?? '');
    setContentHtml(found?.contentHtml ?? fallback?.contentHtml ?? '');
    setUpdatedAt(found?.updatedAt ?? null);
  }, [selectedSlug, pages]);

  const sanitizedPreview = useMemo(() => sanitizePolicyHtml(contentHtml), [contentHtml]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || contentHtml.trim().length < 10) {
      showToast('Title and HTML content are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await adminFetch(`/api/admin/site-pages/${selectedSlug}`, {
        method: 'PUT',
        body: JSON.stringify({ title: title.trim(), contentHtml: contentHtml.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        showToast(payload.error ?? 'Failed to save policy page.', 'error');
        return;
      }
      const saved = payload.page as SitePage;
      setPages((prev) => {
        const exists = prev.some((p) => p.slug === saved.slug);
        return exists
          ? prev.map((p) => (p.slug === saved.slug ? saved : p))
          : [...prev, saved];
      });
      setUpdatedAt(saved.updatedAt);
      showToast(`Saved "${saved.title}" live to database!`, 'success');
    } catch {
      showToast('Network error while saving page.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    const fallback = getDefaultSitePage(selectedSlug);
    if (!fallback) return;
    setTitle(fallback.title);
    setContentHtml(fallback.contentHtml);
    showToast('Loaded default template into editor. Click Save to publish.', 'info');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#1E3A8A] dark:text-blue-400" />
              <h2 className="font-display text-lg font-bold">Legal &amp; Policy Pages (site_pages)</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Edit HTML content directly. Changes publish immediately to the public policy routes and are sanitized safely before rendering.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/${selectedSlug}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open /{selectedSlug}</span>
          </button>
        </div>

        {/* Page selector chips */}
        <div className="flex flex-wrap gap-2">
          {DEFAULT_SITE_PAGES.map((p) => {
            const active = selectedSlug === p.slug;
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => setSelectedSlug(p.slug)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                    : 'bg-gray-50 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:border-[#F97316]'
                }`}
              >
                {p.title}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-64 rounded-xl skeleton-shimmer" />
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                  Page Title
                </span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                />
              </label>
              <div className="text-xs text-gray-500 dark:text-slate-400 tabular-nums pb-2.5">
                {updatedAt ? `Last saved: ${formatDateTime(updatedAt)}` : 'Using default template'}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                Content HTML (supports &lt;section id=&quot;...&quot;&gt;, &lt;h2&gt;, &lt;p&gt;, &lt;ul&gt;, &lt;div class=&quot;callout&quot;&gt;)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreview((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{preview ? 'Edit HTML' : 'Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-gray-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
              </div>
            </div>

            {preview ? (
              <div className="min-h-[340px] p-6 rounded-xl border border-gray-200 dark:border-slate-700 bg-[#F9FAFB] dark:bg-slate-950/60 overflow-y-auto max-h-[540px]">
                <div
                  className="kartx-policy"
                  dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
                />
              </div>
            ) : (
              <textarea
                required
                rows={16}
                value={contentHtml}
                onChange={(e) => setContentHtml(e.target.value)}
                spellCheck={false}
                className="w-full p-4 font-mono text-xs leading-relaxed bg-gray-50 dark:bg-slate-950 border border-gray-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] disabled:bg-gray-400 rounded-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Page Content'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
