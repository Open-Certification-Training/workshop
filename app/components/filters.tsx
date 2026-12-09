"use client";
export function AutoSelect({
  name,
  id,
  label,
  value,
  options,
}: {
  name: string;
  id?: string;
  label: string;
  value: string;
  options: [string, string][];
}) {
  return (
    <select
      className="form-select"
      name={name}
      id={id}
      aria-label={label}
      defaultValue={value}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
    >
      <option value="">All {label.toLowerCase()}s</option>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
