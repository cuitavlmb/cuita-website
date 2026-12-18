"use client";
import { useState, useEffect } from "react";

// Digits only, no decimal point, max 12 digits — matches the existing currency-input convention.
export const filterAmount = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 12);

interface CurrencyInputProps {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Show a blank box (with `placeholder`) instead of a literal "0" when value is 0. */
  blankWhenZero?: boolean;
}

// Behaves like a normal text field while typing — tolerates a transient empty
// string (selecting all and retyping no longer snaps to a literal "0" before
// the new digits land). Coerces to a number on every non-empty keystroke so
// live-dependent UI (totals, hostel auto-calc) still updates as-you-type, and
// only resolves an abandoned empty field back to 0 on blur.
export function CurrencyInput({ value, onChange, className, placeholder, disabled, blankWhenZero }: CurrencyInputProps) {
  const display = (v: number) => (blankWhenZero && v === 0) ? "" : String(v);
  const [text, setText] = useState(display(value));
  useEffect(() => { setText(display(value)); }, [value, blankWhenZero]);

  return (
    <input
      type="text" inputMode="numeric" disabled={disabled} placeholder={placeholder}
      value={text}
      onChange={e => {
        const filtered = filterAmount(e.target.value);
        setText(filtered);
        if (filtered !== "") onChange(Number(filtered));
      }}
      onBlur={() => { if (text === "") onChange(0); }}
      className={className}
    />
  );
}
