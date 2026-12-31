'use client';

import * as React from 'react';
import PhoneInput, { type CountryData } from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';

import { cn } from '@/lib/utils';

export interface PhoneValue {
  countryCode: string;
  phone: string;
}

interface PhoneFieldProps {
  id?: string;
  countryCode: string;
  phone: string;
  defaultCountry?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  onChange: (value: PhoneValue) => void;
  onBlur?: () => void;
}

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatDisplayPhone(countryCode?: string, phone?: string): string {
  const local = (phone ?? '').trim();
  const code = (countryCode ?? '').trim();
  if (!code) return local;
  if (!local) return code;
  if (local.startsWith('+')) return local;
  return `${code.startsWith('+') ? code : `+${code}`} ${local}`;
}

export function splitDialAndLocal(rawValue: string, dialCodeRaw?: string): PhoneValue {
  const allDigits = onlyDigits(rawValue);
  const dialDigits = onlyDigits(dialCodeRaw ?? '');
  if (!dialDigits) {
    return { countryCode: '', phone: allDigits };
  }
  const localDigits = allDigits.startsWith(dialDigits)
    ? allDigits.slice(dialDigits.length)
    : allDigits;
  return {
    countryCode: `+${dialDigits}`,
    phone: localDigits,
  };
}

export function PhoneField({
  id,
  countryCode,
  phone,
  defaultCountry = 'in',
  placeholder = '98765 43210',
  disabled = false,
  invalid = false,
  className,
  onChange,
  onBlur,
}: PhoneFieldProps) {
  const combinedValue = `${onlyDigits(countryCode)}${onlyDigits(phone)}`;

  const handleChange = (raw: string, data: object) => {
    const countryData = data as Partial<CountryData>;
    const dialCode = typeof countryData.dialCode === 'string' ? countryData.dialCode : '';
    onChange(splitDialAndLocal(raw, dialCode));
  };

  return (
    <div
      className={cn(
        'souvenir-phone-field w-full',
        invalid && 'souvenir-phone-field--invalid',
        disabled && 'opacity-50',
        className,
      )}
    >
      <PhoneInput
        country={defaultCountry}
        value={combinedValue}
        onChange={handleChange}
        onBlur={onBlur}
        enableSearch
        disableSearchIcon
        searchPlaceholder="Search country…"
        placeholder={placeholder}
        disabled={disabled}
        countryCodeEditable={false}
        inputProps={{
          id,
          name: id,
          autoComplete: 'tel',
          'aria-invalid': invalid || undefined,
        }}
        containerClass="souvenir-phone-container"
        inputClass="souvenir-phone-input"
        buttonClass="souvenir-phone-button"
        dropdownClass="souvenir-phone-dropdown"
        searchClass="souvenir-phone-search"
      />
    </div>
  );
}
