'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayPhone, PhoneField } from '@/components/ui/phone-field';
import { PasswordInput } from '@/features/auth/components/password-input';
import type { SafeUser } from '@/features/auth/types';
import { ApiClientError } from '@/lib/api-client';
import { changeEmail, changePhone } from '../api';
import {
  type ChangeEmailFormValues,
  changeEmailSchema,
  type ChangePhoneFormValues,
  changePhoneSchema,
} from '../schemas';

interface AccountSectionProps {
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
}

export function AccountSection({ user, onUserUpdated }: AccountSectionProps) {
  const [emailMsg, setEmailMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [phoneMsg, setPhoneMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const emailForm = useForm<ChangeEmailFormValues>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: '', currentPassword: '' },
  });

  const phoneForm = useForm<ChangePhoneFormValues>({
    resolver: zodResolver(changePhoneSchema),
    defaultValues: {
      countryCode: user.countryCode ?? '+91',
      phone: '',
      currentPassword: '',
    },
  });

  const phoneCountryCode = useWatch({ control: phoneForm.control, name: 'countryCode' }) ?? '+91';
  const phoneNumber = useWatch({ control: phoneForm.control, name: 'phone' }) ?? '';

  const onEmailSubmit = async (values: ChangeEmailFormValues) => {
    setEmailMsg(null);
    try {
      const res = await changeEmail(values);
      if (res.user) onUserUpdated(res.user);
      emailForm.reset();
      setEmailMsg({
        ok: true,
        text: `${res.message} Signed out ${res.revokedOtherSessions} other session(s).`,
      });
    } catch (error) {
      setEmailMsg({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Could not update email address.',
      });
    }
  };

  const onPhoneSubmit = async (values: ChangePhoneFormValues) => {
    setPhoneMsg(null);
    try {
      const res = await changePhone(values);
      if (res.user) onUserUpdated(res.user);
      phoneForm.reset({
        countryCode: res.user?.countryCode ?? values.countryCode,
        phone: '',
        currentPassword: '',
      });
      setPhoneMsg({
        ok: true,
        text: `${res.message} Signed out ${res.revokedOtherSessions} other session(s).`,
      });
    } catch (error) {
      setPhoneMsg({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Could not update phone number.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-lg border border-border/80 bg-accent/40 p-4 text-xs leading-relaxed text-muted-foreground">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Email and phone updates require your current password and immediately sign out other
          active devices. Ownership verification via email/OTP is intentionally not enabled in this
          release phase.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Change Email Address</CardTitle>
          <CardDescription>
            Current email: <span className="font-medium text-foreground">{user.email}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={emailForm.handleSubmit(onEmailSubmit)} className="space-y-4" noValidate>
            {emailMsg ? (
              <div
                role={emailMsg.ok ? 'status' : 'alert'}
                className={
                  emailMsg.ok
                    ? 'flex items-center gap-2 rounded-md border border-primary/30 bg-accent/60 px-3 py-2 text-sm'
                    : 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
                }
              >
                {emailMsg.ok ? (
                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                ) : null}
                {emailMsg.text}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="acct-newEmail">New email address</Label>
              <Input
                id="acct-newEmail"
                type="email"
                placeholder="new@example.com"
                disabled={emailForm.formState.isSubmitting}
                {...emailForm.register('newEmail')}
              />
              {emailForm.formState.errors.newEmail ? (
                <p className="text-xs text-destructive">
                  {emailForm.formState.errors.newEmail.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acct-emailPassword">Current password</Label>
              <PasswordInput
                id="acct-emailPassword"
                autoComplete="current-password"
                disabled={emailForm.formState.isSubmitting}
                {...emailForm.register('currentPassword')}
              />
              {emailForm.formState.errors.currentPassword ? (
                <p className="text-xs text-destructive">
                  {emailForm.formState.errors.currentPassword.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" disabled={emailForm.formState.isSubmitting}>
              {emailForm.formState.isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Update email
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change Phone Number</CardTitle>
          <CardDescription>
            Current phone:{' '}
            <span className="font-medium text-foreground">
              {formatDisplayPhone(user.countryCode, user.phone)}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={phoneForm.handleSubmit(onPhoneSubmit)} className="space-y-4" noValidate>
            {phoneMsg ? (
              <div
                role={phoneMsg.ok ? 'status' : 'alert'}
                className={
                  phoneMsg.ok
                    ? 'flex items-center gap-2 rounded-md border border-primary/30 bg-accent/60 px-3 py-2 text-sm'
                    : 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
                }
              >
                {phoneMsg.ok ? (
                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                ) : null}
                {phoneMsg.text}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="acct-newPhone">New phone number</Label>
              <PhoneField
                id="acct-newPhone"
                countryCode={phoneCountryCode}
                phone={phoneNumber}
                invalid={Boolean(
                  phoneForm.formState.errors.phone || phoneForm.formState.errors.countryCode,
                )}
                disabled={phoneForm.formState.isSubmitting}
                onChange={({ countryCode, phone }) => {
                  phoneForm.setValue('countryCode', countryCode, {
                    shouldValidate: false,
                    shouldDirty: true,
                  });
                  phoneForm.setValue('phone', phone, {
                    shouldValidate: false,
                    shouldDirty: true,
                  });
                }}
              />
              {phoneForm.formState.errors.phone || phoneForm.formState.errors.countryCode ? (
                <p className="text-xs text-destructive">
                  {phoneForm.formState.errors.phone?.message ??
                    phoneForm.formState.errors.countryCode?.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acct-phonePassword">Current password</Label>
              <PasswordInput
                id="acct-phonePassword"
                autoComplete="current-password"
                disabled={phoneForm.formState.isSubmitting}
                {...phoneForm.register('currentPassword')}
              />
              {phoneForm.formState.errors.currentPassword ? (
                <p className="text-xs text-destructive">
                  {phoneForm.formState.errors.currentPassword.message}
                </p>
              ) : null}
            </div>

            <Button type="submit" disabled={phoneForm.formState.isSubmitting}>
              {phoneForm.formState.isSubmitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Update phone
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
