import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  History,
  LayoutGrid,
  LogOut,
  Monitor,
  Radio,
  Settings2,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { extractFriendlyErrorMessage } from './lib/firebase';
import type { AdminTab, AppView, TokenRecord, TokenStatus } from './types';
import { addAdminEmail, removeAdminEmail } from './services/authService';
import {
  adminCallNextToken,
  adminFinishCounterToken,
  adminUpdateWaitingToken,
  createCounter,
  createService,
  deleteCounter,
  deleteService,
  seedDefaultServices,
  updateCounterDetails,
  updateService,
} from './services/adminService';
import {
  cancelStudentToken,
  generateStudentToken,
  submitTokenRating,
} from './services/tokenService';
import { computePeopleAheadForToken, parseJoinServiceId } from './utils/queueLogic';
import { useAuth } from './hooks/useAuth';
import { usePublicQueueData } from './hooks/usePublicQueueData';
import { useMyTokens } from './hooks/useMyTokens';
import { useAdminData } from './hooks/useAdminData';
import { useNotifications } from './hooks/useNotifications';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/AuthBanner';
import { StudentServicesView } from './components/StudentServicesView';
import { LiveTokenView } from './components/LiveTokenView';
import { TokenHistoryView } from './components/TokenHistoryView';
import { AdminQueuePanel } from './components/AdminQueuePanel';
import { AdminManagePanel } from './components/AdminManagePanel';
import { DisplayScreen } from './components/DisplayScreen';
import { NotificationToastStack } from './components/NotificationCenter';

const AdminAnalyticsPanel = lazy(() =>
  import('./components/AdminAnalyticsPanel').then((m) => ({ default: m.AdminAnalyticsPanel }))
);

function CampusQueueApp() {
  const { authReady, user, role, signingIn, authError, handleSignIn, handleSignOut } = useAuth();
  const { services, counters, queueStats, hourlyStats, loadingPublic, publicError } =
    usePublicQueueData();
  const uid = user?.uid;
  const { myTokens, activeTokens, recentUnratedToken, loadingMyTokens, myTokensError } =
    useMyTokens(authReady, uid);
  const { allTokens, admins } = useAdminData(authReady, uid, role);
  const {
    notifications,
    notificationPermission,
    confirmation,
    showConfirmation,
    clearConfirmation,
    handleRequestNotifications,
    handleDismissNotification,
  } = useNotifications({
    uid,
    loadingMyTokens,
    myTokens,
    activeTokens,
    queueStats,
  });

  const [view, setView] = useState<AppView>(() =>
    window.location.hash === '#display' ? 'display' : 'services'
  );
  const [adminTab, setAdminTab] = useState<AdminTab>('queue');
  const [selectedLiveTokenId, setSelectedLiveTokenId] = useState<string | null>(null);
  const [justCreatedTokenId, setJustCreatedTokenId] = useState<string | null>(null);
  const [calledAnimTokenIds, setCalledAnimTokenIds] = useState<Set<string>>(() => new Set());
  const [nearAnimTokenIds, setNearAnimTokenIds] = useState<Set<string>>(() => new Set());
  const prevAnimTokensRef = useRef<Map<string, { status: TokenStatus; isNear: boolean }> | null>(null);
  const [issuingServiceId, setIssuingServiceId] = useState<string | null>(null);
  const [serviceActionError, setServiceActionError] = useState<string | null>(null);
  const [pendingJoinServiceId, setPendingJoinServiceId] = useState<string | null>(() => {
    const fromUrl = parseJoinServiceId(window.location.search, window.location.hash);
    if (fromUrl) {
      try {
        sessionStorage.setItem('campusqueue_pending_join', fromUrl);
      } catch {
        // Ignore storage restrictions
      }
      return fromUrl;
    }
    try {
      return sessionStorage.getItem('campusqueue_pending_join');
    } catch {
      return null;
    }
  });

  const clearPendingJoin = useCallback(() => {
    setPendingJoinServiceId(null);
    try {
      sessionStorage.removeItem('campusqueue_pending_join');
    } catch {
      // Ignore storage restrictions
    }
    if (window.location.search.includes('join=') || window.location.hash.startsWith('#join=')) {
      const nextHash = window.location.hash.startsWith('#join=') ? '' : window.location.hash;
      history.replaceState(null, '', window.location.pathname + nextHash);
    }
  }, []);

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#display') {
        setView('display');
      }
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const consumePrintAnim = useCallback((tokenId: string) => {
    setJustCreatedTokenId((prev) => (prev === tokenId ? null : prev));
  }, []);

  const consumeCalledAnim = useCallback((tokenId: string) => {
    setCalledAnimTokenIds((prev) => {
      if (!prev.has(tokenId)) return prev;
      const next = new Set(prev);
      next.delete(tokenId);
      return next;
    });
  }, []);

  const consumeNearAnim = useCallback((tokenId: string) => {
    setNearAnimTokenIds((prev) => {
      if (!prev.has(tokenId)) return prev;
      const next = new Set(prev);
      next.delete(tokenId);
      return next;
    });
  }, []);

  // Track live transitions per token once initial data has loaded (never replay on reload)
  useEffect(() => {
    if (!uid) {
      prevAnimTokensRef.current = null;
      setJustCreatedTokenId(null);
      setCalledAnimTokenIds(new Set());
      setNearAnimTokenIds(new Set());
      return;
    }
    if (loadingMyTokens) return;

    const nextMap = new Map<string, { status: TokenStatus; isNear: boolean }>();
    for (const token of myTokens) {
      const ahead = computePeopleAheadForToken(token, queueStats[token.serviceId]);
      const isNear = token.status === 'waiting' && ahead <= 3;
      nextMap.set(token.tokenId, { status: token.status, isNear });
    }

    if (prevAnimTokensRef.current === null) {
      prevAnimTokensRef.current = nextMap;
      return;
    }

    const newlyCalled: string[] = [];
    const newlyNear: string[] = [];
    for (const token of myTokens) {
      const prev = prevAnimTokensRef.current.get(token.tokenId);
      const next = nextMap.get(token.tokenId);
      if (!next) continue;
      if (prev && prev.status !== 'serving' && next.status === 'serving') {
        newlyCalled.push(token.tokenId);
      }
      if (next.isNear && ((prev && !prev.isNear) || (!prev && justCreatedTokenId === token.tokenId))) {
        newlyNear.push(token.tokenId);
      }
    }

    prevAnimTokensRef.current = nextMap;

    if (newlyCalled.length > 0) {
      if (justCreatedTokenId && newlyCalled.includes(justCreatedTokenId)) {
        setJustCreatedTokenId(null);
      }
      setCalledAnimTokenIds((prev) => {
        const next = new Set(prev);
        newlyCalled.forEach((id) => next.add(id));
        return next;
      });
    }
    if (newlyNear.length > 0) {
      setNearAnimTokenIds((prev) => {
        const next = new Set(prev);
        newlyNear.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [uid, loadingMyTokens, myTokens, queueStats, justCreatedTokenId]);

  const navigateTo = useCallback((nextView: AppView) => {
    setView(nextView);
    if (nextView !== 'live') {
      setJustCreatedTokenId(null);
    }
    if (nextView === 'display') {
      window.location.hash = 'display';
    } else if (window.location.hash === '#display') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const handleGenerateToken = async (serviceId: string) => {
    if (!user) return;
    setIssuingServiceId(serviceId);
    setServiceActionError(null);
    try {
      const token = await generateStudentToken(serviceId, user);
      if (pendingJoinServiceId === serviceId) {
        clearPendingJoin();
      }
      setSelectedLiveTokenId(token.tokenId);
      setJustCreatedTokenId(token.tokenId);
      navigateTo('live');
      showConfirmation(`Token ${token.code} created for ${token.serviceName}.`);
    } catch (err) {
      setServiceActionError(extractFriendlyErrorMessage(err));
    } finally {
      setIssuingServiceId(null);
    }
  };

  const handleCancelToken = async (token: TokenRecord) => {
    if (!user) return;
    await cancelStudentToken(token, user.uid);
    showConfirmation(`Token ${token.code} cancelled.`);
  };

  const handleRateToken = async (token: TokenRecord, rating: number) => {
    if (!user) return;
    await submitTokenRating(token, user.uid, rating);
    showConfirmation(`Thanks! You rated ${token.serviceName} (${token.code}) ${rating} out of 5.`);
  };

  // Public Display Screen works without login and shows token/counter numbers only
  if (view === 'display') {
    return (
      <DisplayScreen
        services={services}
        counters={counters}
        queueStats={queueStats}
        loading={loadingPublic}
        onExit={() => navigateTo('services')}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FFF8EC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#14142B] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#4A4A68]">Loading CampusQueue...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const pendingJoinService = pendingJoinServiceId
      ? services.find((s) => s.id === pendingJoinServiceId && s.isActive) ?? null
      : null;
    return (
      <SignInScreen
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
        onOpenDisplay={() => navigateTo('display')}
        services={services}
        queueStats={queueStats}
        counters={counters}
        loadingPublic={loadingPublic}
        pendingJoinService={pendingJoinService}
      />
    );
  }

  const navItems: { id: AppView; label: string; icon: typeof Ticket }[] = [
    { id: 'services', label: 'Services', icon: LayoutGrid },
    { id: 'live', label: 'Live Token', icon: Radio },
    { id: 'history', label: 'History', icon: History },
    ...(role === 'admin' ? [{ id: 'admin' as AppView, label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#FFF8EC] text-[#14142B] flex flex-col pb-20 md:pb-8">
      <NotificationToastStack
        notifications={notifications}
        onDismiss={handleDismissNotification}
        onOpenLive={() => navigateTo('live')}
      />

      {/* Compact single-row Top Bar (<= 56px mobile height to preserve 15% sticky cap) */}
      <header className="sticky top-0 z-30 bg-[#FFF8EC]/95 backdrop-blur-md border-b border-[#E0D2B8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => navigateTo('services')}
            className="font-display text-lg font-extrabold tracking-tight text-[#14142B] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
          >
            <Ticket className="w-5 h-5 text-[#14142B] shrink-0" aria-hidden="true" />
            CampusQueue
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`text-sm font-semibold transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#14142B] border-[#14142B]'
                      : 'text-[#4A4A68] border-transparent hover:text-[#14142B]'
                  }`}
                >
                  {item.label}
                  {item.id === 'live' && activeTokens.length > 0 && (
                    <span className="font-mono text-xs ml-1 text-[#065F46] font-bold">({activeTokens.length})</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => navigateTo('display')}
              className="text-sm font-semibold text-[#4A4A68] hover:text-[#14142B] transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 border-transparent cursor-pointer inline-flex items-center gap-1.5"
            >
              <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
              Display Board
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('display')}
              aria-label="Open Now Serving display board"
              className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-[#14142B] hover:bg-[#EFE4CF] cursor-pointer"
            >
              <Monitor className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut(() => navigateTo('services'))}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[#D4C4A5] bg-[#FFFCF5] text-[#14142B] text-xs sm:text-sm font-semibold hover:bg-[#F3E9D7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {confirmation && (
          <div
            key={confirmation.id}
            role="status"
            aria-live="polite"
            className="mb-5 rounded-xl border border-[#86C996] bg-[#E6F4E9] px-4 py-3 text-sm font-medium text-[#14532D] flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-[#065F46] shrink-0" aria-hidden="true" />
              <span>{confirmation.text}</span>
            </span>
            <button
              type="button"
              onClick={clearConfirmation}
              aria-label="Dismiss confirmation message"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg text-[#14532D] hover:bg-[#D1EBDA] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {publicError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {publicError}
          </div>
        )}

        {view === 'services' && (
          <StudentServicesView
            services={services}
            counters={counters}
            queueStats={queueStats}
            hourlyStats={hourlyStats}
            activeTokens={activeTokens}
            loading={loadingPublic}
            error={serviceActionError}
            issuingServiceId={issuingServiceId}
            focusedServiceId={pendingJoinServiceId}
            onClearFocusedService={clearPendingJoin}
            onGenerateToken={handleGenerateToken}
            onOpenLiveToken={(id) => {
              setSelectedLiveTokenId(id);
              navigateTo('live');
            }}
          />
        )}

        {view === 'live' && (
          <LiveTokenView
            activeTokens={activeTokens}
            myTokens={myTokens}
            selectedTokenId={selectedLiveTokenId}
            onSelectToken={setSelectedLiveTokenId}
            services={services}
            counters={counters}
            queueStats={queueStats}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotifications}
            onCancelToken={handleCancelToken}
            onGoToServices={() => navigateTo('services')}
            recentUnratedToken={recentUnratedToken}
            onRateToken={handleRateToken}
            justCreatedTokenId={justCreatedTokenId}
            calledAnimTokenIds={calledAnimTokenIds}
            nearAnimTokenIds={nearAnimTokenIds}
            onConsumePrintAnim={consumePrintAnim}
            onConsumeCalledAnim={consumeCalledAnim}
            onConsumeNearAnim={consumeNearAnim}
          />
        )}

        {view === 'history' && (
          <TokenHistoryView
            tokens={myTokens}
            loading={loadingMyTokens}
            error={myTokensError}
            onRateToken={handleRateToken}
          />
        )}

        {view === 'admin' && role === 'admin' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14142B]">
                  Admin Console
                </h1>
                <p className="text-sm text-[#4A4A68] mt-1">
                  Manage campus queues, counters, services, and daily performance.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#EFE4CF] rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setAdminTab('queue')}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    adminTab === 'queue' ? 'bg-[#14142B] text-[#FFF8EC]' : 'text-[#353552] hover:text-[#14142B]'
                  }`}
                >
                  <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Queues
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('manage')}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    adminTab === 'manage' ? 'bg-[#14142B] text-[#FFF8EC]' : 'text-[#353552] hover:text-[#14142B]'
                  }`}
                >
                  <Settings2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Manage
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('analytics')}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    adminTab === 'analytics' ? 'bg-[#14142B] text-[#FFF8EC]' : 'text-[#353552] hover:text-[#14142B]'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Analytics
                </button>
              </div>
            </div>

            {adminTab === 'queue' && (
              <AdminQueuePanel
                services={services}
                counters={counters}
                queueStats={queueStats}
                allTokens={allTokens}
                onCallNext={(counter) => adminCallNextToken(counter)}
                onFinishToken={adminFinishCounterToken}
                onUpdateWaitingToken={adminUpdateWaitingToken}
                onToggleCounterOpen={async (counter) => {
                  await updateCounterDetails(counter, { isOpen: !counter.isOpen });
                }}
              />
            )}

            {adminTab === 'manage' && (
              <AdminManagePanel
                services={services}
                counters={counters}
                queueStats={queueStats}
                admins={admins}
                currentUserEmail={user.email || ''}
                onSeedDefaults={seedDefaultServices}
                onCreateService={async (input) => {
                  await createService(input);
                }}
                onUpdateService={updateService}
                onDeleteService={deleteService}
                onCreateCounter={async (svc, input) => {
                  await createCounter(svc, input);
                }}
                onUpdateCounter={updateCounterDetails}
                onDeleteCounter={deleteCounter}
                onAddAdmin={async (email, name) => {
                  await addAdminEmail(email, name, user.email || user.uid);
                }}
                onRemoveAdmin={removeAdminEmail}
              />
            )}

            {adminTab === 'analytics' && (
              <Suspense
                fallback={
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" aria-busy="true" aria-label="Loading analytics charts">
                    <div className="h-72 rounded-2xl bg-[#FFFCF5] border border-[#DFD2BA] animate-pulse" />
                    <div className="h-72 rounded-2xl bg-[#FFFCF5] border border-[#DFD2BA] animate-pulse" />
                  </div>
                }
              >
                <AdminAnalyticsPanel tokens={allTokens} />
              </Suspense>
            )}
          </div>
        )}
      </main>

      {/* Fixed Mobile Bottom Tab Bar (64px + 56px top bar = 120px <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFF8EC]/95 backdrop-blur-md border-t border-[#E0D2B8] pb-safe"
      >
        <div
          className={`grid h-16 items-center ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] h-full gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#14142B]' : 'text-[#5A5A75] hover:text-[#14142B]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className={`text-[11px] tracking-tight whitespace-nowrap ${active ? 'font-bold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CampusQueueApp />
    </ErrorBoundary>
  );
}
