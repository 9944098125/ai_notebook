'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneField } from '@/components/ui/phone-field';
import { ApiClientError, sanitizeRedirectPath } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { loginUser } from '../api';
import { useAuthStore } from '../auth.store';
import { type LoginFormValues, loginSchema } from '../schemas';
import { AuthShell } from './auth-shell';
import { PasswordInput } from './password-input';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setSession = useAuthStore((state) => state.setSession);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const nextPath = sanitizeRedirectPath(searchParams.get('next'), '/dashboard');

  const {
    register,
    control,
    setValue,
    clearErrors,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      loginMode: 'email',
      identifier: '',
      countryCode: '+91',
      phone: '',
      password: '',
      rememberMe: false,
    },
  });

  const loginMode = useWatch({ control, name: 'loginMode' }) ?? 'email';
  const countryCodeValue = useWatch({ control, name: 'countryCode' }) ?? '+91';
  const phoneValue = useWatch({ control, name: 'phone' }) ?? '';

  const switchMode = (mode: 'email' | 'phone') => {
    setServerError(null);
    clearErrors(['identifier', 'phone', 'countryCode']);
    setValue('loginMode', mode);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await loginUser(values);
      setSession(response.user, response.sessionId);
      router.replace(nextPath);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in with your email address or phone number."
      footer={
        <span>
          New to Souvenir?{' '}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {serverError}
          </div>
        ) : null}

        <div
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1"
          role="tablist"
          aria-label="Sign-in method"
        >
          {(['email', 'phone'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={loginMode === mode}
              disabled={isSubmitting}
              onClick={() => switchMode(mode)}
              className={cn(
                'rounded-md py-1.5 text-xs font-medium transition-colors',
                loginMode === mode
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {mode === 'email' ? 'Email' : 'Phone'}
            </button>
          ))}
        </div>

        {loginMode === 'email' ? (
          <div className="space-y-1.5">
            <Label htmlFor="login-identifier">Email address</Label>
            <Input
              id="login-identifier"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.identifier)}
              disabled={isSubmitting}
              {...register('identifier')}
            />
            {errors.identifier ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.identifier.message}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="login-phone">Phone number</Label>
            <PhoneField
              id="login-phone"
              countryCode={countryCodeValue}
              phone={phoneValue}
              invalid={Boolean(errors.phone || errors.countryCode)}
              disabled={isSubmitting}
              onChange={({ countryCode, phone }) => {
                setValue('countryCode', countryCode, { shouldValidate: false, shouldDirty: true });
                setValue('phone', phone, { shouldValidate: false, shouldDirty: true });
              }}
            />
            {errors.phone || errors.countryCode ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.phone?.message ?? errors.countryCode?.message}
              </p>
            ) : null}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={Boolean(errors.password)}
            disabled={isSubmitting}
            {...register('password')}
          />
          {errors.password ? (
            <p className="text-xs text-destructive" role="alert">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="flex items-start gap-2.5 pt-1">
          <input
            id="login-remember"
            type="checkbox"
            className="mt-0.5 size-4 rounded border-input accent-primary"
            disabled={isSubmitting}
            {...register('rememberMe')}
          />
          <label htmlFor="login-remember" className="text-xs leading-relaxed text-muted-foreground">
            Keep me signed in on this device (extends the HTTP-only refresh cookie up to 7 days).
          </label>
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
