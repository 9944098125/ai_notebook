'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, MonitorSmartphone, ShieldCheck, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Label } from '@/components/ui/label';
import { fetchSessions, revokeAllUserSessions, revokeSessionById } from '@/features/auth/api';
import { useAuthStore } from '@/features/auth/auth.store';
import { PasswordInput } from '@/features/auth/components/password-input';
import { PASSWORD_POLICY_HINT } from '@/features/auth/schemas';
import type { SafeUser, SessionItem } from '@/features/auth/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { changePassword, updatePreferences } from '../api';
import { formatWithPreferences } from '../constants';
import { type ChangePasswordFormValues, changePasswordSchema } from '../schemas';
import type { UserPreferences } from '../types';

interface SecuritySectionProps {
  user: SafeUser;
  regional: UserPreferences['regional'];
}

export function SecuritySection({ user, regional }: SecuritySectionProps) {
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  const { preferences, setPreferences } = useWorkspace();
  const [aiSaving, setAiSaving] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const aiEnabled = preferences?.privacy?.aiEnabled !== false;

  const handleToggleAiPrivacy = async () => {
    setAiSaving(true);
    setAiError(null);
    try {
      const updated = await updatePreferences({ privacy: { aiEnabled: !aiEnabled } });
      setPreferences(updated);
    } catch (error) {
      setAiError(
        error instanceof ApiClientError ? error.message : 'Unable to update AI privacy setting.',
      );
    } finally {
      setAiSaving(false);
    }
  };

  const [sessions, setSessions] = React.useState<SessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = React.useState(true);
  const [sessionBusy, setSessionBusy] = React.useState<string | null>(null);
  const [pwMsg, setPwMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [sessionError, setSessionError] = React.useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = React.useState<SessionItem | 'others' | null>(null);

  const pwForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmNewPassword: '' },
  });

  const loadSessions = React.useCallback(async () => {
    setLoadingSessions(true);
    try {
      const items = await fetchSessions();
      setSessions(items);
    } catch {
      setSessionError('Could not load active sessions.');
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetchSessions()
      .then((items) => {
        if (!cancelled) setSessions(items);
      })
      .catch(() => {
        if (!cancelled) setSessionError('Could not load active sessions.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSessions(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onPasswordSubmit = async (values: ChangePasswordFormValues) => {
    setPwMsg(null);
    try {
      const res = await changePassword(values);
      pwForm.reset();
      setPwMsg({
        ok: true,
        text: `${res.message} (${res.revokedOtherSessions} other session(s) revoked.)`,
      });
      await loadSessions();
    } catch (error) {
      setPwMsg({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Could not change password.',
      });
    }
  };

  const executeRevoke = async () => {
    if (!confirmTarget) return;
    setSessionError(null);
    const key = confirmTarget === 'others' ? 'others' : confirmTarget.sessionId;
    setSessionBusy(key);

    try {
      if (confirmTarget === 'others') {
        await revokeAllUserSessions(true);
        await loadSessions();
      } else {
        await revokeSessionById(confirmTarget.sessionId);
        if (confirmTarget.isCurrent) {
          await logout();
          router.replace('/login');
          return;
        }
        await loadSessions();
      }
      setConfirmTarget(null);
    } catch (error) {
      setSessionError(
        error instanceof ApiClientError ? error.message : 'Could not revoke session.',
      );
    } finally {
      setSessionBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            <CardTitle>Security Overview</CardTitle>
          </div>
          <CardDescription>Dates shown using your saved regional preferences.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Account created</dt>
              <dd className="mt-1 font-medium">
                {formatWithPreferences(user.createdAt, regional)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Last sign-in</dt>
              <dd className="mt-1 font-medium">
                {user.lastLoginAt ? formatWithPreferences(user.lastLoginAt, regional) : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Password protection</dt>
              <dd className="mt-1 font-medium">bcrypt (cost 12)</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>
            Your current session stays active; all other active devices will be signed out.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={pwForm.handleSubmit(onPasswordSubmit)} className="space-y-4" noValidate>
            {pwMsg ? (
              <div
                role={pwMsg.ok ? 'status' : 'alert'}
                className={
                  pwMsg.ok
                    ? 'flex items-center gap-2 rounded-md border border-primary/30 bg-accent/60 px-3 py-2 text-sm'
                    : 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
                }
              >
                {pwMsg.ok ? (
                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                ) : null}
                {pwMsg.text}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="sec-currentPassword">Current password</Label>
              <PasswordInput
                id="sec-currentPassword"
                autoComplete="current-password"
                disabled={pwForm.formState.isSubmitting}
                {...pwForm.register('currentPassword')}
              />
              {pwForm.formState.errors.currentPassword ? (
                <p className="text-xs text-destructive">
                  {pwForm.formState.errors.currentPassword.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sec-newPassword">New password</Label>
              <PasswordInput
                id="sec-newPassword"
                autoComplete="new-password"
                disabled={pwForm.formState.isSubmitting}
                {...pwForm.register('newPassword')}
              />
              <p className="text-xs text-muted-foreground">{PASSWORD_POLICY_HINT}</p>
              {pwForm.formState.errors.newPassword ? (
                <p className="text-xs text-destructive">
                  {pwForm.formState.errors.newPassword.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sec-confirmNewPassword">Confirm new password</Label>
              <PasswordInput
                id="sec-confirmNewPassword"
                autoComplete="new-password"
                disabled={pwForm.formState.isSubmitting}
                {...pwForm.register('confirmNewPassword')}
              />
              {pwForm.formState.errors.confirmNewPassword ? (
                <p className="text-xs text-destructive">
                  {pwForm.formState.errors.confirmNewPassword.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" disabled={pwForm.formState.isSubmitting}>
              {pwForm.formState.isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Update password
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="size-4 text-primary" aria-hidden="true" />
              <CardTitle>Active Sessions</CardTitle>
            </div>
            <CardDescription>Raw IP addresses are hidden by default for privacy.</CardDescription>
          </div>
          {sessions.length > 1 ? (
            <Button
              variant="outline"
              size="sm"
              disabled={sessionBusy !== null}
              onClick={() => setConfirmTarget('others')}
            >
              Sign out other devices
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {sessionError ? (
            <div
              role="alert"
              className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {sessionError}
            </div>
          ) : null}

          {loadingSessions ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading sessions…
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active sessions found.</p>
          ) : (
            <ul className="space-y-3">
              {sessions.map((item) => (
                <li
                  key={item.sessionId}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border/70 bg-background/60 p-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {item.userAgent ? item.userAgent.slice(0, 56) : 'Web session'}
                      </span>
                      {item.isCurrent ? <Badge>Current</Badge> : null}
                      {item.rememberMe ? <Badge variant="outline">Remembered</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Created: {formatWithPreferences(item.createdAt, regional)} · Last active:{' '}
                      {formatWithPreferences(item.lastUsedAt, regional)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={sessionBusy !== null}
                    onClick={() => setConfirmTarget(item)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {item.isCurrent ? 'Sign out' : 'Revoke'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">AI &amp; Privacy</CardTitle>
          <CardDescription>
            Control whether explicitly selected notebook context can be sent to the AI Assistant
            (OpenRouter). Turning this off blocks all AI Assistant provider requests.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">
              AI Assistant {aiEnabled ? 'Enabled' : 'Disabled'}
            </p>
            <p className="text-xs text-muted-foreground">
              {aiEnabled
                ? 'Only content you explicitly select as context is shared with the AI provider.'
                : 'AI requests are blocked across your workspace until you re-enable them.'}
            </p>
            {aiError ? (
              <p role="alert" className="mt-1.5 text-xs text-destructive">
                {aiError}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant={aiEnabled ? 'outline' : 'default'}
            size="sm"
            disabled={aiSaving}
            onClick={() => void handleToggleAiPrivacy()}
          >
            {aiSaving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
            {aiEnabled ? 'Disable AI' : 'Enable AI'}
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget === 'others'
            ? 'Sign out all other devices?'
            : confirmTarget?.isCurrent
              ? 'Sign out of this device?'
              : 'Revoke this session?'
        }
        description={
          confirmTarget === 'others'
            ? 'Every other active session will be revoked immediately. This device stays signed in.'
            : 'The selected session will be invalidated immediately.'
        }
        confirmLabel={confirmTarget === 'others' ? 'Sign out others' : 'Revoke session'}
        destructive
        busy={sessionBusy !== null}
        onConfirm={executeRevoke}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
