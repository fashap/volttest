import React, { useState, useEffect } from 'react';

interface NumericInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  allowFloat?: boolean;
  className?: string;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

/**
 * NumericInput provides free-text editing for numeric values.
 * Allows users to delete the content completely, backspace, and type manual numbers
 * without prematurely resetting to default values or falling back while typing.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min,
  max,
  allowFloat = false,
  className = '',
  placeholder = '',
  id,
  disabled = false,
  'aria-label': ariaLabel,
}) => {
  // Local string representation so user can freely edit/delete/type partial text
  const [text, setText] = useState<string>(() =>
    value !== undefined && value !== null && !isNaN(value) ? String(value) : ''
  );

  // Sync from props if external value changes (e.g. user selected another scenario)
  useEffect(() => {
    const currentParsed = allowFloat ? parseFloat(text) : parseInt(text, 10);
    // Only update if prop differs from current parsed input (avoids breaking active user typing)
    if (currentParsed !== value && text !== '' && text !== '-') {
      setText(value !== undefined && value !== null && !isNaN(value) ? String(value) : '');
    } else if (text === '' && value !== undefined && value !== null && !isNaN(value) && value !== 0) {
      setText(String(value));
    }
  }, [value, allowFloat]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    // Pattern allowing digits, optional leading minus if min can be negative, and optional dot for float
    const regex = allowFloat ? /^-?\d*\.?\d*$/ : /^-?\d*$/;
    if (!regex.test(raw)) {
      return;
    }

    setText(raw);

    // If empty or just minus/dot, keep text blank without forcing default in UI
    if (raw === '' || raw === '-' || raw === '.') {
      return;
    }

    const parsed = allowFloat ? parseFloat(raw) : parseInt(raw, 10);
    if (!isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    // If user left the field completely empty or invalid, fallback safely
    if (text === '' || text === '-' || text === '.') {
      const fallback = min !== undefined ? min : (value ?? 0);
      setText(String(fallback));
      onChange(fallback);
      return;
    }

    let parsed = allowFloat ? parseFloat(text) : parseInt(text, 10);
    if (isNaN(parsed)) {
      const fallback = min !== undefined ? min : 0;
      setText(String(fallback));
      onChange(fallback);
      return;
    }

    // Apply min/max boundaries on blur
    if (min !== undefined && parsed < min) {
      parsed = min;
    }
    if (max !== undefined && parsed > max) {
      parsed = max;
    }

    setText(String(parsed));
    onChange(parsed);
  };

  return (
    <input
      type="text"
      inputMode={allowFloat ? 'decimal' : 'numeric'}
      id={id}
      value={text}
      onChange={handleChange}
      onBlur={handleBlur}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={className}
    />
  );
};
