import React, { useId } from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  ariaLabel?: string;
  id?: string;
  size?: 'xs' | 'sm';
  labelPosition?: 'left' | 'right';
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  ariaLabel,
  id,
  size = 'sm',
  labelPosition = 'left',
}) => {
  const uid = useId();
  const switchId = id ?? `switch-${uid}`;
  const labelId = label ? `${switchId}-label` : undefined;
  const trackCls = size === 'xs' ? 'h-4 w-7' : 'h-5 w-9';
  const thumbCls = size === 'xs' ? 'h-3 w-3' : 'h-4 w-4';
  const shiftCls =
    size === 'xs'
      ? checked
        ? 'translate-x-3.5'
        : 'translate-x-0.5'
      : checked
        ? 'translate-x-4'
        : 'translate-x-0.5';

  const switchEl = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-label={!labelId ? ariaLabel : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      style={
        checked
          ? {
              backgroundColor: 'var(--accent, #c93900)',
              borderColor: 'var(--accent, #c93900)',
            }
          : undefined
      }
      className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93900] ${trackCls} ${
        checked ? 'border-[#c93900] bg-[#c93900]' : 'border-[#d8d4ca] bg-[#f0ede5]'
      }`}
    >
      <span
        className={`inline-block transform rounded-full bg-white shadow-xs transition-transform ${thumbCls} ${shiftCls}`}
      />
    </button>
  );

  const labelClass =
    size === 'xs'
      ? 'text-xs font-normal text-[#57534e]'
      : 'text-sm font-medium text-[#1f1f1f]';

  const textEl =
    label || description ? (
      <div className="min-w-0">
        {label && (
          <div id={labelId} className={labelClass}>
            {label}
          </div>
        )}
        {description && (
          <div className="text-xs text-[#57534e] mt-1 leading-snug">{description}</div>
        )}
      </div>
    ) : null;

  return (
    <label
      htmlFor={switchId}
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-2 cursor-pointer select-none ${
        textEl && labelPosition === 'left' ? 'justify-between w-full' : ''
      }`}
    >
      {labelPosition === 'right' ? (
        <>
          {switchEl}
          {textEl}
        </>
      ) : (
        <>
          {textEl}
          {switchEl}
        </>
      )}
    </label>
  );
};
