import {
  FormControl,
  FormHelperText,
  InputLabel,
  TextField,
  Select,
  type TextFieldProps,
} from '@mui/material';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

type Props = Omit<TextFieldProps, 'label' | 'error' | 'helperText'> & {
  label: string;
  error?: string;
  helperText?: ReactNode;
  required?: boolean;
  fullWidth?: boolean;
  select?: boolean;
  children?: ReactNode;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  hideLabel?: boolean;
  shrinkLabel?: boolean;
  shrinkOnFocusOnly?: boolean;
};

const selectOnlyProps = [
  'name',
  'value',
  'onChange',
  'onBlur',
  'onFocus',
  'disabled',
  'required',
  'autoComplete',
  'autoFocus',
  'inputRef',
  'readOnly',
  'tabIndex',
  'id',
  'size',
] as const;

export function FormField({
  label,
  error,
  helperText,
  required,
  fullWidth = true,
  select = false,
  children,
  variant = 'outlined',
  hideLabel = false,
  shrinkLabel = false,
  shrinkOnFocusOnly = false,
  min,
  max,
  step,
  ...props
}: Props) {
  const isSelect = select;
  const isDateField = ['date', 'datetime-local', 'month', 'time', 'week'].includes(
    props.type ?? '',
  );
  const [isFocused, setIsFocused] = useState(false);
  const [nativeError, setNativeError] = useState<{ value: unknown; message: string }>();
  const inputElement = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  useEffect(() => {
    const input = inputElement.current;
    if (!input) return;
    const blank = required && !['password', 'file', 'number'].includes(props.type ?? '') && input.value && !input.value.trim();
    input.setCustomValidity(blank ? `${label} is required.` : '');
  }, [props.value, props.type, required, label]);
  const validationError =
    error ?? (nativeError?.value === props.value ? nativeError?.message : undefined);
  const generatedId = useId().replace(/:/g, '');

  const selectProps = isSelect
    ? Object.fromEntries(
        Object.entries(props).filter(([k]) =>
          selectOnlyProps.includes(k as (typeof selectOnlyProps)[number]),
        ),
      )
    : undefined;

  const inputId = props.id ?? props.name ?? `form-field-${generatedId}`;
  const labelId = `${inputId}-label`;
  const helperId = `${inputId}-helper-text`;

  return (
    <FormControl
      fullWidth={fullWidth}
      error={Boolean(validationError)}
      required={required}
      sx={props.sx}
    >
      {select ? (
        <>
          {!hideLabel && (
            <InputLabel
              id={labelId}
              sx={{
                transform: 'translate(14px, 12px) scale(1)',
                '&.Mui-focused': {
                  transform: 'translate(14px, -9px) scale(0.75)',
                },
                '&.MuiInputLabel-shrink': {
                  transform: 'translate(14px, -9px) scale(0.75)',
                },
              }}
            >
              {label}
            </InputLabel>
          )}

          <Select
            id={inputId}
            labelId={hideLabel ? undefined : labelId}
            aria-describedby={validationError || helperText ? helperId : undefined}
            error={Boolean(validationError)}
            required={required}
            onInvalid={(event) => {
              setNativeError({ value: props.value, message: `Select ${label.toLowerCase()}.` });
            }}
            variant="outlined"
            label={hideLabel ? undefined : label}
            {...selectProps}
          >
            {children}
          </Select>

          {(validationError || helperText) && (
            <FormHelperText id={helperId}>{validationError ?? helperText}</FormHelperText>
          )}
        </>
      ) : (
        <TextField
          {...props}
          id={inputId}
          variant={variant}
          required={required}
          inputRef={inputElement}
          onChange={(event) => {
            const input = event.target;
            if (
              required &&
              !['password', 'file', 'number'].includes(props.type ?? '') &&
              input.value &&
              !input.value.trim()
            ) {
              input.setCustomValidity(`${label} is required.`);
            } else {
              input.setCustomValidity('');
            }
            if (nativeError)
              setNativeError(
                input.validity.valid
                  ? undefined
                  : { value: input.value, message: input.validationMessage },
              );
            props.onChange?.(event);
          }}
          onInvalid={(event) => {
            const input = event.target as HTMLInputElement;
            setNativeError({
              value: props.value,
              message: input.validationMessage || `${label} is invalid.`,
            });
            props.onInvalid?.(event);
          }}
          onFocus={(event) => {
            setIsFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            const input = event.target;
            setNativeError(
              input.validity.valid
                ? undefined
                : { value: props.value, message: input.validationMessage },
            );
            props.onBlur?.(event);
          }}
          label={hideLabel ? undefined : label}
          error={Boolean(validationError)}
          helperText={validationError ?? helperText}
          slotProps={{
            ...props.slotProps,
            inputLabel: {
              ...props.slotProps?.inputLabel,
              shrink: shrinkOnFocusOnly
                ? isFocused
                : shrinkLabel ||
                    isDateField ||
                    (props.slotProps?.inputLabel &&
                      typeof props.slotProps.inputLabel === 'object' &&
                      'shrink' in props.slotProps.inputLabel &&
                      props.slotProps.inputLabel.shrink)
                  ? true
                  : undefined,
            },
            htmlInput: {
              min,
              max,
              step,
              ...props.slotProps?.htmlInput,
              ...(shrinkOnFocusOnly
                ? {
                    style: {
                      color: isFocused ? undefined : 'transparent',
                    },
                  }
                : {}),
            },
          }}
        />
      )}
    </FormControl>
  );
}
