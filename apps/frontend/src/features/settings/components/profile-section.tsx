'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDisplayPhone } from '@/components/ui/phone-field';
import type { SafeUser } from '@/features/auth/types';
import { ApiClientError } from '@/lib/api-client';
import { deleteAvatar, updateProfile, uploadAvatarFile } from '../api';
import { type ProfileFormValues, profileSchema, validateAvatarSelection } from '../schemas';

interface ProfileSectionProps {
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onGoToAccount: () => void;
}

export function ProfileSection({ user, onUserUpdated, onGoToAccount }: ProfileSectionProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = React.useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = React.useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      profession: user.profession ?? '',
      bio: user.bio ?? '',
    },
  });

  const bioValue = useWatch({ control, name: 'bio' }) ?? '';

  const onSubmit = async (values: ProfileFormValues) => {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const updated = await updateProfile(values);
      onUserUpdated(updated);
      reset({
        firstName: updated.firstName,
        lastName: updated.lastName,
        profession: updated.profession ?? '',
        bio: updated.bio ?? '',
      });
      setStatusMessage('Profile updated.');
    } catch (error) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Failed to save profile.');
    }
  };

  const handleAvatarSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setErrorMessage(null);

    const validationError = validateAvatarSelection(file);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setAvatarBusy(true);
    try {
      const updated = await uploadAvatarFile(file);
      onUserUpdated(updated);
      setStatusMessage('Profile avatar updated.');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Failed to upload avatar image.',
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const updated = await deleteAvatar();
      onUserUpdated(updated);
      setStatusMessage('Profile avatar removed.');
      setConfirmRemoveOpen(false);
    } catch (error) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Failed to remove avatar.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Avatar</CardTitle>
          <CardDescription>JPEG, PNG, or WebP up to 5 MB. Stored via Cloudinary.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-accent text-xl font-medium text-accent-foreground">
            {user.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar}
                alt={`${user.firstName} ${user.lastName}`}
                className="size-full object-cover"
              />
            ) : (
              initials
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarSelected}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {avatarBusy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="size-4" aria-hidden="true" />
              )}
              {user.avatar ? 'Replace avatar' : 'Upload avatar'}
            </Button>
            {user.avatar ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={avatarBusy}
                onClick={() => setConfirmRemoveOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Remove
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Personal Details</CardTitle>
          <CardDescription>
            Update your public display information. Email and phone are managed under Account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {errorMessage}
              </div>
            ) : null}
            {statusMessage ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-md border border-primary/30 bg-accent/60 px-3 py-2 text-sm"
              >
                <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                {statusMessage}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-firstName">First name</Label>
                <Input
                  id="prof-firstName"
                  aria-invalid={Boolean(errors.firstName)}
                  disabled={isSubmitting}
                  {...register('firstName')}
                />
                {errors.firstName ? (
                  <p className="text-xs text-destructive">{errors.firstName.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-lastName">Last name</Label>
                <Input
                  id="prof-lastName"
                  aria-invalid={Boolean(errors.lastName)}
                  disabled={isSubmitting}
                  {...register('lastName')}
                />
                {errors.lastName ? (
                  <p className="text-xs text-destructive">{errors.lastName.message}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-profession">Profession</Label>
              <Input
                id="prof-profession"
                placeholder="Student, researcher, engineer…"
                aria-invalid={Boolean(errors.profession)}
                disabled={isSubmitting}
                {...register('profession')}
              />
              {errors.profession ? (
                <p className="text-xs text-destructive">{errors.profession.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="prof-bio">Bio</Label>
                <span className="text-xs text-muted-foreground">{bioValue.length}/300</span>
              </div>
              <textarea
                id="prof-bio"
                rows={3}
                aria-invalid={Boolean(errors.bio)}
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                {...register('bio')}
              />
              {errors.bio ? <p className="text-xs text-destructive">{errors.bio.message}</p> : null}
            </div>

            <div className="grid gap-3 rounded-lg border border-border/70 bg-background/60 p-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Email address</p>
                <p className="mt-0.5 font-medium">{user.email}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Phone number</p>
                <p className="mt-0.5 font-medium">
                  {formatDisplayPhone(user.countryCode, user.phone)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={onGoToAccount}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Change email or phone in Account settings →
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button type="submit" disabled={isSubmitting || !isDirty}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  'Save profile'
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting || !isDirty}
                onClick={() => reset()}
              >
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title="Remove profile avatar?"
        description="Your current avatar will be deleted from cloud storage and replaced with your initials."
        confirmLabel="Remove avatar"
        destructive
        busy={avatarBusy}
        onConfirm={handleAvatarRemove}
        onCancel={() => setConfirmRemoveOpen(false)}
      />
    </div>
  );
}
