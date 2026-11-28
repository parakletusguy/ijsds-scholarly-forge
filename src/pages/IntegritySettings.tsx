import { useEffect, useState } from 'react';
import { isAdminUser, isEditorUser } from '@/lib/roleUtils';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, Cpu } from 'lucide-react';
import { PageHeader, ContentSection } from '@/components/layout/PageElements';
import {
  getAiRoutingConfig,
  getIntegrityConfig,
  saveAiRoutingConfig,
  saveIntegrityConfig,
  type IntegrityConfig,
} from '@/lib/ijsds2/api';
import { AI_TASK_LABELS, DEFAULT_AI_ROUTING_CONFIG } from '@/lib/ijsds2/aiRoutingDefaults';
import type { AiProvider, AiRoutingConfig, AiTaskRouteConfig, AiWorkflowTask } from '@/types/ijsds2';

type History = Array<{ id: string; created_at: string; reason: string | null }>;

const PROVIDERS: AiProvider[] = ['openai', 'anthropic', 'google', 'deterministic'];

const Num = ({ label, value, onChange, step = 0.01 }: { label: string; value: number; onChange: (n: number) => void; step?: number }) => (
  <label className="block text-xs">
    <span className="text-stone-500">{label}</span>
    <Input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 rounded-none" />
  </label>
);

export const IntegritySettings = () => {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const isAdmin = isAdminUser(profile);
  const [cfg, setCfg] = useState<IntegrityConfig | null>(null);
  const [history, setHistory] = useState<History>([]);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  // Multi-provider direct-API routing state (PRD v2.4.2-PROD)
  const [routingCfg, setRoutingCfg] = useState<AiRoutingConfig>(DEFAULT_AI_ROUTING_CONFIG);
  const [routingLiveOnServer, setRoutingLiveOnServer] = useState(true);
  const [routingReason, setRoutingReason] = useState('');
  const [savingRouting, setSavingRouting] = useState(false);

  const load = async () => {
    const r = await getIntegrityConfig();
    const { id: _id, ...rest } = r.active;
    setCfg(rest as IntegrityConfig);
    setHistory(r.history);

    try {
      const routing = await getAiRoutingConfig();
      const { id: _rid, ...routingRest } = routing.active;
      setRoutingCfg(routingRest as AiRoutingConfig);
      setRoutingLiveOnServer(true);
    } catch {
      setRoutingCfg(DEFAULT_AI_ROUTING_CONFIG);
      setRoutingLiveOnServer(false);
    }
  };

  useEffect(() => {
    if (loading) return;
    if (!user || !isEditorUser(profile)) { navigate('/dashboard'); return; }
    load().catch((e) => toast({ title: "Couldn't load settings", description: e?.message, variant: 'destructive' }));
  }, [user, profile, loading, navigate]);

  const save = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      await saveIntegrityConfig(cfg, reason);
      toast({ title: 'Thresholds saved', description: 'New audits use this revision; past audits keep the one they ran under.' });
      setReason('');
      await load();
    } catch (e: unknown) {
      toast({ title: "Couldn't save", description: e instanceof Error ? e.message : 'Save failed', variant: 'destructive' });
    }
    finally { setSaving(false); }
  };

  const updateRoute = (task: AiWorkflowTask, patch: Partial<AiTaskRouteConfig>) => {
    setRoutingCfg((prev) => ({
      ...prev,
      routes: {
        ...prev.routes,
        [task]: { ...prev.routes[task], ...patch },
      },
    }));
  };

  const saveRouting = async () => {
    setSavingRouting(true);
    try {
      await saveAiRoutingConfig(routingCfg, routingReason);
      toast({
        title: 'AI routing saved',
        description: 'Pinned model versions, fallbacks, and budget caps updated for new runs.',
      });
      setRoutingReason('');
      await load();
    } catch (e: unknown) {
      toast({
        title: "Couldn't save AI routing",
        description: e instanceof Error ? e.message : 'Backend routing endpoint not deployed yet.',
        variant: 'destructive',
      });
    } finally {
      setSavingRouting(false);
    }
  };

  if (!cfg) return <div className="min-h-screen flex items-center justify-center"><div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  const set = <K extends keyof IntegrityConfig>(k: K, v: IntegrityConfig[K]) => setCfg({ ...cfg, [k]: v });

  return (
    <div className="min-h-screen bg-stone-50 pb-24">
      <PageHeader title="Integrity &" subtitle="AI Routing" accent="Stages 2–6" description="Score thresholds and direct-API multi-provider model routing with full revision history. AI-risk can never trigger automated rejection." />
      <ContentSection dark>
        <Button onClick={() => navigate(-1)} variant="outline" className="rounded-none h-10 text-[10px] font-bold uppercase tracking-widest mb-6 gap-2"><ArrowLeft className="h-3.5 w-3.5" /> Back</Button>
        <fieldset disabled={!isAdmin} className="bg-white border border-stone-200 p-6 space-y-6">
          {!isAdmin && <p className="text-xs text-amber-700">Read-only: only administrators can change thresholds.</p>}
          <section className="space-y-2"><h3 className="font-semibold text-sm">Similarity (0–1)</h3>
            <div className="grid grid-cols-3 gap-3">
              <Num label="Moderate → revision" value={cfg.plagiarism.moderate} onChange={(n) => set('plagiarism', { ...cfg.plagiarism, moderate: n })} />
              <Num label="High" value={cfg.plagiarism.high} onChange={(n) => set('plagiarism', { ...cfg.plagiarism, high: n })} />
              <Num label="Critical → editor confirms" value={cfg.plagiarism.critical} onChange={(n) => set('plagiarism', { ...cfg.plagiarism, critical: n })} />
            </div></section>
          <section className="space-y-2"><h3 className="font-semibold text-sm">AI-authorship risk (0–1)</h3>
            <div className="grid grid-cols-2 gap-3">
              <Num label="Medium band" value={cfg.ai.medium} onChange={(n) => set('ai', { ...cfg.ai, medium: n })} />
              <Num label="High → ask for AI-use disclosure" value={cfg.ai.high} onChange={(n) => set('ai', { ...cfg.ai, high: n })} />
            </div></section>
          <section className="space-y-2"><h3 className="font-semibold text-sm">Citations & structure</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Num label="Max unresolved ratio" value={cfg.citations.max_unresolved_ratio} onChange={(n) => set('citations', { ...cfg.citations, max_unresolved_ratio: n })} />
              <Num label="Max uncited references" step={1} value={cfg.citations.max_uncited_references} onChange={(n) => set('citations', { ...cfg.citations, max_uncited_references: n })} />
              <Num label="Min relevance" value={cfg.citations.min_relevance} onChange={(n) => set('citations', { ...cfg.citations, min_relevance: n })} />
              <Num label="Min word count" step={50} value={cfg.structure.min_word_count} onChange={(n) => set('structure', { min_word_count: n })} />
            </div></section>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <Num label="Related-paper list size" step={1} value={cfg.related_list_size} onChange={(n) => set('related_list_size', n)} />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={cfg.auto_reject_structural} onChange={(e) => set('auto_reject_structural', e.target.checked)} /> Auto-reject structural failures</label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={cfg.expose_raw_ai_score} onChange={(e) => set('expose_raw_ai_score', e.target.checked)} /> Show raw AI score to authors</label>
          </section>
          <div className="flex gap-3">
            <Input placeholder="Reason for change (kept in history)" value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-none" />
            <Button onClick={save} disabled={saving || !reason.trim()}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </fieldset>

        {/* ── Multi-Provider Direct-API Model Routing & Budget Controls ── */}
        <fieldset disabled={!isAdmin} className="mt-8 bg-white border border-stone-200 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Cpu className="h-4 w-4 text-primary" />
                Multi-Provider Direct-API Model Cascade (OpenAI · Anthropic · Google Gemini)
              </h3>
              <p className="text-xs text-stone-500 mt-1">
                Commercial paid API keys only (no training on unpublished manuscripts). Over-budget optional tasks
                degrade cleanly to manual editorial workflow.
              </p>
            </div>
            <Badge variant="outline" className="text-[10px] font-mono">
              {routingLiveOnServer ? 'Synced with backend' : 'Baseline preview (awaiting /config/ai-routing)'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-stone-100 pb-4">
            <Num
              label="Per-manuscript AI budget cap (USD)"
              step={0.05}
              value={routingCfg.perManuscriptCapUsd}
              onChange={(n) => setRoutingCfg((prev) => ({ ...prev, perManuscriptCapUsd: n }))}
            />
            <label className="flex items-center gap-2 text-xs pt-5">
              <input
                type="checkbox"
                checked={routingCfg.requireCommercialPaidTier}
                onChange={(e) =>
                  setRoutingCfg((prev) => ({ ...prev, requireCommercialPaidTier: e.target.checked }))
                }
              />
              Enforce commercial paid API tier only (block free/consumer endpoints)
            </label>
          </div>

          <div className="divide-y divide-stone-100 border border-stone-200">
            {(Object.keys(AI_TASK_LABELS) as AiWorkflowTask[]).map((task) => {
              const meta = AI_TASK_LABELS[task];
              const route = routingCfg.routes[task];
              return (
                <div key={task} className="p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center text-xs">
                  <div className="lg:col-span-4">
                    <p className="font-semibold text-stone-900">{meta.label}</p>
                    <p className="text-[11px] text-stone-500">{meta.role}</p>
                  </div>
                  <div className="lg:col-span-2">
                    <select
                      aria-label={`${meta.label} provider`}
                      value={route.provider}
                      onChange={(e) => updateRoute(task, { provider: e.target.value as AiProvider })}
                      className="w-full h-8 border border-stone-200 px-2 bg-white text-xs"
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="lg:col-span-3">
                    <Input
                      aria-label={`${meta.label} model`}
                      value={route.model}
                      onChange={(e) => updateRoute(task, { model: e.target.value })}
                      className="h-8 rounded-none font-mono text-xs"
                    />
                  </div>
                  <div className="lg:col-span-1">
                    <Input
                      type="number"
                      step={0.01}
                      aria-label={`${meta.label} max USD`}
                      value={route.maxCostUsd}
                      onChange={(e) => updateRoute(task, { maxCostUsd: Number(e.target.value) })}
                      className="h-8 rounded-none font-mono text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2 flex items-center justify-end gap-3">
                    <label className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={route.enabled}
                        onChange={(e) => updateRoute(task, { enabled: e.target.checked })}
                      />
                      Enabled
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-3">
            <Input
              placeholder="Reason for AI routing change (kept in audit history)"
              value={routingReason}
              onChange={(e) => setRoutingReason(e.target.value)}
              className="rounded-none"
            />
            <Button
              onClick={saveRouting}
              disabled={savingRouting || !routingReason.trim() || !routingLiveOnServer}
            >
              {savingRouting ? 'Saving…' : 'Save routing'}
            </Button>
          </div>
        </fieldset>

        <div className="mt-8 bg-white border border-stone-200 p-6">
          <h3 className="font-semibold text-sm mb-3">Change history</h3>
          <ul className="text-xs space-y-1.5 text-stone-600">
            {history.map((h) => <li key={h.id}>{new Date(h.created_at).toLocaleString()} — {h.reason ?? '—'}</li>)}
          </ul>
        </div>
      </ContentSection>
    </div>
  );
};
