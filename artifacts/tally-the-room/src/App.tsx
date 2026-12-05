import { useEffect, useMemo, useState, type ButtonHTMLAttributes, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, Show, SignIn, SignUp, useAuth, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import {
  Activity as ActivityIcon, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3,
  Bell, CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp, ContactRound,
  Download, ExternalLink, FileUp, Filter, Globe2, LayoutDashboard, Link2, ListFilter,
  LoaderCircle, LogOut, Mail, Menu, MoreHorizontal, Plus, Search, Settings2, Sparkles,
  UsersRound, X, Zap,
} from 'lucide-react';
import {
  getGetActivityQueryKey, getGetCampaignsQueryKey, getGetContactsQueryKey,
  getGetDashboardQueryKey, getGetDealsQueryKey, getGetEventQueryKey,
  getGetEventRegistrationsQueryKey, getGetEventsQueryKey, getGetPublicEventQueryKey,
  getGetTeamQueryKey, getGetWorkspaceQueryKey, useAddTeamMember, useCloseEvent, useCommitContactImport, useCreateCampaign,
  useCreateContact, useCreateDeal, useCreateEvent, useCreateRegistration, useCreateWorkspace,
  useGetActivity, useGetCampaigns, useGetContacts, useGetDashboard, useGetDeals,
  useGetEvent, useGetEventRegistrations, useGetEvents, useGetPublicEvent,
  useGetTeam, useGetWorkspace, useHealthCheck, useRemoveTeamMember, useUpdateTeamMember, usePreviewContactImport, usePublishEvent,
  useRegisterForPublicEvent, useUpdateContact, useUpdateDeal, useUpdateEvent, useUpdateRegistration,
  useUpdateWorkspace,
} from '@workspace/api-client-react';
import type {
  ActivityEntry, Campaign, Contact, Deal, DealStage, Event, ImportPreview, Registration,
} from '@workspace/api-client-react';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000, refetchOnWindowFocus: false } },
});

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#208b6a',
    colorForeground: '#263247',
    colorMutedForeground: '#69778c',
    colorDanger: '#c94c52',
    colorBackground: '#ffffff',
    colorInput: '#ffffff',
    colorInputForeground: '#263247',
    colorNeutral: '#263247',
    fontFamily: 'Inter, sans-serif',
    borderRadius: '8px',
  },
  elements: {
    rootBox: { width: '100%', display: 'flex', justifyContent: 'center' },
    cardBox: { background: '#fff', border: '1px solid #e2e8ee', borderRadius: '16px', width: '440px', maxWidth: '100%', overflow: 'hidden', boxShadow: '0 18px 50px rgba(31,50,73,.08)' },
    card: { boxShadow: 'none', border: '0', background: 'transparent' },
    footer: { boxShadow: 'none', border: '0', background: 'transparent' },
    headerTitle: { color: '#243146', fontWeight: 650 },
    headerSubtitle: { color: '#68768a' },
    socialButtonsBlockButtonText: { color: '#344259' },
    formFieldLabel: { color: '#344259' },
    footerActionLink: { color: '#208b6a' },
    footerActionText: { color: '#68768a' },
    dividerText: { color: '#68768a' },
    identityPreviewEditButton: { color: '#208b6a' },
    formFieldSuccessText: { color: '#208b6a' },
    alertText: { color: '#a52d36' },
    logoBox: { marginBottom: '12px' },
    logoImage: { maxHeight: '36px' },
    socialButtonsBlockButton: { borderRadius: '8px', borderColor: '#dce3e9' },
    formButtonPrimary: { background: '#208b6a', borderRadius: '8px', fontWeight: 600 },
    formFieldInput: { borderRadius: '8px', borderColor: '#dce3e9' },
    footerAction: { color: '#68768a' },
    dividerLine: { background: '#e5e9ee' },
    alert: { borderRadius: '8px' },
    otpCodeFieldInput: { borderRadius: '8px' },
    formFieldRow: { color: '#344259' },
    main: { color: '#263247' },
  },
};

const navItems = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Events', href: '/events', icon: CalendarDays },
  { label: 'Contacts', href: '/contacts', icon: UsersRound },
  { label: 'Pipeline', href: '/pipeline', icon: BarChart3 },
  { label: 'Campaigns', href: '/campaigns', icon: Mail },
  { label: 'Activity', href: '/activity', icon: ActivityIcon },
];

const money = (pence?: number | null) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format((pence || 0) / 100);
const dateShort = (date?: string | null) => date ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date)) : '—';
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'quiet' }) {
  const styles = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    ghost: 'btn-ghost',
    quiet: 'btn-quiet',
  };
  return <button className={`btn ${styles[variant]} ${className}`} {...props}>{children}</button>;
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-title-row"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="title-action">{action}</div>}</div>;
}

function LoadingRows({ rows = 4 }: { rows?: number }) {
  return <div className="skeleton-stack" aria-label="Loading"><span className="skeleton-line wide" />{Array.from({ length: rows }, (_, i) => <div className="skeleton-row" key={i}><span className="skeleton avatar" /><span className="skeleton-line" /><span className="skeleton-line short" /></div>)}</div>;
}

function QueryState({ loading, error, retry, children, empty, hasData = true }: { loading: boolean; error: boolean; retry: () => void; children: ReactNode; empty?: ReactNode; hasData?: boolean }) {
  if (loading) return <LoadingRows />;
  if (error) return <div className="state-card"><div className="state-icon"><CircleHelp size={19} /></div><h3>We couldn’t load this just now</h3><p>Your work is safe. Check your connection and give it another try.</p><Button variant="secondary" onClick={retry} data-testid="button-retry-load">Try again</Button></div>;
  if (!hasData) return <>{empty || <EmptyState title="Nothing here yet" detail="When something arrives, it will show up here." />}</>;
  return <>{children}</>;
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-mark"><Sparkles size={19} /></div><h3>{title}</h3><p>{detail}</p>{action}</div>;
}

function StatusPill({ value }: { value: string }) {
  const normalized = value.toLowerCase().replace('_', ' ');
  return <span className={`status-pill status-${normalized.replace(/\s/g, '-')}`} data-testid={`status-${normalized.replace(/\s/g, '-')}`}>{normalized}</span>;
}

function Warmth({ status, score }: { status: string; score?: number }) {
  return <span className={`warmth warmth-${status}`} data-testid={`status-warmth-${status}`}><i />{status.charAt(0).toUpperCase() + status.slice(1)}{score !== undefined && <small>{score}</small>}</span>;
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return <span className={`brand-mark ${compact ? 'brand-mark-small' : ''}`} aria-hidden="true"><span /><span /><span /></span>;
}

function Landing() {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <Redirect to="/dashboard" />;
  return <main className="landing">
    <header className="landing-nav"><Link href="/" className="brand-lockup" data-testid="link-home-brand"><BrandMark /><b>TallyTheRoom</b></Link><nav><a href="#how-it-works" data-testid="link-how-it-works">How it works</a><a href="#features" data-testid="link-features">What you can do</a></nav><div className="landing-actions"><Link href="/sign-in" className="text-link" data-testid="link-sign-in">Sign in</Link><Link href="/sign-up" className="btn btn-primary" data-testid="link-create-workspace">Start free <ArrowRight size={15} /></Link></div></header>
    <section className="landing-hero">
      <div className="hero-copy">
        <div className="hero-kicker"><span className="live-dot" /> MADE FOR THE PEOPLE WHO RUN THE ROOM</div>
        <h1>Good workshops.<br /><em>Even better follow-up.</em></h1>
        <p>Keep registrations, people and the next conversation in one quietly useful place. Built for independent training teams — not enterprise sales departments.</p>
        <div className="hero-buttons"><Link href="/sign-up" className="btn btn-primary btn-large" data-testid="link-start-free">Create your workspace <ArrowRight size={16} /></Link><Link href="/sign-in" className="hero-signin" data-testid="link-sign-in-hero">Already have an account? Sign in</Link></div>
        <div className="hero-proof"><span className="proof-avatars"><i>JM</i><i>SA</i><i>EK</i></span><span>For small teams who make learning happen.</span></div>
      </div>
      <div className="hero-preview-wrap" aria-label="Preview of the TallyTheRoom workspace">
        <div className="preview-halo" />
        <div className="dashboard-preview">
          <div className="preview-top"><div className="preview-brand"><BrandMark compact /> <b>Southbank Learning</b><ChevronDown size={13} /></div><span className="preview-avatar">S</span></div>
          <div className="preview-content"><div className="preview-greeting"><span>MONDAY, 14 OCTOBER</span><b>Your room at a glance</b></div><div className="preview-stats"><div><small>Registrations</small><strong>186</strong><em>↑ 12.4%</em></div><div><small>Attendance</small><strong>84.8%</strong><em>↑ 4.2%</em></div><div><small>Won revenue</small><strong>£8,450</strong><em>↑ £1,250</em></div></div>
          <div className="preview-lower"><div className="preview-events"><div className="preview-heading"><b>Coming up</b><span>See all</span></div><div className="preview-event"><div className="date-chip"><b>22</b><small>OCT</small></div><div><b>Confident facilitation</b><small>12 of 16 places filled</small></div><span className="progress"><i style={{ width: '75%' }} /></span></div><div className="preview-event"><div className="date-chip cyan"><b>06</b><small>NOV</small></div><div><b>Coaching conversations</b><small>8 of 14 places filled</small></div><span className="progress"><i style={{ width: '57%' }} /></span></div></div><div className="preview-leads"><div className="preview-heading"><b>Warm follow-ups</b><span className="hot-count">3</span></div><div className="lead-mini"><i>AM</i><span><b>Alex Morgan</b><small>Asked about in-house</small></span><Warmth status="hot" /></div><div className="lead-mini"><i className="alt">JT</i><span><b>Jamie Taylor</b><small>Attended twice</small></span><Warmth status="warm" /></div></div></div></div>
          <div className="preview-footer"><span><span className="live-dot" /> All your events, one clear view</span><span>tallytheroom.co.uk</span></div>
        </div>
        <div className="floating-note"><span className="note-check"><Check size={13} /></span><span><b>New registration</b><small>Sam Patel · 2 mins ago</small></span></div>
      </div>
      <div className="hero-footnote"><span>REGISTRATION</span><i /><span>RELATIONSHIPS</span><i /><span>REVENUE</span></div>
    </section>
    <section className="trust-band"><span>One small system for the work around the workshop.</span><div><b>EVENTS</b><span>+</span><b>PEOPLE</b><span>+</span><b>FOLLOW-THROUGH</b></div></section>
    <section className="story-section" id="how-it-works"><div className="section-intro"><span className="eyebrow">THE WHOLE PICTURE, WITHOUT THE BLOAT</span><h2>From first sign-up<br />to the next yes.</h2><p>There’s a lot of value in the room. TallyTheRoom helps you hold onto it after everyone goes home.</p></div><div className="story-steps"><article><span className="step-num">01</span><div className="step-icon"><CalendarDays size={19} /></div><h3>Put a date in the diary</h3><p>Set up one-off or recurring sessions, share a clean registration page, and keep every attendee accounted for.</p><span className="step-line" /></article><article><span className="step-num">02</span><div className="step-icon cyan-step"><ContactRound size={19} /></div><h3>Remember the people</h3><p>Know who came, who’s interested, and who deserves a thoughtful follow-up — without another spreadsheet.</p><span className="step-line" /></article><article><span className="step-num">03</span><div className="step-icon indigo-step"><BarChart3 size={19} /></div><h3>See what’s working</h3><p>Track turnout, revenue and opportunities from each event, so you can make the next one even better.</p><span className="step-line" /></article></div></section>
    <section className="feature-section" id="features"><div className="feature-panel"><div><span className="eyebrow">A LITTLE LESS ADMIN</span><h2>Small-team tools.<br /><em>Room to grow.</em></h2><p>Keep the important bits close at hand, and leave the enterprise machinery where it belongs.</p><Link href="/sign-up" className="btn btn-primary" data-testid="link-build-workspace">Build your workspace <ArrowRight size={15} /></Link></div><div className="feature-list"><div><span>01</span><div><b>Events that stay organised</b><small>Capacity, waitlists, attendance and revenue in one view.</small></div><Check size={16} /></div><div><span>02</span><div><b>Warmth without guesswork</b><small>See the next conversation, not just a pile of contacts.</small></div><Check size={16} /></div><div><span>03</span><div><b>Follow-ups on your terms</b><small>Draft audience-specific updates. Email sending stays off until connected.</small></div><Check size={16} /></div><div><span>04</span><div><b>Honest event economics</b><small>Understand which workshops bring people — and revenue — back.</small></div><Check size={16} /></div></div></div></section>
    <section className="closing-section"><div className="closing-rule" /><div><span className="eyebrow">YOUR NEXT GREAT SESSION STARTS HERE</span><h2>Make room for the work<br />that matters.</h2><Link href="/sign-up" className="btn btn-primary btn-large" data-testid="link-create-account">Create a free workspace <ArrowRight size={16} /></Link></div><div className="closing-side"><p>No complicated setup.<br />No sales process.<br />Just your next workshop.</p><BrandMark /></div></section>
    <footer className="landing-footer"><Link href="/" className="brand-lockup"><BrandMark compact /><b>TallyTheRoom</b></Link><span>Built for the people behind good learning.</span><div><Link href="/sign-in" data-testid="link-footer-sign-in">Sign in</Link><span>© TallyTheRoom</span></div></footer>
  </main>;
}

function AuthPage({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  return <main className="auth-page"><div className="auth-backdrop" /><div className="auth-top"><Link href="/" className="brand-lockup" data-testid="link-auth-brand"><BrandMark /><b>TallyTheRoom</b></Link><span>Less admin. More good learning.</span></div><div className="auth-content"><div className="auth-context"><span className="eyebrow">A CLEARER WAY TO RUN YOUR EVENTS</span><h1>{mode === 'sign-in' ? 'Welcome back.' : 'Your room is ready.'}</h1><p>{mode === 'sign-in' ? 'Pick up where your team left off.' : 'Create your account, then make a workspace for your training team.'}</p><div className="auth-perks"><span><Check size={15} /> Events and registration in one place</span><span><Check size={15} /> Follow-up that feels human</span><span><Check size={15} /> No enterprise CRM overhead</span></div></div>{mode === 'sign-in' ? <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /> : <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />}</div><footer className="auth-footer"><span>© TallyTheRoom</span><Link href="/" data-testid="link-back-home">Back to home <ArrowRight size={13} /></Link></footer></main>;
}

function Protected({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <div className="auth-loading"><div className="skeleton loading-logo" /><div className="skeleton loading-bar" /><div className="skeleton loading-bar short" /></div>;
  if (!isSignedIn) return <Redirect to="/" />;
  return <>{children}</>;
}

function AppHome() {
  const { isLoaded, isSignedIn } = useAuth();
  const workspace = useGetWorkspace({ query: { enabled: !!isSignedIn, queryKey: getGetWorkspaceQueryKey() } });
  if (isLoaded && isSignedIn && workspace.isError) return <Redirect to="/onboarding" />;
  if (isLoaded && isSignedIn && workspace.data) return <Redirect to="/dashboard" />;
  if (isLoaded && isSignedIn) return <div className="auth-loading"><div className="skeleton loading-logo" /><div className="skeleton loading-bar" /></div>;
  return <Landing />;
}

function WorkspaceFrame({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [, setLocation] = useLocation();
  const { signOut } = useClerk();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const workspace = useGetWorkspace();
  const health = useHealthCheck();
  const team = useGetTeam();
  const me = team.data?.me;
  const org = workspace.data;
  const name = org?.name || 'Your workspace';
  const selected = location === '/' ? '/dashboard' : location;
  const [menuOpen, setMenuOpen] = useState(false);
  return <Protected><div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Link href="/dashboard" className="brand-lockup" data-testid="link-workspace-brand"><BrandMark /><b>TallyTheRoom</b></Link><button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu" data-testid="button-close-menu"><X size={17} /></button></div>
      <button className="workspace-switcher" onClick={() => setMenuOpen(!menuOpen)} data-testid="button-workspace-menu"><span className="workspace-monogram">{initials(name)}</span><span className="workspace-label"><b>{name}</b><small>Training workspace</small></span><ChevronDown size={15} /></button>
      {menuOpen && <div className="workspace-popover"><span className="popover-label">YOUR WORKSPACE</span><Link href="/settings" onClick={() => setMenuOpen(false)} data-testid="link-workspace-settings"><Settings2 size={15} /> Workspace settings</Link><button onClick={() => signOut({ redirectUrl: basePath || '/' })} data-testid="button-sign-out"><LogOut size={15} /> Sign out</button></div>}
      <div className="sidebar-section-label">WORKSPACE</div>
      <nav className="sidebar-nav">{navItems.map(({ label, href, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${selected === href || (href === '/events' && selected.startsWith('/events')) ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)} data-testid={`link-nav-${label.toLowerCase()}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'Pipeline' && <span className="nav-accent" />}</Link>)}</nav>
      <div className="sidebar-section-label sidebar-tools-label">TOOLS</div>
      <nav className="sidebar-nav"><Link href="/import" className={`nav-link ${selected === '/import' ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)} data-testid="link-nav-import"><FileUp size={17} strokeWidth={1.8} /><span>Import contacts</span></Link><Link href="/settings" className={`nav-link ${selected === '/settings' ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)} data-testid="link-nav-settings"><Settings2 size={17} strokeWidth={1.8} /><span>Settings</span></Link></nav>
      <div className="sidebar-spacer" />
      <Link href="/events/new" className="sidebar-cta" data-testid="link-sidebar-new-event"><span><Plus size={16} /></span><b>Create an event</b><kbd>⌘ N</kbd></Link>
      <div className="sidebar-bottom"><div className="connection-state"><span className={health.isError ? 'offline-dot' : 'live-dot'} />{health.isError ? 'Connection issue' : 'All systems ready'}</div><button className="profile-button" onClick={() => setMenuOpen(!menuOpen)} data-testid="button-profile"><span className="profile-avatar">{initials(me?.name || '…').slice(0, 1)}</span><span><b>{me?.name || 'Loading…'}</b><small>{me ? roleLabel(me.role) : ''}</small></span><MoreHorizontal size={17} /></button></div>
    </aside>
    {mobileOpen && <button className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" data-testid="button-close-sidebar-scrim" />}
    <div className="main-area"><header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu" data-testid="button-open-menu"><Menu size={19} /></button><div className="breadcrumbs"><span>{name}</span><ChevronRight size={14} /><b>{navItems.find((item) => selected.startsWith(item.href))?.label || (selected === '/import' ? 'Import contacts' : selected.startsWith('/settings') ? 'Settings' : selected === '/events/new' ? 'New event' : 'Event details')}</b></div><div className="topbar-right"><button className="topbar-icon" aria-label="Notifications" onClick={() => setLocation('/activity')} data-testid="button-notifications"><Bell size={17} /><i /></button><span className="topbar-divider" /><button className="topbar-help" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)} data-testid="button-help"><CircleHelp size={16} /><span>Help</span></button>{helpOpen && <div className="help-popover"><b>Need a hand?</b><p>Start with your events, follow the people who show interest, and keep a note of what works.</p><Link href="/activity" onClick={() => setHelpOpen(false)} data-testid="link-help-activity">See recent activity <ArrowRight size={13} /></Link></div>}</div></header><main className="workspace-main page-enter">{children}</main></div>
  </div></Protected>;
}

function WorkspaceSetup() {
  const create = useCreateWorkspace();
  const cache = useQueryClient();
  const [, setLocation] = useLocation();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const slug = slugify(name);
  function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    create.mutate({ data: { name: name.trim(), slug } }, {
      onSuccess: () => { cache.invalidateQueries({ queryKey: getGetWorkspaceQueryKey() }); setLocation('/dashboard'); },
      onError: () => setError('We couldn’t create that workspace. Please check the name and try again.'),
    });
  }
  return <Protected><main className="setup-page"><div className="setup-top"><Link href="/" className="brand-lockup"><BrandMark /><b>TallyTheRoom</b></Link><span>Step 1 of 1</span></div><div className="setup-card"><div className="setup-icon"><BrandMark compact /></div><span className="eyebrow">A SPACE FOR YOUR TEAM</span><h1>Give your workspace a name.</h1><p>This is the home for your events, attendees and follow-ups. You can change this later.</p><form onSubmit={submit}><label htmlFor="workspace-name">Workspace name</label><input id="workspace-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Southbank Learning" required minLength={2} autoFocus data-testid="input-workspace-name" /><small className="input-note">{slug ? `Your workspace address: tallytheroom.co.uk/${slug}` : 'Choose a name your team will recognise.'}</small>{error && <div className="form-error" data-testid="text-workspace-error">{error}</div>}<Button type="submit" disabled={create.isPending || !slug} className="full-width" data-testid="button-create-workspace">{create.isPending ? <><LoaderCircle size={15} className="spin" /> Creating workspace</> : <>Create workspace <ArrowRight size={15} /></>}</Button></form><div className="setup-security"><Check size={14} /> Your workspace is private to your team</div></div><div className="setup-footer">Made for small training teams <span>·</span> No complicated setup</div></main></Protected>;
}

function DashboardPage() {
  const [range, setRange] = useState<'30' | '90' | '365'>('30');
  const q = useGetDashboard({ range: Number(range) as 30 | 90 | 365 });
  const dashboard = q.data;
  const firstName = useGetTeam().data?.me.name.split(' ')[0];
  const today = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).toUpperCase();
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const retry = () => q.refetch();
  return <div>
    <PageTitle eyebrow={`${today} · YOUR WORKSPACE`} title={firstName ? `${greeting}, ${firstName} 👋` : greeting} description="Here’s what’s happening with your events and people." action={<div className="title-actions"><select value={range} onChange={(e) => setRange(e.target.value as '30' | '90' | '365')} className="select-control" aria-label="Date range" data-testid="select-dashboard-range"><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option></select><Link href="/events/new" className="btn btn-primary" data-testid="link-create-event"><Plus size={16} /> New event</Link></div>} />
    <QueryState loading={q.isLoading} error={q.isError} retry={retry} hasData={!!dashboard}>
      {dashboard && <div className="dashboard-content">
        <div className="metric-grid">
          <MetricCard title="Registrations" value={String(dashboard.registrations)} meta="Across your events" icon={<UsersRound size={17} />} tint="green" trend="Activity is building" />
          <MetricCard title="Attendance rate" value={`${dashboard.attendanceRate}%`} meta={`${dashboard.noShowRate}% no-show rate`} icon={<Check size={17} />} tint="cyan" trend="Your room is filling" />
          <MetricCard title="Open pipeline" value={money(dashboard.pipelinePence)} meta="Potential training revenue" icon={<BarChart3 size={17} />} tint="indigo" trend="Keep conversations moving" />
          <MetricCard title="Revenue won" value={money(dashboard.wonPence)} meta="From event-led opportunities" icon={<ArrowUpRight size={17} />} tint="slate" trend="Built one session at a time" />
        </div>
        <SignupsChart days={dashboard.signupsLast7Days} />
        <div className="dashboard-columns">
          <section className="panel upcoming-panel"><div className="panel-heading"><div><h2>Coming up</h2><p>Your next sessions, at a glance.</p></div><Link href="/events" className="small-link" data-testid="link-all-events">All events <ArrowRight size={14} /></Link></div>
            {dashboard.upcomingEvents.length ? <div className="upcoming-list">{dashboard.upcomingEvents.map((event) => <EventListRow key={event.id} event={event} />)}</div> : <EmptyState title="Your calendar is open" detail="Create an event and your upcoming sessions will appear here." action={<Link href="/events/new" className="small-link" data-testid="link-dashboard-add-event"><Plus size={14} /> Create an event</Link>} />}
            <div className="panel-footer-link"><Link href="/events" data-testid="link-dashboard-view-calendar">View all events <ArrowRight size={14} /></Link></div>
          </section>
          <section className="panel lead-panel"><div className="panel-heading"><div><h2>People to follow up</h2><p>Warm leads with room to grow.</p></div><Link href="/contacts" className="small-link" data-testid="link-all-contacts">Contacts <ArrowRight size={14} /></Link></div>
            {dashboard.hotLeads.length ? <div className="hot-leads-list">{dashboard.hotLeads.slice(0, 5).map((contact) => <ContactMini key={contact.id} contact={contact} />)}</div> : <EmptyState title="No warm leads yet" detail="As people register and engage, useful follow-ups will find their way here." />}
            {dashboard.hotLeads.length > 0 && <div className="panel-footer-link"><Link href="/pipeline" data-testid="link-dashboard-pipeline">Open your pipeline <ArrowRight size={14} /></Link></div>}
          </section>
        </div>
        <div className="dashboard-columns lower-columns">
          <section className="panel revenue-panel"><div className="panel-heading"><div><h2>Events that bring people back</h2><p>Your strongest sessions by registrations.</p></div><Link href="/events" className="small-link" data-testid="link-event-performance">Performance <ArrowRight size={14} /></Link></div>{dashboard.topEvents.length ? <div className="top-event-list">{dashboard.topEvents.slice(0, 4).map((event, index) => <div className="top-event" key={event.id}><span className={`rank rank-${index + 1}`}>{String(index + 1).padStart(2, '0')}</span><div className="top-event-copy"><Link href={`/events/${event.id}`} data-testid={`link-top-event-${event.id}`}>{event.title}</Link><div className="mini-bar"><i style={{ width: `${Math.max(12, Math.round((event.registered / Math.max(1, dashboard.topEvents[0]?.registered)) * 100))}%` }} /></div></div><span className="top-event-count">{event.registered}<small>registered</small></span></div>)}</div> : <EmptyState title="Performance appears after your first event" detail="Once you’ve run a session, see which topics people come back for." />}</section>
          <ActivityPanel entries={dashboard.recentActivity} compact />
        </div>
      </div>}
    </QueryState>
  </div>;
}

function SignupsChart({ days }: { days: { date: string; count: number }[] }) {
  const total = days.reduce((sum, day) => sum + day.count, 0);
  // Dates arrive as YYYY-MM-DD; read them at midday UTC so the weekday never shifts.
  const label = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  const data = days.map((day) => ({ ...day, short: label(day.date, { weekday: 'short' }), long: label(day.date, { weekday: 'long', day: 'numeric', month: 'long' }) }));
  const summary = data.map((day) => `${day.long}: ${day.count}`).join(', ');
  return <section className="panel signups-panel" data-testid="panel-signups-7-days">
    <div className="panel-heading"><div><h2>Signups, last 7 days</h2><p>New registrations each day, including today.</p></div><span className="signups-total" data-testid="text-signups-total">{total} {total === 1 ? 'signup' : 'signups'}</span></div>
    <div className="signups-chart" role="img" aria-label={`Signups over the last 7 days. ${summary}.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke="#E5E7EB" />
          <XAxis dataKey="short" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
          <Tooltip cursor={{ fill: '#F8FAFC' }} labelFormatter={(_, items) => items?.[0]?.payload?.long ?? ''} formatter={(value) => [value, 'Signups']} contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12, color: '#0F172A' }} />
          <Bar dataKey="count" fill="#06B6D4" radius={[4, 4, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </section>;
}

function MetricCard({ title, value, meta, icon, tint, trend }: { title: string; value: string; meta: string; icon: ReactNode; tint: string; trend: string }) {
  return <article className="metric-card" data-testid={`metric-${slugify(title)}`}><div className="metric-top"><span>{title}</span><span className={`metric-icon ${tint}`}>{icon}</span></div><strong>{value}</strong><span className="metric-meta">{meta}</span><div className="metric-bottom"><span>{trend}</span><ArrowUpRight size={14} /></div></article>;
}

function EventListRow({ event }: { event: Event }) {
  const registered = event.capacity ? Math.min(100, Math.round((event.registered / event.capacity) * 100)) : 0;
  return <Link href={`/events/${event.id}`} className="event-list-row" data-testid={`row-upcoming-event-${event.id}`}><div className="calendar-badge"><b>{new Date(event.startsAt).getDate()}</b><small>{new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(new Date(event.startsAt)).toUpperCase()}</small></div><div className="event-row-main"><strong>{event.title}</strong><span>{dateShort(event.startsAt)}{event.venue ? ` · ${event.venue}` : ' · Online'}</span></div><div className="event-occupancy"><div className="occupancy-label"><span>{event.registered} / {event.capacity} places</span><b>{registered}%</b></div><span className="occupancy-track"><i style={{ width: `${registered}%` }} /></span></div><StatusPill value={event.status} /><ChevronRight className="row-chevron" size={15} /></Link>;
}

function ContactMini({ contact }: { contact: Contact }) {
  const fullName = `${contact.firstName} ${contact.lastName}`;
  return <Link href="/contacts" className="contact-mini" data-testid={`row-hot-lead-${contact.id}`}><span className="contact-avatar">{initials(fullName)}</span><span className="contact-mini-info"><b>{fullName}</b><small>{contact.company || 'Independent'}{contact.inHouseInterest ? ' · In-house interest' : ''}</small></span><Warmth status={contact.warmthStatus} score={contact.warmthScore} /><ChevronRight size={14} /></Link>;
}

function EventsPage() {
  const q = useGetEvents();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const events = q.data || [];
  const visible = useMemo(() => events.filter((event) => (filter === 'all' || event.status === filter) && event.title.toLowerCase().includes(search.toLowerCase())), [events, filter, search]);
  return <div><PageTitle eyebrow="YOUR PROGRAMME" title="Events" description="Plan sessions, watch registrations and see what each event brings in." action={<Link href="/events/new" className="btn btn-primary" data-testid="link-new-event"><Plus size={16} /> New event</Link>} />
    <section className="panel table-panel"><div className="table-toolbar"><div className="tab-filters" role="tablist">{['all', 'live', 'draft', 'closed'].map((item) => <button key={item} className={`filter-tab ${filter === item ? 'filter-tab-active' : ''}`} onClick={() => setFilter(item)} data-testid={`button-event-filter-${item}`}>{item === 'all' ? 'All events' : item[0].toUpperCase() + item.slice(1)}<span>{item === 'all' ? events.length : events.filter((event) => event.status === item).length}</span></button>)}</div><div className="table-tools"><label className="search-box"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events" aria-label="Search events" data-testid="input-search-events" /></label><button className="icon-button" title="Filter events" onClick={() => setFilter(filter === 'all' ? 'live' : 'all')} data-testid="button-toggle-event-filter"><Filter size={15} /></button></div></div>
      <QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={visible.length > 0} empty={<EmptyState title={search ? 'No matching events' : 'Your first event starts here'} detail={search ? 'Try a different search or clear the filter.' : 'Create a session, set your capacity and share your registration page.'} action={<Link href="/events/new" className="btn btn-primary" data-testid="link-empty-create-event"><Plus size={15} /> Create event</Link>} />}>
        <div className="responsive-table"><table><thead><tr><th>EVENT</th><th>DATE & LOCATION</th><th>REGISTRATIONS</th><th>REVENUE</th><th>STATUS</th><th /></tr></thead><tbody>{visible.map((event) => <tr key={event.id} data-testid={`row-event-${event.id}`}><td><Link href={`/events/${event.id}`} className="table-event-title" data-testid={`link-event-${event.id}`}>{event.title}</Link><span className="table-subtext">{event.pricePence ? money(event.pricePence) : 'Free'} · {event.capacity} places</span></td><td><span>{dateShort(event.startsAt)}</span><small>{event.venue || 'Online'}</small></td><td><span className="registration-count">{event.registered}<small> / {event.capacity}</small></span><span className="table-meter"><i style={{ width: `${Math.min(100, event.capacity ? event.registered / event.capacity * 100 : 0)}%` }} /></span></td><td className="amount-cell">{money(event.revenuePence)}</td><td><StatusPill value={event.status} /></td><td><Link href={`/events/${event.id}`} className="table-open" aria-label={`Open ${event.title}`} data-testid={`button-open-event-${event.id}`}><ArrowRight size={15} /></Link></td></tr>)}</tbody></table></div>
      </QueryState></section><div className="table-caption"><span><span className="live-dot" /> Your events, your numbers.</span><Link href="/activity" data-testid="link-events-activity">Recent event activity <ArrowRight size={13} /></Link></div>
  </div>;
}

function EventFormPage() {
  const create = useCreateEvent();
  const cache = useQueryClient();
  const [, setLocation] = useLocation();
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [venue, setVenue] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [price, setPrice] = useState('0');
  const [capacity, setCapacity] = useState('16');
  const [description, setDescription] = useState('');
  const [cost, setCost] = useState('0');
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [repeat, setRepeat] = useState<'none' | 'weekly' | 'monthly'>('none');
  const [occurrences, setOccurrences] = useState('4');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const count = repeat === 'none' ? 1 : Number(occurrences);
    let firstEvent: Event | undefined;
    try {
      for (let index = 0; index < count; index += 1) {
        const nextDate = new Date(startsAt);
        if (repeat === 'weekly') nextDate.setDate(nextDate.getDate() + index * 7);
        if (repeat === 'monthly') nextDate.setMonth(nextDate.getMonth() + index);
        const created = await create.mutateAsync({ data: { title: title.trim(), startsAt: nextDate.toISOString(), venue: venue || null, onlineUrl: onlineUrl || null, pricePence: Math.round(Number(price || 0) * 100), capacity: Number(capacity), waitlistEnabled, description, costPence: Math.round(Number(cost || 0) * 100) } });
        firstEvent ||= created;
      }
      if (firstEvent) {
        cache.invalidateQueries({ queryKey: getGetEventsQueryKey() });
        cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        cache.invalidateQueries({ queryKey: getGetActivityQueryKey() });
        setLocation(`/events/${firstEvent.id}`);
      }
    } catch {
      cache.invalidateQueries({ queryKey: getGetEventsQueryKey() });
      setError(firstEvent ? 'Some dates were saved before the remaining dates failed. Check your event list before trying again.' : 'We couldn’t save this event. Check the date, price and capacity, then try again.');
    }
  }
  return <div><div className="back-line"><Link href="/events" data-testid="link-back-events"><ArrowLeft size={15} /> All events</Link></div><PageTitle eyebrow="A NEW SESSION" title="Create an event" description="The basics first. You can edit details any time." />
    <form className="event-form-layout" onSubmit={submit}><section className="panel form-panel"><div className="form-section-title"><span>01</span><div><h2>Event details</h2><p>Give people a clear sense of what they’ll learn.</p></div></div><div className="form-grid"><Field label="Event title" required><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Confident facilitation" required minLength={3} data-testid="input-event-title" /></Field><Field label="Date and start time" required><input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required data-testid="input-event-starts-at" /></Field><Field label="Venue"><input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Studio 2, Southbank" data-testid="input-event-venue" /></Field><Field label="Online joining link"><input type="url" value={onlineUrl} onChange={(e) => setOnlineUrl(e.target.value)} placeholder="https://…" data-testid="input-event-online-url" /></Field><Field label="Description" full><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="What will attendees take away?" data-testid="input-event-description" /></Field></div></section>
    <aside className="event-form-aside"><section className="panel form-panel"><div className="form-section-title"><span>02</span><div><h2>Places & pricing</h2><p>Set the shape of the room.</p></div></div><div className="form-grid"><Field label="Ticket price (£)"><div className="input-prefix"><span>£</span><input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="input-event-price" /></div></Field><Field label="Capacity"><input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} required data-testid="input-event-capacity" /></Field><Field label="Estimated event cost (£)"><div className="input-prefix"><span>£</span><input type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} data-testid="input-event-cost" /></div></Field></div><label className="toggle-row"><span><b>Enable a waitlist</b><small>Let people join when places are full.</small></span><input type="checkbox" checked={waitlistEnabled} onChange={(e) => setWaitlistEnabled(e.target.checked)} data-testid="input-event-waitlist" /><i /></label><div className="repeat-controls"><Field label="Repeat"><select value={repeat} onChange={(e) => setRepeat(e.target.value as 'none' | 'weekly' | 'monthly')} data-testid="select-event-repeat"><option value="none">Does not repeat</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select></Field>{repeat !== 'none' && <Field label="Number of dates"><select value={occurrences} onChange={(e) => setOccurrences(e.target.value)} data-testid="select-event-occurrences">{[2, 3, 4, 6, 8, 12].map((count) => <option key={count} value={count}>{count} dates</option>)}</select></Field>}</div>{repeat !== 'none' && <p className="repeat-note">Each date is saved as its own event, so you can manage registrations separately.</p>}</section><div className="event-form-tip"><div className="tip-icon"><Globe2 size={17} /></div><div><b>Ready to share?</b><p>Your event gets a clean public registration page when you publish it.</p></div></div>{error && <div className="form-error" data-testid="text-event-create-error">{error}</div>}<div className="form-actions"><Link href="/events" className="btn btn-secondary" data-testid="link-cancel-event">Cancel</Link><Button type="submit" disabled={create.isPending || !startsAt} data-testid="button-save-event">{create.isPending ? <><LoaderCircle size={15} className="spin" /> Saving dates</> : <>{repeat === 'none' ? 'Save as draft' : `Create ${occurrences} drafts`} <ArrowRight size={15} /></>}</Button></div></aside></form>
  </div>;
}

function EventDetailPage({ id }: { id: number }) {
  const eventQ = useGetEvent(id, { query: { enabled: !!id, queryKey: getGetEventQueryKey(id) } });
  const regQ = useGetEventRegistrations(id, { query: { enabled: !!id, queryKey: getGetEventRegistrationsQueryKey(id) } });
  const cache = useQueryClient();
  const update = useUpdateEvent();
  const publish = usePublishEvent();
  const close = useCloseEvent();
  const addRegistration = useCreateRegistration();
  const updateRegistration = useUpdateRegistration();
  const [showAttendee, setShowAttendee] = useState(false);
  const [attendeeError, setAttendeeError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [attendee, setAttendee] = useState({ firstName: '', lastName: '', email: '', company: '', amountPaid: '0', inHouseInterest: false });
  const event = eventQ.data;
  const registrations = regQ.data || [];
  const workspaceQ = useGetWorkspace();
  const publicUrl = `${window.location.origin}${basePath}/e/${workspaceQ.data?.slug || 'workspace'}/${event?.slug || ''}`;
  const refreshEvent = () => { cache.invalidateQueries({ queryKey: getGetEventQueryKey(id) }); cache.invalidateQueries({ queryKey: getGetEventsQueryKey() }); cache.invalidateQueries({ queryKey: getGetEventRegistrationsQueryKey(id) }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); };
  function mutateStatus(action: 'publish' | 'close') {
    const mutation = action === 'publish' ? publish : close;
    mutation.mutate({ eventId: id }, { onSuccess: refreshEvent });
  }
  function copyLink() {
    navigator.clipboard?.writeText(publicUrl).then(() => { setCopyMessage('Link copied'); window.setTimeout(() => setCopyMessage(''), 1800); }).catch(() => setCopyMessage(publicUrl));
  }
  function addPerson(e: FormEvent) {
    e.preventDefault(); setAttendeeError('');
    addRegistration.mutate({ eventId: id, data: { firstName: attendee.firstName, lastName: attendee.lastName, email: attendee.email, company: attendee.company || null, amountPaidPence: Math.round(Number(attendee.amountPaid || 0) * 100), inHouseInterest: attendee.inHouseInterest } }, {
      onSuccess: () => { setShowAttendee(false); setAttendee({ firstName: '', lastName: '', email: '', company: '', amountPaid: '0', inHouseInterest: false }); refreshEvent(); cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); },
      onError: () => setAttendeeError('This attendee could not be added. Please check the details and try again.'),
    });
  }
  function setRegistrationStatus(registration: Registration, status: 'confirmed' | 'attended' | 'waitlisted' | 'no_show' | 'cancelled') {
    updateRegistration.mutate({ registrationId: registration.id, data: { status } }, { onSuccess: () => { refreshEvent(); cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); } });
  }
  if (eventQ.isLoading) return <LoadingRows />;
  if (eventQ.isError || !event) return <QueryState loading={false} error={eventQ.isError} retry={() => eventQ.refetch()}>{null}</QueryState>;
  return <div><div className="back-line"><Link href="/events" data-testid="link-event-back"><ArrowLeft size={15} /> All events</Link></div>
    <div className="event-detail-heading"><div><div className="event-title-kicker"><StatusPill value={event.status} /><span>Created {dateShort(event.createdAt)}</span></div><h1>{event.title}</h1><p><CalendarDays size={15} />{dateShort(event.startsAt)}{event.venue && <><span className="dot-separator">·</span>{event.venue}</>}</p></div><div className="event-detail-actions">{event.status === 'draft' && <Button onClick={() => mutateStatus('publish')} disabled={publish.isPending} data-testid="button-publish-event">{publish.isPending ? <LoaderCircle size={15} className="spin" /> : <Globe2 size={15} />} Publish event</Button>}{event.status === 'live' && <><Button variant="secondary" onClick={copyLink} data-testid="button-copy-event-link"><Link2 size={15} /> {copyMessage || 'Copy registration link'}</Button><Button variant="secondary" onClick={() => mutateStatus('close')} disabled={close.isPending} data-testid="button-close-event">{close.isPending ? <LoaderCircle size={15} className="spin" /> : 'Close event'}</Button></>}</div></div>
    <div className="event-detail-grid"><div className="event-main-col"><div className="event-metrics">
      <div className="event-stat"><span>Registered</span><strong>{event.registered}<small> / {event.capacity}</small></strong><div className="stat-track"><i style={{ width: `${Math.min(100, event.capacity ? event.registered / event.capacity * 100 : 0)}%` }} /></div></div>
      <div className="event-stat"><span>Attended</span><strong>{event.attended}</strong><small className="stat-copy">Checked in</small></div>
      <div className="event-stat"><span>Revenue</span><strong>{money(event.revenuePence)}</strong><small className="stat-copy">{event.registered} registrations</small></div>
      <div className="event-stat"><span>Return on spend</span><strong>{event.roiPct === null ? '—' : `${event.roiPct}%`}</strong><small className="stat-copy">Estimated cost {money(event.costPence)}</small></div>
    </div>
      <section className="panel attendee-panel"><div className="panel-heading attendee-heading"><div><h2>Attendees <span className="inline-count">{registrations.length}</span></h2><p>Keep the room in view, from signup to show-up.</p></div><Button variant="secondary" onClick={() => setShowAttendee(!showAttendee)} data-testid="button-add-attendee"><Plus size={15} /> Add attendee</Button></div>
      {showAttendee && <form className="attendee-add-form" onSubmit={addPerson}><div className="form-grid compact-form"><Field label="First name" required><input required value={attendee.firstName} onChange={(e) => setAttendee({ ...attendee, firstName: e.target.value })} data-testid="input-attendee-first-name" /></Field><Field label="Last name" required><input required value={attendee.lastName} onChange={(e) => setAttendee({ ...attendee, lastName: e.target.value })} data-testid="input-attendee-last-name" /></Field><Field label="Email" required><input required type="email" value={attendee.email} onChange={(e) => setAttendee({ ...attendee, email: e.target.value })} data-testid="input-attendee-email" /></Field><Field label="Company"><input value={attendee.company} onChange={(e) => setAttendee({ ...attendee, company: e.target.value })} data-testid="input-attendee-company" /></Field><Field label="Amount paid (£)"><input type="number" min="0" step="0.01" value={attendee.amountPaid} onChange={(e) => setAttendee({ ...attendee, amountPaid: e.target.value })} data-testid="input-attendee-paid" /></Field></div><label className="checkbox-label"><input type="checkbox" checked={attendee.inHouseInterest} onChange={(e) => setAttendee({ ...attendee, inHouseInterest: e.target.checked })} data-testid="input-attendee-inhouse" /> Interested in in-house training</label>{attendeeError && <p className="form-error">{attendeeError}</p>}<div className="inline-form-actions"><Button variant="secondary" type="button" onClick={() => setShowAttendee(false)} data-testid="button-cancel-attendee">Cancel</Button><Button type="submit" disabled={addRegistration.isPending} data-testid="button-save-attendee">{addRegistration.isPending ? 'Adding…' : 'Add attendee'}</Button></div></form>}
      <QueryState loading={regQ.isLoading} error={regQ.isError} retry={() => regQ.refetch()} hasData={registrations.length > 0} empty={<EmptyState title="No one in the room yet" detail="Share the registration page or add an attendee here." action={event.status === 'live' ? <button className="small-link" onClick={copyLink} data-testid="button-empty-copy-link"><Link2 size={14} /> Copy registration link</button> : null} />}>
      <div className="responsive-table"><table><thead><tr><th>PERSON</th><th>COMPANY</th><th>STATUS</th><th>PAID</th><th>WARMTH</th><th /></tr></thead><tbody>{registrations.map((registration) => <tr key={registration.id} data-testid={`row-attendee-${registration.id}`}><td><span className="person-name">{registration.firstName} {registration.lastName}</span><span className="table-subtext">{registration.email}</span></td><td>{registration.company || '—'}</td><td><select className="inline-status-select" value={registration.status} onChange={(e) => setRegistrationStatus(registration, e.target.value as 'confirmed' | 'attended' | 'waitlisted' | 'no_show' | 'cancelled')} aria-label={`Status for ${registration.firstName}`} data-testid={`select-registration-status-${registration.id}`}><option value="confirmed">Confirmed</option><option value="attended">Attended</option><option value="waitlisted">Waitlisted</option><option value="no_show">No show</option><option value="cancelled">Cancelled</option></select></td><td>{money(registration.amountPaidPence)}</td><td><Warmth status={registration.warmthScore >= 70 ? 'hot' : registration.warmthScore >= 35 ? 'warm' : 'cold'} score={registration.warmthScore} /></td><td><button className="icon-button" onClick={() => setRegistrationStatus(registration, registration.status === 'attended' ? 'confirmed' : 'attended')} title={registration.status === 'attended' ? 'Mark as confirmed' : 'Mark attended'} data-testid={`button-checkin-${registration.id}`}><Check size={15} /></button></td></tr>)}</tbody></table></div>
      </QueryState>
      </section>
    </div><aside className="event-side-col"><section className="panel detail-side-panel"><span className="eyebrow">EVENT DETAILS</span><div className="side-detail"><CalendarDays size={15} /><div><b>{dateShort(event.startsAt)}</b><small>{new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' }).format(new Date(event.startsAt))}</small></div></div><div className="side-detail"><Globe2 size={15} /><div><b>{event.venue || 'Online event'}</b><small>{event.onlineUrl || 'No joining link added'}</small></div></div><div className="side-detail"><UsersRound size={15} /><div><b>{event.waitlistEnabled ? 'Waitlist enabled' : 'No waitlist'}</b><small>{event.waitlisted} people waiting</small></div></div><div className="side-detail"><BarChart3 size={15} /><div><b>{money(event.pricePence)} per person</b><small>Event cost {money(event.costPence)}</small></div></div></section><section className="panel detail-side-panel description-panel"><span className="eyebrow">ABOUT THIS SESSION</span><p>{event.description || 'No description has been added yet.'}</p><button className="text-action" onClick={() => { const updated = window.prompt('Update event description', event.description); if (updated !== null) update.mutate({ eventId: id, data: { description: updated } }, { onSuccess: refreshEvent }); }} data-testid="button-edit-event-description">Edit description <ArrowRight size={13} /></button></section><section className="event-link-card"><span className="link-card-icon"><ExternalLink size={17} /></span><div><b>Registration page</b><p>{event.status === 'live' ? 'Your public page is live and ready to share.' : 'Publish this event to open registrations.'}</p>{event.status === 'live' && <button onClick={copyLink} data-testid="button-share-registration">{copyMessage || 'Copy page link'} <ArrowRight size={13} /></button>}</div></section></aside></div>
  </div>;
}

function Field({ label, required, full, children }: { label: string; required?: boolean; full?: boolean; children: ReactNode }) {
  return <label className={`field ${full ? 'field-full' : ''}`}><span>{label}{required && <i>*</i>}</span>{children}</label>;
}

function ContactsPage() {
  const [search, setSearch] = useState('');
  const [warmth, setWarmth] = useState('all');
  const params = useMemo(() => ({ ...(search ? { search } : {}), ...(warmth !== 'all' ? { warmth: warmth as 'hot' | 'warm' | 'cold' } : {}) }), [search, warmth]);
  const q = useGetContacts(params);
  const update = useUpdateContact();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const cache = useQueryClient();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', company: '', jobTitle: '', phone: '', tags: '' });
  const createContact = useCreateContact();
  const contacts = q.data || [];
  function create(e: FormEvent) {
    e.preventDefault(); setError('');
    createContact.mutate({ data: { firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), company: form.company || null, jobTitle: form.jobTitle || null, phone: form.phone || null, tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean) } }, {
      onSuccess: () => { setAdding(false); setForm({ firstName: '', lastName: '', email: '', company: '', jobTitle: '', phone: '', tags: '' }); cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); },
      onError: () => setError('We couldn’t save this contact. Check the email address and try again.'),
    });
  }
  return <div><PageTitle eyebrow="PEOPLE WHO MAKE IT HAPPEN" title="Contacts" description="A useful record of everyone who’s been in the room — and what might come next." action={<><Link href="/import" className="btn btn-secondary" data-testid="link-import-contacts"><FileUp size={15} /> Import</Link><Button onClick={() => setAdding(!adding)} data-testid="button-add-contact"><Plus size={16} /> Add contact</Button></>} />
    <div className="contacts-summary"><span><b>{contacts.length}</b> people in view</span><div><span><i className="warmth-key hot-key" /> Hot</span><span><i className="warmth-key warm-key" /> Warm</span><span><i className="warmth-key cold-key" /> Cold</span></div></div>
    {adding && <form className="panel contact-create-panel" onSubmit={create}><div className="panel-heading"><div><h2>Add someone to your room</h2><p>Start a clear, useful contact record.</p></div><button type="button" className="icon-button" onClick={() => setAdding(false)} aria-label="Close form" data-testid="button-close-contact-form"><X size={17} /></button></div><div className="form-grid"><Field label="First name" required><input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} data-testid="input-contact-first-name" /></Field><Field label="Last name" required><input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} data-testid="input-contact-last-name" /></Field><Field label="Email" required><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="input-contact-email" /></Field><Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="input-contact-phone" /></Field><Field label="Company"><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} data-testid="input-contact-company" /></Field><Field label="Job title"><input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} data-testid="input-contact-job-title" /></Field><Field label="Tags (comma separated)" full><input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="e.g. leadership, repeat attendee" data-testid="input-contact-tags" /></Field></div>{error && <p className="form-error">{error}</p>}<div className="inline-form-actions"><Button variant="secondary" type="button" onClick={() => setAdding(false)} data-testid="button-cancel-contact">Cancel</Button><Button type="submit" disabled={createContact.isPending} data-testid="button-save-contact">{createContact.isPending ? 'Saving…' : 'Save contact'}</Button></div></form>}
    <section className="panel table-panel"><div className="table-toolbar"><label className="search-box contact-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, company or email" aria-label="Search contacts" data-testid="input-search-contacts" /></label><div className="table-tools"><label className="select-with-icon"><ListFilter size={14} /><select value={warmth} onChange={(e) => setWarmth(e.target.value)} aria-label="Filter by warmth" data-testid="select-contact-warmth"><option value="all">All warmth</option><option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option></select><ChevronDown size={13} /></label><button className="icon-button" onClick={() => { setSearch(''); setWarmth('all'); }} title="Clear filters" data-testid="button-clear-contact-filters"><X size={15} /></button></div></div>
    <QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={contacts.length > 0} empty={<EmptyState title={search || warmth !== 'all' ? 'No people match those filters' : 'Your people, all together'} detail={search || warmth !== 'all' ? 'Clear a filter or try a broader search.' : 'Attendees from your events will gather here, ready for a thoughtful next step.'} action={!search && warmth === 'all' ? <Button onClick={() => setAdding(true)} data-testid="button-empty-add-contact"><Plus size={14} /> Add a contact</Button> : <button className="small-link" onClick={() => { setSearch(''); setWarmth('all'); }} data-testid="button-reset-contact-filters">Clear filters</button>} />}>
      <div className="responsive-table"><table><thead><tr><th>PERSON</th><th>COMPANY</th><th>WARMTH</th><th>EVENTS</th><th>INTEREST</th><th>LAST SEEN</th><th /></tr></thead><tbody>{contacts.map((contact) => {
        const fullName = `${contact.firstName} ${contact.lastName}`;
        return <tr key={contact.id} data-testid={`row-contact-${contact.id}`}><td><div className="table-person"><span className="contact-avatar">{initials(fullName)}</span><span><b>{fullName}</b><small>{contact.email}</small></span></div></td><td><span>{contact.company || '—'}</span><small>{contact.jobTitle || ''}</small></td><td><Warmth status={contact.warmthStatus} score={contact.warmthScore} /></td><td>{contact.registrationsCount}</td><td><button className={`interest-toggle ${contact.inHouseInterest ? 'interest-on' : ''}`} onClick={() => update.mutate({ contactId: contact.id, data: { inHouseInterest: !contact.inHouseInterest } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); } })} data-testid={`button-toggle-interest-${contact.id}`}><span>{contact.inHouseInterest ? 'In-house' : '—'}</span>{contact.inHouseInterest && <Zap size={12} />}</button></td><td>{dateShort(contact.lastActivityAt)}</td><td><button className="icon-button" onClick={() => { const next = window.prompt(`Update tags for ${fullName}`, contact.tags.join(', ')); if (next !== null) update.mutate({ contactId: contact.id, data: { tags: next.split(',').map((tag) => tag.trim()).filter(Boolean) } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); } }); }} title="Edit contact tags" data-testid={`button-edit-contact-${contact.id}`}><MoreHorizontal size={16} /></button></td></tr>;
      })}</tbody></table></div>
    </QueryState></section>
  </div>;
}

const dealStages: DealStage[] = ['new', 'contacted', 'proposal', 'won', 'lost'];
const stageLabels: Record<DealStage, string> = { new: 'New', contacted: 'Contacted', proposal: 'Proposal', won: 'Won', lost: 'Lost' };

function PipelinePage() {
  const q = useGetDeals();
  const contactsQ = useGetContacts({});
  const eventsQ = useGetEvents();
  const update = useUpdateDeal();
  const createDeal = useCreateDeal();
  const cache = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ contactId: '', title: '', value: '', sourceEventId: '' });
  const [error, setError] = useState('');
  const deals = q.data || [];
  const sum = deals.filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost').reduce((total, deal) => total + deal.valuePence, 0);
  function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    createDeal.mutate({ data: { contactId: Number(form.contactId), title: form.title, valuePence: Math.round(Number(form.value) * 100), sourceEventId: form.sourceEventId ? Number(form.sourceEventId) : null } }, { onSuccess: () => { setAdding(false); setForm({ contactId: '', title: '', value: '', sourceEventId: '' }); cache.invalidateQueries({ queryKey: getGetDealsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); }, onError: () => setError('We couldn’t add this opportunity. Please check the details.') });
  }
  return <div><PageTitle eyebrow="FROM ATTENDANCE TO OPPORTUNITY" title="Pipeline" description="Keep the next conversation moving — and see what your events are worth." action={<Button onClick={() => setAdding(!adding)} data-testid="button-add-deal"><Plus size={16} /> Add opportunity</Button>} />
    <div className="pipeline-summary"><div><span>Open pipeline</span><strong>{money(sum)}</strong><small>{deals.filter((deal) => !['won', 'lost'].includes(deal.stage)).length} active opportunities</small></div><div className="pipeline-summary-note"><span className="pipeline-note-icon"><ArrowUpRight size={17} /></span><span><b>Good conversations compound.</b><small>Event attendees who ask about in-house training are a natural place to start.</small></span></div></div>
    {adding && <form className="panel deal-form" onSubmit={submit}><div className="panel-heading"><div><h2>New opportunity</h2><p>Connect a person and, if relevant, the event that brought them in.</p></div><button type="button" className="icon-button" onClick={() => setAdding(false)} data-testid="button-close-deal-form"><X size={16} /></button></div><div className="form-grid"><Field label="Contact" required><select required value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })} data-testid="select-deal-contact"><option value="">Choose a contact</option>{(contactsQ.data || []).map((contact) => <option key={contact.id} value={contact.id}>{contact.firstName} {contact.lastName}{contact.company ? ` · ${contact.company}` : ''}</option>)}</select></Field><Field label="Opportunity" required><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. In-house leadership programme" data-testid="input-deal-title" /></Field><Field label="Estimated value (£)" required><input required min="0" type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} data-testid="input-deal-value" /></Field><Field label="Source event"><select value={form.sourceEventId} onChange={(e) => setForm({ ...form, sourceEventId: e.target.value })} data-testid="select-deal-event"><option value="">Not linked to an event</option>{(eventsQ.data || []).map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></Field></div>{error && <p className="form-error">{error}</p>}<div className="inline-form-actions"><Button variant="secondary" type="button" onClick={() => setAdding(false)} data-testid="button-cancel-deal">Cancel</Button><Button type="submit" disabled={createDeal.isPending} data-testid="button-save-deal">{createDeal.isPending ? 'Saving…' : 'Add opportunity'}</Button></div></form>}
    <QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={deals.length > 0} empty={<EmptyState title="The next conversation goes here" detail="Create an opportunity when someone wants to take their learning further." action={<Button onClick={() => setAdding(true)} data-testid="button-empty-add-deal"><Plus size={14} /> Add opportunity</Button>} />}>
      <div className="pipeline-board">{dealStages.map((stage) => {
        const stageDeals = deals.filter((deal) => deal.stage === stage);
        const total = stageDeals.reduce((acc, deal) => acc + deal.valuePence, 0);
        return <section className="pipeline-column" key={stage} data-testid={`column-stage-${stage}`}><div className="pipeline-column-heading"><div><i className={`stage-dot stage-${stage}`} /><b>{stageLabels[stage]}</b><span>{stageDeals.length}</span></div><strong>{money(total)}</strong></div><div className="pipeline-cards">{stageDeals.map((deal) => <DealCard key={deal.id} deal={deal} onStage={(next) => update.mutate({ dealId: deal.id, data: { stage: next } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getGetDealsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); } })} />)}{stageDeals.length === 0 && <div className="column-empty">No opportunities<br />at this stage</div>}</div></section>;
      })}</div>
    </QueryState>
  </div>;
}

function DealCard({ deal, onStage }: { deal: Deal; onStage: (stage: DealStage) => void }) {
  return <article className="deal-card" data-testid={`card-deal-${deal.id}`}><div className="deal-card-top"><span className="deal-source">{deal.eventTitle || 'Event follow-up'}</span><button className="icon-button" aria-label="Move opportunity" data-testid={`button-deal-menu-${deal.id}`} onClick={() => { const currentIndex = dealStages.indexOf(deal.stage); onStage(dealStages[(currentIndex + 1) % dealStages.length]); }}><MoreHorizontal size={15} /></button></div><b className="deal-title">{deal.title}</b><span className="deal-contact"><span className="mini-avatar">{initials(deal.contactName)}</span>{deal.contactName}{deal.company && <i> · {deal.company}</i>}</span><div className="deal-card-footer"><strong>{money(deal.valuePence)}</strong><select aria-label={`Move ${deal.title} to stage`} value={deal.stage} onChange={(e) => onStage(e.target.value as DealStage)} data-testid={`select-deal-stage-${deal.id}`}>{dealStages.map((stage) => <option value={stage} key={stage}>{stageLabels[stage]}</option>)}</select></div></article>;
}

function CampaignsPage() {
  const q = useGetCampaigns();
  const contacts = useGetContacts({});
  const create = useCreateCampaign();
  const cache = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('all contacts');
  const [error, setError] = useState('');
  const campaigns = q.data || [];
  function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    create.mutate({ data: { subject: subject.trim(), body: body.trim(), audience } }, { onSuccess: () => { setComposing(false); setSubject(''); setBody(''); cache.invalidateQueries({ queryKey: getGetCampaignsQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); }, onError: () => setError('This draft couldn’t be saved. Please try again.') });
  }
  return <div><PageTitle eyebrow="THOUGHTFUL FOLLOW-UPS" title="Campaigns" description="Write useful updates for the people who came through your room." action={<Button onClick={() => setComposing(!composing)} data-testid="button-new-campaign"><Plus size={16} /> New draft</Button>} />
    <div className="email-notice"><span className="notice-icon"><Mail size={16} /></span><div><b>Email sending isn’t connected yet</b><p>You can save campaign drafts here. Scheduling and sending are unavailable until an email provider is connected.</p></div><span className="notice-status">Drafts only</span></div>
    {composing && <form className="panel campaign-compose" onSubmit={submit}><div className="panel-heading"><div><h2>Start with a draft</h2><p>Nothing is sent or scheduled from TallyTheRoom right now.</p></div><button className="icon-button" type="button" onClick={() => setComposing(false)} data-testid="button-close-campaign-form"><X size={16} /></button></div><Field label="Subject" required><input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="A good next step after the workshop" data-testid="input-campaign-subject" /></Field><Field label="Audience" required><select value={audience} onChange={(e) => setAudience(e.target.value)} data-testid="select-campaign-audience"><option value="all contacts">All contacts ({contacts.data?.length ?? 0})</option><option value="hot leads">Hot leads only</option><option value="attendees">Past attendees</option><option value="in-house interest">In-house interest</option></select></Field><Field label="Message" required><textarea required rows={7} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a personal note to your audience…" data-testid="input-campaign-body" /></Field>{error && <p className="form-error">{error}</p>}<div className="campaign-form-footer"><span><span className="draft-dot" /> Saves as a draft only</span><div><Button variant="secondary" type="button" onClick={() => setComposing(false)} data-testid="button-cancel-campaign">Cancel</Button><Button type="submit" disabled={create.isPending} data-testid="button-save-campaign">{create.isPending ? 'Saving…' : 'Save draft'}</Button></div></div></form>}
    <section className="panel table-panel"><div className="table-toolbar campaign-toolbar"><div><h2>Your drafts</h2><p>Saved campaign notes, ready for a future email connection.</p></div><span className="draft-counter">{campaigns.length} {campaigns.length === 1 ? 'draft' : 'drafts'}</span></div><QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={campaigns.length > 0} empty={<EmptyState title="A blank page, for now" detail="Draft a thoughtful note to people who joined one of your sessions." action={<Button onClick={() => setComposing(true)} data-testid="button-empty-campaign"><Plus size={14} /> Create a draft</Button>} />}>
      <div className="campaign-list">{campaigns.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} />)}</div>
    </QueryState></section>
  </div>;
}

function CampaignRow({ campaign }: { campaign: Campaign }) {
  return <article className="campaign-row" data-testid={`row-campaign-${campaign.id}`}><span className="campaign-icon"><Mail size={16} /></span><div className="campaign-info"><b>{campaign.subject}</b><small>{campaign.audience} · {campaign.recipientCount} people</small></div><StatusPill value="draft" /><span className="campaign-date">{dateShort(campaign.createdAt)}</span><button className="icon-button" title="Preview draft" onClick={() => window.alert(`${campaign.subject}\n\n${campaign.body || ''}`)} data-testid={`button-preview-campaign-${campaign.id}`}><ArrowRight size={15} /></button></article>;
}

function ActivityPanel({ entries, compact = false }: { entries: ActivityEntry[]; compact?: boolean }) {
  return <section className={`panel activity-panel ${compact ? 'activity-compact' : ''}`}><div className="panel-heading"><div><h2>Recent activity</h2><p>A quiet log of what’s been happening.</p></div>{compact && <Link href="/activity" className="small-link" data-testid="link-all-activity">View all <ArrowRight size={14} /></Link>}</div>{entries.length ? <div className="activity-list">{entries.map((entry) => <ActivityRow key={entry.id} entry={entry} />)}</div> : <EmptyState title="A fresh start" detail="When your team makes a move, the story appears here." />}</section>;
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  return <div className="activity-row" data-testid={`row-activity-${entry.id}`}><span className="activity-avatar">{initials(entry.actor || 'Team')}</span><div className="activity-copy"><b>{entry.action}</b><p>{entry.detail}</p><small>{entry.actor} <i>·</i> {dateShort(entry.createdAt)}</small></div><span className="activity-connector" /></div>;
}

function ActivityPage() {
  const q = useGetActivity();
  const entries = q.data || [];
  return <div><PageTitle eyebrow="THE WORK IN MOTION" title="Activity" description="A simple shared history of your events, registrations and follow-ups." /><QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={entries.length > 0} empty={<EmptyState title="Nothing to catch up on" detail="Once you publish events and welcome people in, activity will collect here." />}><section className="panel activity-page-panel"><div className="activity-date-heading"><span>RECENT</span><span>{entries.length} updates</span></div>{entries.map((entry) => <ActivityRow key={entry.id} entry={entry} />)}</section></QueryState></div>;
}

const roleLabel = (role: string) => role === 'owner' ? 'Workspace owner' : role === 'admin' ? 'Admin' : 'Registrar';

function TeamAccess() {
  const cache = useQueryClient();
  const team = useGetTeam();
  const add = useAddTeamMember();
  const change = useUpdateTeamMember();
  const remove = useRemoveTeamMember();
  const [form, setForm] = useState({ name: '', email: '', role: 'registrar' as 'admin' | 'registrar' });
  const [message, setMessage] = useState('');
  const myRole = team.data?.me.role;
  const canAddAdmins = myRole === 'owner';
  const refresh = () => cache.invalidateQueries({ queryKey: getGetTeamQueryKey() });
  const failed = () => setMessage('That didn’t work. Check the details, or you may not have permission for it.');
  const canManage = (role: string) => myRole === 'owner' ? role !== 'owner' : myRole === 'admin' && role === 'registrar';
  function submit(e: FormEvent) {
    e.preventDefault(); setMessage('');
    add.mutate({ data: form }, { onSuccess: () => { setForm({ name: '', email: '', role: 'registrar' }); refresh(); setMessage('Access added. They can now sign up or sign in with that email.'); }, onError: failed });
  }
  if (myRole === 'registrar') return <section className="panel settings-panel" id="team"><div className="panel-heading"><div><h2>Team access</h2><p>Your role is Registrar. Ask an owner or admin if you need more access.</p></div><UsersRound className="settings-card-icon" size={18} /></div></section>;
  return <section className="panel settings-panel" id="team"><div className="panel-heading"><div><h2>Team access</h2><p>{canAddAdmins ? 'Add admins and registrars. Admins can manage registrars.' : 'Add and manage registrars.'}</p></div><UsersRound className="settings-card-icon" size={18} /></div>
    {team.data?.members.map((m) => <div className="settings-info-row" key={`${m.role}-${m.id}`} data-testid={`row-team-${m.id}`}><div><b>{m.name}</b><small>{m.email}{m.role !== 'owner' && !m.joined ? ' · hasn’t signed in yet' : ''}</small></div>
      {canManage(m.role) ? <div className="team-actions"><select className="select-control" value={m.role} aria-label={`Role for ${m.name}`} onChange={(e) => change.mutate({ memberId: m.id, data: { role: e.target.value as 'admin' | 'registrar' } }, { onSuccess: refresh, onError: failed })}><option value="registrar">Registrar</option>{canAddAdmins && <option value="admin">Admin</option>}</select><button className="text-action" onClick={() => { if (confirm(`Remove ${m.name}’s access?`)) remove.mutate({ memberId: m.id }, { onSuccess: refresh, onError: failed }); }} data-testid={`button-remove-team-${m.id}`}>Remove</button></div> : <span className="role-label">{roleLabel(m.role)}</span>}</div>)}
    <form onSubmit={submit} className="team-add"><div className="settings-fields"><Field label="Name" required><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="input-team-name" /></Field><Field label="Email" required><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="input-team-email" /></Field><Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as 'admin' | 'registrar' })} data-testid="select-team-role"><option value="registrar">Registrar — manages events and registrations</option>{canAddAdmins && <option value="admin">Admin — also manages registrars and settings</option>}</select></Field></div>
      {message && <div className={message.startsWith('That') ? 'form-error' : 'form-success'} data-testid="text-team-message">{message}</div>}
      <div className="settings-save"><span>They’ll see this workspace when they sign in with this email.</span><Button type="submit" disabled={add.isPending} data-testid="button-add-team">{add.isPending ? 'Adding…' : 'Add team member'}</Button></div></form></section>;
}

function SettingsPage() {
  const q = useGetWorkspace();
  const update = useUpdateWorkspace();
  const cache = useQueryClient();
  const workspace = q.data;
  const isRegistrar = useGetTeam().data?.me.role === 'registrar';
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [timezone, setTimezone] = useState('Europe/London');
  const [brandColour, setBrandColour] = useState('#299d79');
  const [message, setMessage] = useState('');
  useEffect(() => { if (workspace) { setName(workspace.name); setSlug(workspace.slug); setTimezone(workspace.timezone); setBrandColour(workspace.brandColour); } }, [workspace]);
  function submit(e: FormEvent) {
    e.preventDefault(); setMessage('');
    update.mutate({ data: { name, slug: slugify(slug), timezone, brandColour } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getGetWorkspaceQueryKey() }); setMessage('Workspace details saved.'); }, onError: () => setMessage('We couldn’t save these settings. Check the workspace URL and try again.') });
  }
  return <div><PageTitle eyebrow="YOUR TEAM'S HOME" title="Settings" description="A few details that make this workspace yours." />
    <QueryState loading={q.isLoading} error={q.isError} retry={() => q.refetch()} hasData={!!workspace}><div className="settings-layout"><aside className="settings-menu"><span className="settings-menu-heading">WORKSPACE</span><a href="#general" className="settings-menu-active" data-testid="link-settings-general"><Settings2 size={15} /> General</a><a href="#registration" data-testid="link-settings-registration"><Globe2 size={15} /> Registration pages</a><a href="#team" data-testid="link-settings-team"><UsersRound size={15} /> Team access</a></aside><div className="settings-main"><form className="panel settings-panel" onSubmit={submit} id="general"><div className="panel-heading"><div><h2>Workspace details</h2><p>Set the name and address people will see.</p></div><span className="workspace-avatar-large" style={{ background: `${brandColour}18`, color: brandColour }}>{initials(name || 'Tally')}</span></div><div className="settings-fields"><Field label="Workspace name" required><input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} data-testid="input-setting-workspace-name" /></Field><Field label="Workspace URL" required><div className="url-input"><span>tallytheroom.co.uk/</span><input required value={slug} onChange={(e) => setSlug(slugify(e.target.value))} data-testid="input-setting-workspace-slug" /></div></Field><Field label="Timezone"><select value={timezone} onChange={(e) => setTimezone(e.target.value)} data-testid="select-setting-timezone"><option value="Europe/London">London (GMT/BST)</option><option value="Europe/Dublin">Dublin</option><option value="Europe/Paris">Paris</option><option value="UTC">UTC</option></select></Field><Field label="Brand colour"><div className="colour-input"><input type="color" value={brandColour} onChange={(e) => setBrandColour(e.target.value)} aria-label="Brand colour" data-testid="input-setting-brand-colour" /><input value={brandColour} onChange={(e) => setBrandColour(e.target.value)} pattern="^#[0-9A-Fa-f]{6}$" data-testid="input-setting-brand-hex" /></div></Field></div>{message && <div className={message.includes('couldn’t') ? 'form-error' : 'form-success'} data-testid="text-settings-message">{message}</div>}<div className="settings-save"><span>Changes apply to your public registration pages.</span><Button type="submit" disabled={update.isPending || isRegistrar} title={isRegistrar ? 'Only an owner or admin can change these' : undefined} data-testid="button-save-settings">{update.isPending ? 'Saving…' : 'Save changes'}</Button></div></form><section className="panel settings-panel" id="registration"><div className="panel-heading"><div><h2>Registration pages</h2><p>Public pages carry your workspace name and brand colour.</p></div><Globe2 className="settings-card-icon" size={18} /></div><div className="settings-info-row"><div><b>Public event pages</b><small>Published events can be shared using their registration link.</small></div><span className="status-pill status-live">Available</span></div></section><TeamAccess /></div></div></QueryState>
  </div>;
}

function ImportPage() {
  const previewMutation = usePreviewContactImport();
  const commitMutation = useCommitContactImport();
  const cache = useQueryClient();
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [error, setError] = useState('');
  const [complete, setComplete] = useState<{ created: number; updated: number; skipped: number } | null>(null);
  function filePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => { setCsv(String(reader.result || '')); setPreview(null); setComplete(null); };
      reader.readAsText(file);
    }
  }
  function getPreview(e: FormEvent) {
    e.preventDefault(); setError('');
    previewMutation.mutate({ data: { csv } }, { onSuccess: (result) => { setPreview(result); setMapping(result.mapping); }, onError: () => setError('We couldn’t read this file. Use a CSV with a header row and try again.') });
  }
  function commit() {
    if (!preview) return;
    commitMutation.mutate({ data: { csv, mapping } }, { onSuccess: (result) => { setComplete(result); cache.invalidateQueries({ queryKey: getGetContactsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getGetActivityQueryKey() }); }, onError: () => setError('The import could not be completed. Your existing contacts have not been changed.') });
  }
  const standardFields = ['firstName', 'lastName', 'email', 'phone', 'company', 'jobTitle', 'tags'];
  return <div><div className="back-line"><Link href="/contacts" data-testid="link-import-back"><ArrowLeft size={15} /> Contacts</Link></div><PageTitle eyebrow="BRING YOUR PEOPLE WITH YOU" title="Import contacts" description="Upload a CSV, check the columns, then bring your contacts into the room." />
    {complete ? <section className="panel import-complete"><div className="complete-check"><Check size={21} /></div><span className="eyebrow">IMPORT COMPLETE</span><h2>Your contacts are in.</h2><p>We’ve finished processing your file.</p><div className="import-result-stats"><span><b>{complete.created}</b><small>created</small></span><span><b>{complete.updated}</b><small>updated</small></span><span><b>{complete.skipped}</b><small>skipped</small></span></div><Link href="/contacts" className="btn btn-primary" data-testid="link-import-done">Go to contacts <ArrowRight size={15} /></Link></section> : <div className="import-layout">
      <section className="panel import-card"><div className="import-step-head"><span>01</span><div><h2>Choose a CSV file</h2><p>We’ll show a preview before anything changes.</p></div></div><label className="file-drop"><input type="file" accept=".csv,text/csv" onChange={filePick} data-testid="input-import-file" /><span className="file-drop-icon"><FileUp size={21} /></span><b>{csv ? 'CSV ready to preview' : 'Choose a CSV file'}</b><small>{csv ? `${csv.split(/\r?\n/).filter(Boolean).length - 1} rows · Ready to map` : 'or drop it here · CSV format'}</small><span className="file-choose">Browse files</span></label><div className="csv-paste"><label htmlFor="csv-paste-area">Or paste CSV content</label><textarea id="csv-paste-area" value={csv} onChange={(e) => { setCsv(e.target.value); setPreview(null); setComplete(null); }} rows={5} placeholder={'First name,Last name,Email,Company\\nAvery,Stone,avery@example.co.uk,Northfield'} data-testid="input-import-csv" /></div>{error && <p className="form-error" data-testid="text-import-error">{error}</p>}<Button onClick={getPreview} disabled={!csv.trim() || previewMutation.isPending} data-testid="button-preview-import">{previewMutation.isPending ? <><LoaderCircle size={15} className="spin" /> Reading file</> : <>Preview contacts <ArrowRight size={15} /></>}</Button></section>
      <section className="panel import-guidance"><span className="import-guidance-icon"><Sparkles size={17} /></span><span className="eyebrow">A QUICK HEADS-UP</span><h3>A clean CSV makes a clean start.</h3><ul><li><Check size={14} /> Include a header row with column names</li><li><Check size={14} /> Email is the best way to spot duplicates</li><li><Check size={14} /> You can map your own column names</li></ul><a href="data:text/csv;charset=utf-8,First%20name%2CLast%20name%2CEmail%2CCompany%2CJob%20title%0AAvery%2CStone%2Cavery%40example.co.uk%2CNorthfield%2CProgramme%20Lead" download="tallytheroom-contacts-template.csv" className="text-action" data-testid="link-download-template"><Download size={14} /> Download a sample CSV</a></section>
      {preview && <section className="panel import-preview"><div className="import-step-head"><span>02</span><div><h2>Check your columns</h2><p>{preview.totalRows} rows found · {preview.duplicates} possible duplicates</p></div><span className="preview-ready"><Check size={13} /> Ready</span></div><div className="mapping-list">{preview.headers.map((header) => <label className="mapping-row" key={header}><span>{header}</span><ArrowRight size={14} /><select value={mapping[header] ?? ''} onChange={(e) => setMapping({ ...mapping, [header]: e.target.value || null })} aria-label={`Map ${header}`} data-testid={`select-import-mapping-${slugify(header)}`}><option value="">Don’t import</option>{standardFields.map((field) => <option key={field} value={field}>{field === 'firstName' ? 'First name' : field === 'lastName' ? 'Last name' : field === 'jobTitle' ? 'Job title' : field.charAt(0).toUpperCase() + field.slice(1)}</option>)}</select></label>)}</div><div className="import-table-scroll"><table className="import-preview-table"><thead><tr>{preview.headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 5).map((row, i) => <tr key={i}>{preview.headers.map((header) => <td key={header}>{row[header] || '—'}</td>)}</tr>)}</tbody></table></div><div className="import-commit-footer"><span>{preview.totalRows} contacts · {preview.duplicates} duplicates will be checked</span><Button onClick={commit} disabled={commitMutation.isPending || !Object.values(mapping).includes('email')} data-testid="button-commit-import">{commitMutation.isPending ? 'Importing…' : 'Import contacts'} <ArrowRight size={15} /></Button></div></section>}
    </div>}
  </div>;
}

function PublicRegistrationPage({ orgSlug, eventSlug }: { orgSlug: string; eventSlug: string }) {
  const q = useGetPublicEvent(orgSlug, eventSlug, { query: { queryKey: getGetPublicEventQueryKey(orgSlug, eventSlug) } });
  const register = useRegisterForPublicEvent();
  const cache = useQueryClient();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', company: '', jobTitle: '', inHouseInterest: false });
  const [error, setError] = useState('');
  const result = register.data;
  const event = q.data;
  function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    register.mutate({ orgSlug, eventSlug, data: { firstName: form.firstName, lastName: form.lastName, email: form.email, phone: form.phone || null, company: form.company || null, jobTitle: form.jobTitle || null, inHouseInterest: form.inHouseInterest } }, { onSuccess: () => cache.invalidateQueries({ queryKey: getGetPublicEventQueryKey(orgSlug, eventSlug) }), onError: () => setError('We couldn’t complete your registration. Please check your details and try again.') });
  }
  if (q.isLoading) return <main className="public-page"><div className="public-skeleton"><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line wide" /><div className="skeleton skeleton-line" /></div></main>;
  if (q.isError || !event) return <main className="public-page"><div className="public-error"><BrandMark /><h1>This event page isn’t available</h1><p>The link may have changed, or registration may have closed.</p><Link href="/" className="text-action" data-testid="link-public-error-home">Return to TallyTheRoom</Link></div></main>;
  return <main className="public-page"><header className="public-header"><Link href="/" className="brand-lockup" data-testid="link-public-brand"><BrandMark /><b>{event.organisationName}</b></Link><span>Registration</span></header><div className="public-layout"><section className="public-event-info"><span className="public-kicker"><span className="live-dot" /> WORKSHOP REGISTRATION</span><h1>{event.title}</h1><p className="public-description">{event.description || 'A practical session for people ready to learn together.'}</p><div className="public-event-meta"><span><CalendarDays size={16} />{new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(event.startsAt))}<small>{new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' }).format(new Date(event.startsAt))}</small></span><span><Globe2 size={16} />{event.venue || 'Online session'}{event.onlineUrl && <small>Joining details shared after registration</small>}</span></div><div className="public-event-capacity"><div><span>Places left</span><b>{event.placesLeft}</b></div><span className="capacity-track"><i style={{ width: `${Math.min(100, ((event.capacity - event.placesLeft) / Math.max(1, event.capacity)) * 100)}%` }} /></span></div><div className="public-organiser"><span className="organiser-mark"><BrandMark compact /></span><span>Hosted by <b>{event.organisationName}</b><small>A TallyTheRoom event</small></span></div></section>
      <section className="public-form-card">{result ? <div className="registration-success"><span className="success-mark"><Check size={23} /></span><span className="eyebrow">{result.status === 'waitlisted' ? 'YOU’RE ON THE WAITLIST' : 'YOU’RE REGISTERED'}</span><h2>{result.status === 'waitlisted' ? 'We’ll keep you posted.' : 'You’re in the room.'}</h2><p>{result.status === 'waitlisted' ? `You’ve joined the waitlist for ${result.eventTitle}.` : `Thanks for registering for ${result.eventTitle}. We’ll see you there.`}</p><div className="success-event-date"><CalendarDays size={15} />{dateShort(result.startsAt)}{result.venue && ` · ${result.venue}`}</div><Link href="/" className="text-action" data-testid="link-registration-done">Back to TallyTheRoom <ArrowRight size={14} /></Link></div> : <><span className="eyebrow">SAVE YOUR PLACE</span><h2>Join the session</h2><p className="form-intro">A few details and you’re all set.</p><div className="ticket-price"><span>Workshop place</span><b>{event.pricePence ? money(event.pricePence) : 'Free'}</b></div><form onSubmit={submit}><div className="form-grid public-fields"><Field label="First name" required><input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} autoComplete="given-name" data-testid="input-public-first-name" /></Field><Field label="Last name" required><input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} autoComplete="family-name" data-testid="input-public-last-name" /></Field><Field label="Email address" required full><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" data-testid="input-public-email" /></Field><Field label="Company" full><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} autoComplete="organization" data-testid="input-public-company" /></Field><Field label="Job title" full><input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} data-testid="input-public-job-title" /></Field></div><label className="checkbox-label public-interest"><input type="checkbox" checked={form.inHouseInterest} onChange={(e) => setForm({ ...form, inHouseInterest: e.target.checked })} data-testid="input-public-inhouse-interest" /><span>I’d like to hear about in-house training for my team.</span></label>{error && <div className="form-error" data-testid="text-public-register-error">{error}</div>}<Button className="full-width public-submit" disabled={register.isPending || (event.placesLeft === 0 && !event.waitlistEnabled)} data-testid="button-public-register">{register.isPending ? <><LoaderCircle size={15} className="spin" /> Saving your place</> : event.placesLeft === 0 ? event.waitlistEnabled ? 'Join the waitlist' : 'Fully booked' : <>Register for {event.pricePence ? money(event.pricePence) : 'free'} <ArrowRight size={15} /></>}</Button><small className="privacy-note">Your details are shared with {event.organisationName} to manage this registration.</small></form></>}</section></div><footer className="public-footer"><span>Powered by <b>TallyTheRoom</b></span><span>Made for small training teams</span></footer></main>;
}

function WorkspaceRouter() {
  const [location] = useLocation();
  const path = location.split('?')[0];
  let content: ReactNode;
  if (path === '/dashboard') content = <DashboardPage />;
  else if (path === '/events') content = <EventsPage />;
  else if (path === '/events/new') content = <EventFormPage />;
  else if (path.startsWith('/events/')) {
    const eventId = Number(path.slice('/events/'.length));
    content = Number.isFinite(eventId) && eventId > 0 ? <EventDetailPage id={eventId} /> : <NotFoundPage />;
  } else if (path === '/contacts') content = <ContactsPage />;
  else if (path === '/pipeline') content = <PipelinePage />;
  else if (path === '/campaigns') content = <CampaignsPage />;
  else if (path === '/activity') content = <ActivityPage />;
  else if (path === '/settings') content = <SettingsPage />;
  else if (path === '/import') content = <ImportPage />;
  else content = <NotFoundPage />;
  return <WorkspaceFrame>{content}</WorkspaceFrame>;
}

function NotFoundPage() {
  return <div className="state-card page-not-found"><span className="eyebrow">NOTHING TO SEE HERE</span><h1>That page wandered off.</h1><p>Head back to your workspace and pick up where you left off.</p><Link href="/dashboard" className="btn btn-primary" data-testid="link-not-found-dashboard">Go to overview <ArrowRight size={15} /></Link></div>;
}

function ClerkRoutes() {
  const [, setLocation] = useLocation();
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to access your workspace' } }, signUp: { start: { title: 'Create your account', subtitle: 'Make a place for your training team' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}>
      <Switch>
        <Route path="/" component={AppHome} />
        <Route path="/sign-in/*?" component={() => <AuthPage mode="sign-in" />} />
        <Route path="/sign-up/*?" component={() => <AuthPage mode="sign-up" />} />
        <Route path="/onboarding" component={WorkspaceSetup} />
        <Route path="/e/:orgSlug/:eventSlug">{(params) => <PublicRegistrationPage orgSlug={params.orgSlug} eventSlug={params.eventSlug} />}</Route>
        <Route path="/dashboard" component={WorkspaceRouter} />
        <Route path="/events" component={WorkspaceRouter} />
        <Route path="/events/new" component={WorkspaceRouter} />
        <Route path="/events/:eventId" component={WorkspaceRouter} />
        <Route path="/contacts" component={WorkspaceRouter} />
        <Route path="/pipeline" component={WorkspaceRouter} />
        <Route path="/campaigns" component={WorkspaceRouter} />
        <Route path="/activity" component={WorkspaceRouter} />
        <Route path="/settings" component={WorkspaceRouter} />
        <Route path="/import" component={WorkspaceRouter} />
        <Route component={NotFoundPage} />
      </Switch>
    </QueryClientProvider>
  </ClerkProvider>;
}

function App() {
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
  return <WouterRouter base={basePath}><ClerkRoutes /></WouterRouter>;
}

export default App;
