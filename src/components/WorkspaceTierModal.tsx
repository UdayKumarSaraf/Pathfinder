import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Crown,
  Loader2,
  Lock,
  Plus,
  Shield,
  Sparkles,
  Users,
  X,
  ClipboardList,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ModalPortal } from './ModalPortal';
import {
  appendOrgAuditLog,
  createOrganization,
  fetchOrganizationMembers,
  listOrgAuditLogs,
  OrganizationAuditLogRecord,
  OrganizationMemberRecord,
  OrganizationPolicyFlags,
  OrganizationRecord,
  updateOrganizationMemberRole,
  updateOrganizationPolicies,
} from '../services/firestoreSync';
import type { WorkspaceSuiteTier } from '../services/googleWorkspaceSuite';

interface WorkspaceTierModalProps {
  isOpen: boolean;
  initialTab?: 'tiers' | 'org';
  onClose: () => void;
  user: User | null;
  currentTier: WorkspaceSuiteTier;
  organizations: OrganizationRecord[];
  activeOrgId: string | null;
  onSelectOrg: (orgId: string | null) => void;
  onOrganizationsChanged: () => Promise<void>;
  onOpenPricingModal: () => void;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
}

const TIER_COLUMNS: {
  id: WorkspaceSuiteTier;
  badge: string;
  title: string;
  subtitle: string;
  highlights: string[];
  lockedNote?: string;
}[] = [
  {
    id: 'guest',
    badge: 'No Account',
    title: 'Guest Preview',
    subtitle: 'Local browser preview only — zero database writes.',
    highlights: [
      'Interactive local Tasks & Scratchpad (localStorage)',
      'Read-only sample Docs & Slides template previews',
      'Zero Google API calls or cloud database storage',
    ],
    lockedNote: 'Sign in with Google or Email to unlock cloud sync',
  },
  {
    id: 'free',
    badge: 'Free B2C',
    title: 'Personal Starter',
    subtitle: 'Daily productivity & light Workspace linking.',
    highlights: [
      'Up to 10 linked Google Workspace resources',
      '2-way sync for 1 default Google Tasks list',
      '1-way Quick Note push (automatic Cloud Notes fallback)',
      'Attach Docs/Slides via Drive & embedded preview viewer',
      '1-click Instant Google Meet + 1 Chat Incoming Webhook',
    ],
  },
  {
    id: 'pro',
    badge: 'Paid B2C',
    title: 'PathFinder Pro',
    subtitle: 'Full Workspace automation & unlimited resources.',
    highlights: [
      'Unlimited linked resources + 5-min metadata caching',
      'Multi-list Google Tasks + Smart Note-to-Task date extraction',
      '2-way Personal Notes with folder tags & pinning',
      'Auto-generate Google Docs & Slides + live co-editing',
      'Scheduled Meet milestone links + multi-webhook Chat alerts',
    ],
  },
  {
    id: 'team',
    badge: 'Paid B2B',
    title: 'Team & Enterprise',
    subtitle: 'Multi-tenant Organizations with RBAC & audit trails.',
    highlights: [
      'Shared Org Docs/Slides Templates, Tasks & Meet hubs',
      'Team Quick Notes & Admin Policy Controls',
      'Role-based access (Owner, Admin, Member, Read-Only Guest)',
      'Immutable Organization Audit Logs on all Workspace events',
      'Google Chat REST Spaces & Messages + multi-webhooks',
    ],
  },
];

export function WorkspaceTierModal({
  isOpen,
  initialTab = 'tiers',
  onClose,
  user,
  currentTier,
  organizations,
  activeOrgId,
  onSelectOrg,
  onOrganizationsChanged,
  onOpenPricingModal,
  onShowToast,
}: WorkspaceTierModalProps) {
  const [tab, setTab] = useState<'tiers' | 'org'>(initialTab);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgDomain, setOrgDomain] = useState('');
  const [orgTier, setOrgTier] = useState<'team' | 'enterprise'>('team');

  const [members, setMembers] = useState<OrganizationMemberRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<OrganizationAuditLogRecord[]>([]);
  const [loadingOrgData, setLoadingOrgData] = useState(false);

  const [inviteUid, setInviteUid] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'member' | 'guest'>('member');
  const [savingOrgOp, setSavingOrgOp] = useState(false);

  const isGuest = !user || user.isAnonymous;
  const activeOrg = organizations.find((o) => o.id === activeOrgId) || organizations[0] || null;
  const canManageActiveOrg =
    Boolean(activeOrg) && (activeOrg?.myRole === 'owner' || activeOrg?.myRole === 'admin');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const loadOrgDetails = useCallback(async () => {
    if (!activeOrg || isGuest) {
      setMembers([]);
      setAuditLogs([]);
      return;
    }
    setLoadingOrgData(true);
    try {
      const [m, logs] = await Promise.all([
        fetchOrganizationMembers(activeOrg.id),
        listOrgAuditLogs(activeOrg.id),
      ]);
      setMembers(m);
      setAuditLogs(logs);
    } catch (err) {
      console.warn('Org details load warning:', err);
    } finally {
      setLoadingOrgData(false);
    }
  }, [activeOrg, isGuest]);

  useEffect(() => {
    if (isOpen && tab === 'org' && activeOrg) {
      loadOrgDetails();
    }
  }, [isOpen, tab, activeOrg, loadOrgDetails]);

  if (!isOpen) return null;

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.isAnonymous) {
      onShowToast('Sign in with Google or Email to create a Team Organization.', 'error');
      return;
    }
    if (!orgName.trim()) {
      onShowToast('Enter an organization name.', 'error');
      return;
    }
    setCreatingOrg(true);
    try {
      const created = await createOrganization(user, {
        name: orgName.trim(),
        domain: orgDomain.trim(),
        b2bTier: orgTier,
      });
      await appendOrgAuditLog(user, created.id, {
        provider: 'org',
        action: 'create_organization',
        summary: `Created ${created.b2bTier.toUpperCase()} organization "${created.name}"`,
      });
      setOrgName('');
      setOrgDomain('');
      await onOrganizationsChanged();
      onSelectOrg(created.id);
      onShowToast(`Created organization "${created.name}"`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to create organization.', 'error');
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleAddOrUpdateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeOrg || !canManageActiveOrg) return;
    if (!inviteUid.trim()) {
      onShowToast('Enter the team member’s User ID (UID) to grant access.', 'error');
      return;
    }
    setSavingOrgOp(true);
    try {
      await updateOrganizationMemberRole(
        user,
        activeOrg.id,
        inviteUid.trim(),
        inviteName.trim() || 'Team Member',
        inviteRole
      );
      await appendOrgAuditLog(user, activeOrg.id, {
        provider: 'org',
        action: 'update_member_role',
        summary: `Set member ${inviteUid.trim()} role to ${inviteRole}`,
      });
      setInviteUid('');
      setInviteName('');
      await loadOrgDetails();
      await onOrganizationsChanged();
      onShowToast(`Updated member role to ${inviteRole}`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to update member role.', 'error');
    } finally {
      setSavingOrgOp(false);
    }
  };

  const handleTogglePolicy = async (key: keyof OrganizationPolicyFlags) => {
    if (!user || !activeOrg || !canManageActiveOrg) return;
    const nextFlags: OrganizationPolicyFlags = {
      ...activeOrg.adminPolicyFlags,
      [key]: !activeOrg.adminPolicyFlags[key],
    };
    setSavingOrgOp(true);
    try {
      await updateOrganizationPolicies(user, activeOrg.id, nextFlags, activeOrg.b2bTier);
      await appendOrgAuditLog(user, activeOrg.id, {
        provider: 'org',
        action: 'update_policy',
        summary: `Set ${key} to ${nextFlags[key]}`,
      });
      await onOrganizationsChanged();
      await loadOrgDetails();
      onShowToast('Organization security policy updated');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to update policy.', 'error');
    } finally {
      setSavingOrgOp(false);
    }
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 pt-safe pb-safe"
        role="dialog"
        aria-modal="true"
        aria-label="Workspace Tiers and Organization Management"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-5xl max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider accent-text">
                <Crown className="w-3.5 h-3.5" />
                <span>Google Workspace Suite Architecture</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                Plans, Feature Gates &amp; B2B Organizations
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setTab('tiers')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                    tab === 'tiers'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tier Matrix
                </button>
                <button
                  type="button"
                  onClick={() => setTab('org')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors ${
                    tab === 'org'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  B2B Organizations ({organizations.length})
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
            {tab === 'tiers' ? (
              <>
                <div className="auto-grid gap-4">
                  {TIER_COLUMNS.map((col) => {
                    const isActive =
                      col.id === currentTier ||
                      (col.id === 'team' && currentTier === 'enterprise');
                    return (
                      <div
                        key={col.id}
                        className={`min-w-0 rounded-xl border p-4 flex flex-col justify-between ${
                          isActive
                            ? 'accent-solid-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              {col.badge}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded accent-bg text-white">
                                Active
                              </span>
                            )}
                          </div>
                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                              {col.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                              {col.subtitle}
                            </p>
                          </div>
                          <ul className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                            {col.highlights.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                          {col.id === 'team' ? (
                            <button
                              type="button"
                              onClick={() => setTab('org')}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              Manage B2B Team Org
                            </button>
                          ) : col.id === 'pro' ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenPricingModal();
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold accent-bg text-white"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              View Plans &amp; Upgrade
                            </button>
                          ) : (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-1">
                              {col.lockedNote || 'Included automatically on sign-in'}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : isGuest ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-6 text-center space-y-2">
                <Lock className="w-6 h-6 text-amber-600 dark:text-amber-400 mx-auto" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Sign In Required for B2B Organizations
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                  Guest sessions stay strictly in local browser storage and bypass database writes. Sign in with a Google or Email account to create or join a multi-tenant Organization workspace.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Create Org & Switch Active Org */}
                <div className="lg:col-span-5 space-y-4">
                  <form
                    onSubmit={handleCreateOrg}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3"
                  >
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 accent-text" />
                      Create B2B Team Organization
                    </h3>
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Organization Name (e.g. Acme Engineering)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={orgDomain}
                        onChange={(e) => setOrgDomain(e.target.value)}
                        placeholder="Domain (optional)"
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                      <select
                        value={orgTier}
                        onChange={(e) => setOrgTier(e.target.value as 'team' | 'enterprise')}
                        className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="team">Team (25 seats)</option>
                        <option value="enterprise">Enterprise (250 seats)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingOrg}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold accent-bg text-white disabled:opacity-50"
                    >
                      {creatingOrg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
                      Create Organization
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Your Organizations ({organizations.length})
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      <button
                        type="button"
                        onClick={() => onSelectOrg(null)}
                        className={`w-full text-left px-4 py-2.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          !activeOrgId ? 'accent-soft-bg font-semibold' : ''
                        }`}
                      >
                        <span className="text-slate-900 dark:text-slate-100">
                          Personal Workspace (B2C)
                        </span>
                        {!activeOrgId && <span className="text-[10px] accent-text uppercase">Active</span>}
                      </button>
                      {organizations.map((org) => {
                        const selected = org.id === activeOrgId;
                        return (
                          <button
                            key={org.id}
                            type="button"
                            onClick={() => onSelectOrg(org.id)}
                            className={`w-full text-left px-4 py-2.5 text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              selected ? 'accent-soft-bg font-semibold' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-slate-900 dark:text-slate-100 truncate">{org.name}</p>
                              <p className="text-[11px] text-slate-500 uppercase">
                                {org.b2bTier} · Role: {org.myRole || 'member'}
                              </p>
                            </div>
                            {selected && <span className="text-[10px] accent-text uppercase">Active</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right: Active Org Members, Policies & Audit Logs */}
                <div className="lg:col-span-7 space-y-4">
                  {activeOrg ? (
                    <>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <Users className="w-4 h-4 accent-text" />
                              {activeOrg.name} — Members &amp; RBAC
                            </h3>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Your UID: <code className="font-mono-num">{user?.uid}</code> · Role:{' '}
                              <strong className="uppercase">{activeOrg.myRole}</strong>
                            </p>
                          </div>
                          {loadingOrgData && <Loader2 className="w-4 h-4 animate-spin accent-text" />}
                        </div>

                        {canManageActiveOrg && (
                          <form onSubmit={handleAddOrUpdateMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={inviteUid}
                              onChange={(e) => setInviteUid(e.target.value)}
                              placeholder="Member Firebase UID"
                              className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              value={inviteName}
                              onChange={(e) => setInviteName(e.target.value)}
                              placeholder="Display name"
                              className="sm:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                            />
                            <select
                              value={inviteRole}
                              onChange={(e) => setInviteRole(e.target.value as 'admin' | 'member' | 'guest')}
                              className="sm:col-span-2 px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                            >
                              <option value="member">Member</option>
                              <option value="admin">Admin</option>
                              <option value="guest">Guest (RO)</option>
                            </select>
                            <button
                              type="submit"
                              disabled={savingOrgOp}
                              className="sm:col-span-2 px-2.5 py-1.5 text-xs font-semibold rounded-lg accent-bg text-white disabled:opacity-50"
                            >
                              Save
                            </button>
                          </form>
                        )}

                        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-36 overflow-y-auto text-xs">
                          {members.map((m) => (
                            <div key={m.uid} className="py-2 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-medium text-slate-900 dark:text-slate-100">
                                  {m.displayName}
                                </span>
                                <span className="ml-2 text-[11px] text-slate-400 font-mono-num">
                                  {m.uid.slice(0, 12)}…
                                </span>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase text-slate-700 dark:text-slate-300">
                                {m.role}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Admin Policy Flags */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                        <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 accent-text" />
                          Admin Security &amp; Workspace Policies
                        </h4>
                        <div className="auto-grid-sm gap-2 text-xs">
                          {(
                            [
                              { key: 'allowMemberWebhooks', label: 'Allow Member Chat Webhooks' },
                              { key: 'allowExternalDocExport', label: 'Allow External Docs/Slides Export' },
                              { key: 'requireAuditLogs', label: 'Enforce Immutable Audit Trail' },
                              { key: 'restrictChatToOrgSpaces', label: 'Restrict Chat to Org Spaces' },
                            ] as { key: keyof OrganizationPolicyFlags; label: string }[]
                          ).map((flag) => {
                            const enabled = activeOrg.adminPolicyFlags[flag.key];
                            return (
                              <button
                                key={flag.key}
                                type="button"
                                disabled={!canManageActiveOrg || savingOrgOp}
                                onClick={() => handleTogglePolicy(flag.key)}
                                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 disabled:opacity-60"
                              >
                                <span className="text-slate-700 dark:text-slate-300">{flag.label}</span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                    enabled
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {enabled ? 'On' : 'Off'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Immutable Audit Trail */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                        <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <ClipboardList className="w-3.5 h-3.5 accent-text" />
                          Immutable Organization Audit Log ({auditLogs.length})
                        </h4>
                        {auditLogs.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            No audit entries recorded yet. Actions on Docs, Slides, Meet, Tasks, Notes, and Chat will appear here.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto text-xs">
                            {auditLogs.slice(0, 20).map((log) => (
                              <div key={log.id} className="py-2 flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-slate-800 dark:text-slate-200 font-medium">
                                    {log.summary}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {log.actorName} · {log.provider} / {log.action}
                                  </p>
                                </div>
                                {log.createdAtIso && (
                                  <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                                    {new Date(log.createdAtIso).toLocaleTimeString()}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                      Create or select an Organization on the left to manage team RBAC roles, policies, and Workspace audit logs.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 sticky bottom-0 z-10 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Current tier: <strong className="uppercase text-slate-900 dark:text-slate-100">{currentTier}</strong>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
