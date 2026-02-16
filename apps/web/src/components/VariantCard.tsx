import clsx from 'clsx';
import type { VariantMeta } from '@syncscore/shared';

interface VariantCardProps {
  variant: VariantMeta;
  index: number;
  isActive: boolean;
  isSelected: boolean;
  onPreview: () => void;
  onSelect: () => void;
}

const VARIANT_COLORS = [
  { bg: 'bg-blue-500/10', border: 'border-blue-500/30', text: 'text-blue-400', ring: 'ring-blue-500' },
  { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', ring: 'ring-emerald-500' },
  { bg: 'bg-purple-500/10', border: 'border-purple-500/30', text: 'text-purple-400', ring: 'ring-purple-500' },
];

const LABELS = ['A', 'B', 'C'];

export function VariantCard({ variant, index, isActive, isSelected, onPreview, onSelect }: VariantCardProps) {
  const color = VARIANT_COLORS[index] || VARIANT_COLORS[0];

  return (
    <div
      className={clsx(
        'card relative transition-all',
        isActive && `ring-2 ${color.ring}`,
        isSelected && 'ring-2 ring-brand-500',
      )}
    >
      {/* Label badge */}
      <div className={clsx('absolute -top-3 left-4 rounded-full px-3 py-0.5 text-xs font-bold', color.bg, color.text)}>
        {LABELS[index]}
      </div>

      <div className="mt-2">
        <h3 className="text-lg font-semibold text-white">{variant.label}</h3>
        <p className="mt-1 text-sm text-gray-400">{variant.style}</p>

        {/* Tags */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {variant.tags.map(tag => (
            <span key={tag} className="tag-blue">{tag}</span>
          ))}
        </div>

        {/* Metadata */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs text-gray-500 uppercase">BPM</p>
            <p className="text-sm font-medium text-gray-200">{variant.bpm}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase">Key</p>
            <p className="text-sm font-medium text-gray-200">{variant.key}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase">Duration</p>
            <p className="text-sm font-medium text-gray-200">{(variant.durationMs / 1000).toFixed(1)}s</p>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-4 flex gap-2">
          <button
            onClick={onPreview}
            className={clsx(
              'btn-secondary flex-1',
              isActive && 'bg-gray-700',
            )}
          >
            {isActive ? 'Playing...' : 'Preview'}
          </button>
          <button
            onClick={onSelect}
            className={clsx(
              'flex-1',
              isSelected ? 'btn-primary' : 'btn-secondary',
            )}
          >
            {isSelected ? 'Selected' : 'Select'}
          </button>
        </div>
      </div>
    </div>
  );
}
