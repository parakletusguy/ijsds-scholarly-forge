import { useState, useEffect, useCallback } from 'react';
import { isEditorUser } from '@/lib/roleUtils';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CopyeditingTools } from '@/components/production/CopyeditingTools';
import { IssueCompilation } from '@/components/production/IssueCompilation';
import { DOIManager } from '@/components/production/DOIManager';
import { DOAJExportManager } from '@/components/production/DOAJExportManager';
import { Stage6ProductionWorkbench, type ProductionTabKey } from '@/components/production/Stage6ProductionWorkbench';
import { ArticleAuthorsEditor } from '@/components/production/ArticleAuthorsEditor';
import { evaluatePublicationReadiness } from '@/lib/ijsds2/publicationReadiness';
import {
  FileText,
  Edit3,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Link,
  Users,
  Globe,
  Sparkles,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { getProductionArticles } from '@/lib/productionService';
import type { Article } from '@/lib/articleService';

interface ProductionStep {
  step: number;
  key: ProductionTabKey;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof Edit3;
  isComplete: (article: Article) => boolean;
}

const PRODUCTION_STEPS: ProductionStep[] = [
  {
    step: 1,
    key: 'editing',
    label: 'Metadata & Text',
    shortLabel: 'Metadata',
    subtitle: 'Verify title, abstract, keywords, declarations, and manuscript file',
    icon: Edit3,
    isComplete: (a) => Boolean(a.title?.trim() && a.abstract?.trim() && a.manuscript_file_url),
  },
  {
    step: 2,
    key: 'authors',
    label: 'Authors & ORCID',
    shortLabel: 'Authors',
    subtitle: 'Confirm clean author names, affiliations, emails, and ORCID iDs',
    icon: Users,
    isComplete: (a) => Array.isArray(a.authors) && a.authors.length > 0,
  },
  {
    step: 3,
    key: 'issues',
    label: 'Vol & Issue',
    shortLabel: 'Vol & Issue',
    subtitle: 'Assign Volume, Issue, page range, and target publication date',
    icon: BookOpen,
    isComplete: (a) => Boolean(a.volume && a.issue),
  },
  {
    step: 4,
    key: 'doi',
    label: 'DOI Registration',
    shortLabel: 'DOI',
    subtitle: 'Mint and register the canonical Crossref DOI (requires Vol & Issue)',
    icon: Link,
    isComplete: (a) => Boolean(a.crossrefDoi || a.doi),
  },
  {
    step: 5,
    key: 'stage6',
    label: 'Typeset & Sign-Off',
    shortLabel: 'Stage 6 PDF',
    subtitle: 'Run AI copyedit, compile calibrated PDF/JATS, pass QA & sign off',
    icon: Sparkles,
    isComplete: (a) => a.status === 'processed' || a.status === 'ready_for_publication' || a.status === 'published',
  },
  {
    step: 6,
    key: 'doaj',
    label: 'DOAJ Indexing',
    shortLabel: 'DOAJ',
    subtitle: 'Export and deposit final article metadata to DOAJ',
    icon: Globe,
    isComplete: (a) => Boolean((a as Article & { doaj_article_id?: string | null }).doaj_article_id),
  },
];

export const Production = () => {
  const { user, profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [activeTab, setActiveTab] = useState<ProductionTabKey>('editing');
  const isEditor = isEditorUser(profile);

  const fetchProductionArticles = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getProductionArticles();
      const nextArticles = data || [];
      setArticles(nextArticles);
      setSelectedArticle((prev) =>
        prev ? nextArticles.find((a) => a.id === prev.id) ?? prev : nextArticles[0] ?? null,
      );
    } catch (error) {
      console.error('Error fetching production articles:', error);
      toast({
        title: "Error",
        description: "Failed to fetch production articles",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!authLoading && !user) { navigate('/auth'); return; }
    if (!authLoading && user && !isEditor) {
      toast({ title: 'Access denied', description: 'You need editor access to view this page.', variant: 'destructive' });
      navigate('/dashboard'); return;
    }
    if (user && isEditor) fetchProductionArticles();
  }, [user, authLoading, isEditor, navigate, toast, fetchProductionArticles]);

  const handleSelectArticle = (article: Article) => {
    setSelectedArticle(article);
    // Automatically jump to the first incomplete step so editors immediately see what to do next
    const firstPending = PRODUCTION_STEPS.find((s) => !s.isComplete(article));
    setActiveTab(firstPending ? firstPending.key : 'stage6');
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'accepted': return 'bg-blue-100 text-blue-800';
      case 'processed': return 'bg-green-100 text-green-800';
      case 'published': return 'bg-indigo-100 text-indigo-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const formatAuthors = (authors: Article['authors'] | string | undefined) => {
    if (!authors) return 'Unknown Author';
    if (typeof authors === 'string') return authors;
    if (Array.isArray(authors)) {
      return authors.map((author) => {
        if (typeof author === 'string') return author;
        if (author.name) return author.name;
        const legacy = author as { firstName?: string; lastName?: string };
        const name = `${legacy.firstName || ''} ${legacy.lastName || ''}`.trim();
        return name || 'Unknown Author';
      }).join(', ');
    }
    return 'Unknown Author';
  };

  if (authLoading || loading || !isEditor) {
    return (
      <div className="min-h-screen">
        <main className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </main>
      </div>
    );
  }

  const currentStepIdx = Math.max(0, PRODUCTION_STEPS.findIndex((s) => s.key === activeTab));
  const currentStep = PRODUCTION_STEPS[currentStepIdx];
  const prevStep = currentStepIdx > 0 ? PRODUCTION_STEPS[currentStepIdx - 1] : null;
  const nextStep = currentStepIdx < PRODUCTION_STEPS.length - 1 ? PRODUCTION_STEPS[currentStepIdx + 1] : null;

  return (
    <div className="min-h-screen bg-stone-50/40 pb-16">
      <div className="relative py-3">
        <Button
          variant="outline"
          onClick={() => navigate(-1)}
          className="mb-4 absolute top-1 left-3"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
      </div>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary mb-1">
            Editorial Production Pipeline
          </p>
          <h1 className="text-3xl font-bold text-foreground mb-1.5">Production Workflow</h1>
          <p className="text-sm text-muted-foreground">
            Follow Steps 1 to 6 in order — metadata, authors, volume/issue, and DOI feed directly into the Stage 6 PDF &amp; JATS typesetting engine.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Articles List */}
          <div className="lg:col-span-4 xl:col-span-3">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="h-4 w-4 text-primary" />
                  Production Queue ({articles.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {articles.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8 text-sm">
                    No articles in production
                  </p>
                ) : (
                  articles.map((article) => {
                    const completedSteps = PRODUCTION_STEPS.filter((s) => s.isComplete(article)).length;
                    const readiness = evaluatePublicationReadiness(article);
                    const isSelected = selectedArticle?.id === article.id;
                    return (
                      <div
                        key={article.id}
                        className={`p-3.5 rounded-lg border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/[0.04] ring-1 ring-primary/20'
                            : 'border-border bg-white hover:bg-muted/40'
                        }`}
                        onClick={() => handleSelectArticle(article)}
                      >
                        <div className="space-y-2">
                          <h3 className="font-semibold text-sm line-clamp-2 leading-snug">
                            {article.title}
                          </h3>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {formatAuthors(article.authors)}
                          </p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <Badge className={getStatusColor(article.status)} variant="secondary">
                              {article.status.replace('_', ' ')}
                            </Badge>
                            <span className="text-[11px] font-semibold text-stone-600 tabular-nums">
                              {completedSteps}/{PRODUCTION_STEPS.length} steps
                            </span>
                          </div>
                          <div className="h-1 bg-stone-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                readiness.blockerCount === 0 ? 'bg-emerald-600' : 'bg-primary'
                              }`}
                              style={{ width: `${(completedSteps / PRODUCTION_STEPS.length) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Guided 6-Step Production Pipeline */}
          <div className="lg:col-span-8 xl:col-span-9">
            {selectedArticle ? (
              <div className="space-y-5">
                {/* Connected Ordered Stepper */}
                <div className="bg-white border border-stone-200 rounded-lg p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                        Active Manuscript · Step {currentStep.step} of {PRODUCTION_STEPS.length}
                      </p>
                      <h2 className="font-semibold text-sm sm:text-base text-stone-900 truncate">
                        {selectedArticle.title}
                      </h2>
                    </div>
                    <span className="text-xs font-semibold text-primary bg-primary/5 border border-primary/20 px-2.5 py-1 rounded shrink-0">
                      {PRODUCTION_STEPS.filter((s) => s.isComplete(selectedArticle)).length} / {PRODUCTION_STEPS.length} Complete
                    </span>
                  </div>

                  {/* Stepper Track */}
                  <nav aria-label="Production workflow steps" className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
                    {PRODUCTION_STEPS.map((s, idx) => {
                      const Icon = s.icon;
                      const done = s.isComplete(selectedArticle);
                      const isActive = activeTab === s.key;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => setActiveTab(s.key)}
                          aria-current={isActive ? 'step' : undefined}
                          className={`relative text-left p-2.5 rounded-md border transition-all flex flex-col gap-1.5 ${
                            isActive
                              ? 'border-primary bg-primary/[0.06] ring-1 ring-primary/30'
                              : done
                                ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300'
                                : 'border-stone-200 bg-stone-50/50 hover:border-stone-300 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-primary text-white'
                                  : done
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-stone-200 text-stone-700'
                              }`}
                            >
                              {done && !isActive ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.step}
                            </span>
                            <div className="flex items-center gap-0.5 text-stone-400">
                              <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-primary' : done ? 'text-emerald-600' : ''}`} />
                              {idx < PRODUCTION_STEPS.length - 1 && (
                                <ChevronRight className="h-3 w-3 hidden xl:inline text-stone-300" />
                              )}
                            </div>
                          </div>
                          <div>
                            <p className={`text-xs font-semibold leading-tight ${isActive ? 'text-primary' : 'text-stone-900'}`}>
                              {s.shortLabel}
                            </p>
                            <p className="text-[10px] text-stone-500 mt-0.5">
                              {done ? 'Done' : isActive ? 'In progress' : `Step ${s.step}`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </nav>

                  {/* Current Step Guidance Bar */}
                  <div className="mt-4 pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-xs text-stone-600">
                      <span className="font-semibold text-stone-900">Step {currentStep.step} — {currentStep.label}:</span>{' '}
                      {currentStep.subtitle}
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      {prevStep && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveTab(prevStep.key)}
                          className="h-8 text-xs"
                        >
                          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                          {prevStep.step}. {prevStep.shortLabel}
                        </Button>
                      )}
                      {nextStep && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setActiveTab(nextStep.key)}
                          className="h-8 text-xs"
                        >
                          Next: {nextStep.step}. {nextStep.shortLabel}
                          <ArrowRight className="h-3.5 w-3.5 ml-1" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Active Step Content */}
                <div>
                  {activeTab === 'editing' && (
                    <CopyeditingTools
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                    />
                  )}
                  {activeTab === 'authors' && (
                    <ArticleAuthorsEditor
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                    />
                  )}
                  {activeTab === 'issues' && (
                    <IssueCompilation
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                    />
                  )}
                  {activeTab === 'doi' && (
                    <DOIManager
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                    />
                  )}
                  {activeTab === 'stage6' && (
                    <Stage6ProductionWorkbench
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                      onNavigateTab={setActiveTab}
                    />
                  )}
                  {activeTab === 'doaj' && (
                    <DOAJExportManager
                      article={selectedArticle}
                      onUpdate={fetchProductionArticles}
                    />
                  )}
                </div>

                {/* Bottom Step Navigation Footer */}
                <div className="bg-white border border-stone-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
                  {prevStep ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveTab(prevStep.key)}
                    >
                      <ArrowLeft className="h-4 w-4 mr-1.5" />
                      Step {prevStep.step}: {prevStep.label}
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Start of production workflow</span>
                  )}

                  {nextStep ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab(nextStep.key)}
                    >
                      Continue to Step {nextStep.step}: {nextStep.label}
                      <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => navigate('/publication')}
                    >
                      Go to Publication Release
                      <ArrowRight className="h-4 w-4 ml-1.5" />
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <Card>
                <CardContent className="flex items-center justify-center h-64">
                  <div className="text-center">
                    <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">Select an Article</h3>
                    <p className="text-muted-foreground">
                      Choose an article from the production queue to begin Step 1
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
