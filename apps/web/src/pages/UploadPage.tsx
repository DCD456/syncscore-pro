import { useState } from 'react';
import { DragDrop } from '../components/DragDrop';

interface UploadPageProps {
  onUploadComplete: (assetId: string, moodNote: string, options: UploadOptions) => void;
}

export interface UploadOptions {
  bpmRange?: [number, number];
  intensitySensitivity?: number;
  styleTags?: string[];
}

const STYLE_TAG_OPTIONS = [
  'cinematic', 'ambient', 'electronic', 'orchestral', 'playful',
  'tense', 'uplifting', 'melancholic', 'energetic', 'minimal',
];

export function UploadPage({ onUploadComplete }: UploadPageProps) {
  const [file, setFile] = useState<File | null>(null);
  const [moodNote, setMoodNote] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [bpmMin, setBpmMin] = useState(80);
  const [bpmMax, setBpmMax] = useState(140);
  const [sensitivity, setSensitivity] = useState(0.5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTag = (tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);

    try {
      const { uploadVideo } = await import('../api/client');
      const result = await uploadVideo(file);

      const options: UploadOptions = {};
      if (showAdvanced) {
        options.bpmRange = [bpmMin, bpmMax];
        options.intensitySensitivity = sensitivity;
        if (selectedTags.length > 0) options.styleTags = selectedTags;
      }

      onUploadComplete(result.assetId, moodNote, options);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white">
          SyncScore <span className="text-brand-400">Pro</span>
        </h1>
        <p className="mt-2 text-gray-400">
          Generate perfectly synced music scores for your video
        </p>
      </div>

      {/* Upload */}
      <div className="card">
        <h2 className="mb-4 text-lg font-semibold text-white">Upload Video</h2>
        <DragDrop onFile={setFile} disabled={uploading} />

        {file && (
          <div className="mt-3 flex items-center gap-2 text-sm text-gray-300">
            <svg className="h-4 w-4 text-green-400" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)
          </div>
        )}
      </div>

      {/* Mood note */}
      <div className="card">
        <h2 className="mb-3 text-lg font-semibold text-white">Mood Direction</h2>
        <textarea
          value={moodNote}
          onChange={e => setMoodNote(e.target.value)}
          placeholder="Describe the feeling you want... e.g., 'Warm and hopeful, building to a triumphant finale'"
          className="w-full rounded-lg border border-gray-700 bg-gray-800 px-4 py-3 text-sm text-gray-200 placeholder-gray-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          rows={3}
          maxLength={500}
          disabled={uploading}
        />
        <p className="mt-1 text-right text-xs text-gray-600">{moodNote.length}/500</p>
      </div>

      {/* Advanced options */}
      <div className="card">
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex w-full items-center justify-between text-left"
        >
          <h2 className="text-lg font-semibold text-white">Advanced Options</h2>
          <svg
            className={`h-5 w-5 text-gray-400 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showAdvanced && (
          <div className="mt-6 space-y-6">
            {/* BPM range */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-300">
                BPM Range: {bpmMin} - {bpmMax}
              </label>
              <div className="flex items-center gap-4">
                <input
                  type="range" min={40} max={200} value={bpmMin}
                  onChange={e => setBpmMin(Math.min(Number(e.target.value), bpmMax - 10))}
                  className="flex-1 accent-brand-500"
                />
                <input
                  type="range" min={40} max={220} value={bpmMax}
                  onChange={e => setBpmMax(Math.max(Number(e.target.value), bpmMin + 10))}
                  className="flex-1 accent-brand-500"
                />
              </div>
            </div>

            {/* Intensity sensitivity */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-300">
                Intensity Sensitivity: {(sensitivity * 100).toFixed(0)}%
              </label>
              <input
                type="range" min={0} max={100} value={sensitivity * 100}
                onChange={e => setSensitivity(Number(e.target.value) / 100)}
                className="w-full accent-brand-500"
              />
              <div className="flex justify-between text-xs text-gray-500">
                <span>Subtle</span>
                <span>Reactive</span>
              </div>
            </div>

            {/* Style tags */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-300">Style Tags</label>
              <div className="flex flex-wrap gap-2">
                {STYLE_TAG_OPTIONS.map(tag => (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selectedTags.includes(tag)
                        ? 'border-brand-500 bg-brand-500/20 text-brand-300'
                        : 'border-gray-700 text-gray-400 hover:border-gray-500'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Submit */}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      <button
        onClick={handleUpload}
        disabled={!file || uploading}
        className="btn-primary w-full py-3 text-base"
      >
        {uploading ? (
          <span className="flex items-center gap-2">
            <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Uploading...
          </span>
        ) : (
          'Generate Music Score'
        )}
      </button>
    </div>
  );
}
