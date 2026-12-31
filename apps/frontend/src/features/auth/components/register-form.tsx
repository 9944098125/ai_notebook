'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneField } from '@/components/ui/phone-field';
import { ApiClientError } from '@/lib/api-client';
import { registerUser } from '../api';
import { useAuthStore } from '../auth.store';
import { PASSWORD_POLICY_HINT, type RegisterFormValues, registerSchema } from '../schemas';
import { AuthShell } from './auth-shell';
import { PasswordInput } from './password-input';

export function RegisterForm() {
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [showOptional, setShowOptional] = React.useState(false);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      countryCode: '+91',
      phone: '',
      password: '',
      confirmPassword: '',
      profession: '',
      bio: '',
    },
  });

  const countryCodeValue = useWatch({ control, name: 'countryCode' }) ?? '+91';
  const phoneValue = useWatch({ control, name: 'phone' }) ?? '';

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const response = await registerUser(values);
      setSession(response.user, response.sessionId);
      router.replace('/dashboard');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to create your account right now. Please try again.');
      }
    }
  };

  return (
    <AuthShell
      title="Create your account"
      description="Start your Souvenir workspace in a moment."
      footer={
        <span>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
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

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reg-firstName">First name</Label>
            <Input
              id="reg-firstName"
              autoComplete="given-name"
              placeholder="Aarav"
              aria-invalid={Boolean(errors.firstName)}
              disabled={isSubmitting}
              {...register('firstName')}
            />
            {errors.firstName ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.firstName.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-lastName">Last name</Label>
            <Input
              id="reg-lastName"
              autoComplete="family-name"
              placeholder="Sharma"
              aria-invalid={Boolean(errors.lastName)}
              disabled={isSubmitting}
              {...register('lastName')}
            />
            {errors.lastName ? (
              <p className="text-xs text-destructive" role="alert">
                {errors.lastName.message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-email">Email address</Label>
          <Input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
            disabled={isSubmitting}
            {...register('email')}
          />
          {errors.email ? (
            <p className="text-xs text-destructive" role="alert">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-phone">Phone number</Label>
          <PhoneField
            id="reg-phone"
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

        <div className="space-y-1.5">
          <Label htmlFor="reg-password">Password</Label>
          <PasswordInput
            id="reg-password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby="reg-password-hint"
            disabled={isSubmitting}
            {...register('password')}
          />
          <p id="reg-password-hint" className="text-xs text-muted-foreground">
            {PASSWORD_POLICY_HINT}
          </p>
          {errors.password ? (
            <p className="text-xs text-destructive" role="alert">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-confirmPassword">Confirm password</Label>
          <PasswordInput
            id="reg-confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            aria-invalid={Boolean(errors.confirmPassword)}
            disabled={isSubmitting}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword ? (
            <p className="text-xs text-destructive" role="alert">
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowOptional((prev) => !prev)}
            aria-expanded={showOptional}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${showOptional ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
            Optional profile details
          </button>

          {showOptional ? (
            <div className="mt-3 space-y-3 rounded-lg border border-border/70 bg-background/60 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="reg-profession">Profession</Label>
                <Input
                  id="reg-profession"
                  placeholder="Student, researcher, designer…"
                  disabled={isSubmitting}
                  {...register('profession')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-bio">Short bio</Label>
                <Input
                  id="reg-bio"
                  placeholder="What are you learning or building?"
                  disabled={isSubmitting}
                  {...register('bio')}
                />
              </div>
            </div>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Creating account…
            </>
          ) : (
            'Create account'
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
