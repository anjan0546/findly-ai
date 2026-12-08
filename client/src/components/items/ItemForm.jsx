import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Lock, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Badge } from '../common/Badge';
import { ProgressIndicator } from '../common/ProgressIndicator';
import { ImageUploader } from '../common/ImageUploader';

const CATEGORIES = [
  'Electronics',
  'ID Card / Wallet',
  'Keys',
  'Books & Notes',
  'Bags & Accessories',
  'Clothing',
  'Other',
];

export function ItemForm({ initialType = 'lost', onSubmit, submitting }) {
  const { organization } = useAuth();
  const zones = organization?.campusZones || [];

  const [step, setStep] = useState(0);
  const [stepErrors, setStepErrors] = useState({});

  const [type, setType] = useState(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [brand, setBrand] = useState('');
  const [color, setColor] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [description, setDescription] = useState('');
  const [locationZone, setLocationZone] = useState(zones[0] || '');
  const [locationDetails, setLocationDetails] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [approxTime, setApproxTime] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [fileError, setFileError] = useState('');

  const [privateEvidence, setPrivateEvidence] = useState([
    { label: '', type: 'descriptive_fact', expectedValue: '' },
  ]);

  const steps = useMemo(() => {
    const base = [
      { id: 'type', label: 'Lost / Found' },
      { id: 'details', label: 'Item Details' },
      { id: 'photo', label: 'Upload Image' },
      { id: 'location', label: 'Location & Date' },
    ];
    if (type === 'found') {
      base.push({ id: 'evidence', label: 'Private Evidence' });
    }
    base.push({ id: 'review', label: 'Review & Submit' });
    return base;
  }, [type]);

  const currentStepId = steps[step]?.id || 'type';

  const addEvidenceRow = () => {
    setPrivateEvidence((prev) => [
      ...prev,
      { label: '', type: 'descriptive_fact', expectedValue: '' },
    ]);
  };

  const removeEvidenceRow = (index) => {
    setPrivateEvidence((prev) => prev.filter((_, i) => i !== index));
  };

  const updateEvidenceRow = (index, field, value) => {
    setPrivateEvidence((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const validateStepId = (id) => {
    const errors = {};
    if (id === 'details') {
      if (title.trim().length < 3) {
        errors.title = 'Please enter an item name of at least 3 characters.';
      }
      if (description.trim().length < 5) {
        errors.description = 'Please provide a brief description (at least 5 characters).';
      }
    }
    if (id === 'location') {
      if (!locationZone.trim()) errors.locationZone = 'Please select a campus zone.';
      if (!date) errors.date = 'Please select the date.';
    }
    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    if (validateStepId(currentStepId)) {
      setStep((prev) => Math.min(steps.length - 1, prev + 1));
    }
  };

  const handleBack = () => {
    setStepErrors({});
    setStep((prev) => Math.max(0, prev - 1));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validateStepId('details') || !validateStepId('location')) return;

    const formData = new FormData();
    formData.append('type', type);
    formData.append('title', title.trim());
    formData.append('category', category);

    const extraParts = [];
    if (brand.trim()) extraParts.push(`Brand: ${brand.trim()}`);
    if (color.trim()) extraParts.push(`Color: ${color.trim()}`);
    if (distinctiveFeatures.trim()) extraParts.push(`Features: ${distinctiveFeatures.trim()}`);
    const fullDescription =
      extraParts.length > 0
        ? `${description.trim()}\n\n${extraParts.join(' | ')}`
        : description.trim();

    formData.append('description', fullDescription);
    formData.append('locationZone', locationZone);

    const combinedDetails = [locationDetails.trim(), approxTime ? `Approx. ${approxTime}` : '']
      .filter(Boolean)
      .join(' • ');
    formData.append('locationDetails', combinedDetails);
    formData.append('date', date);

    if (imageFile) {
      formData.append('image', imageFile);
    }

    if (type === 'found') {
      const validEvidence = privateEvidence.filter(
        (ev) => ev.label.trim() && ev.expectedValue.trim()
      );
      if (validEvidence.length > 0) {
        formData.append('privateEvidence', JSON.stringify(validEvidence));
      }
    }

    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      <ProgressIndicator
        steps={steps}
        currentStep={step}
        onStepClick={(idx) => {
          if (idx <= step) setStep(idx);
        }}
      />

      {currentStepId === 'type' && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[#102A56]">Choose Report Type</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { value: 'lost', label: 'Lost Item', sub: 'I misplaced an item on campus' },
              { value: 'found', label: 'Found Item', sub: 'I found someone else’s item' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setType(option.value)}
                className={`rounded-2xl border p-5 text-left transition-all duration-150 ${
                  type === option.value
                    ? 'border-[#2563EB] bg-[#EFF6FF]/70 ring-2 ring-[#2563EB]/20'
                    : 'border-blue-100 bg-white hover:border-blue-300'
                }`}
              >
                <p className="text-sm font-bold text-[#102A56]">{option.label}</p>
                <p className="mt-1 text-xs text-slate-500">{option.sub}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {currentStepId === 'details' && (
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Item Name"
              placeholder="e.g., Silver HP Pavilion Laptop"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              error={stepErrors.title}
              required
            />

            <div className="space-y-1.5">
              <label htmlFor="item-category" className="block text-sm font-medium text-[#102A56]">
                Category
              </label>
              <select
                id="item-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-sm text-[#102A56] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Brand (Optional)"
              placeholder="e.g., Apple, Dell, Sony"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
            <Input
              label="Color (Optional)"
              placeholder="e.g., Matte black, silver"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <Input
              label="Distinctive Features (Optional)"
              placeholder="e.g., Blue cable tie"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-description" className="block text-sm font-medium text-[#102A56]">
              Public Description
            </label>
            <textarea
              id="item-description"
              rows={3}
              placeholder="Describe visible details that help identify the item..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#102A56] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                stepErrors.description
                  ? 'border-red-400 focus:ring-red-500/20'
                  : 'border-blue-100 focus:border-[#2563EB] focus:ring-[#2563EB]/20'
              }`}
            />
            {stepErrors.description && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {stepErrors.description}
              </p>
            )}
          </div>
        </section>
      )}

      {currentStepId === 'photo' && (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#102A56]">Upload Item Photograph</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Clear photos allow Gemini to extract visible attributes and compare matches accurately.
            </p>
          </div>
          <ImageUploader
            file={imageFile}
            previewUrl={imagePreview}
            onFileSelect={(file, preview) => {
              setImageFile(file);
              setImagePreview(preview);
            }}
            error={fileError}
            onError={setFileError}
          />
        </section>
      )}

      {currentStepId === 'location' && (
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="item-zone" className="block text-sm font-medium text-[#102A56]">
                Campus Zone
              </label>
              <select
                id="item-zone"
                value={locationZone}
                onChange={(e) => setLocationZone(e.target.value)}
                required
                className="w-full rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-sm text-[#102A56] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              >
                {zones.length === 0 && <option value="Campus">Campus</option>}
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
              {stepErrors.locationZone && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {stepErrors.locationZone}
                </p>
              )}
            </div>

            <Input
              label="Specific Spot (Optional)"
              placeholder="e.g., 2nd floor, near Room 204"
              value={locationDetails}
              onChange={(e) => setLocationDetails(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={type === 'lost' ? 'Date Lost' : 'Date Found'}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              error={stepErrors.date}
              required
            />
            <Input
              label="Approximate Time (Optional)"
              type="time"
              value={approxTime}
              onChange={(e) => setApproxTime(e.target.value)}
            />
          </div>
        </section>
      )}

      {currentStepId === 'evidence' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blue-200 bg-[#EFF6FF]/60 p-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#102A56]">
                <Lock className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
                Confidential Private Ownership Evidence
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Confidential: Never shown publicly, never sent to Gemini, and never revealed to
                claimants.
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={addEvidenceRow}>
              <Plus className="h-3.5 w-3.5" />
              Add Detail
            </Button>
          </div>

          <div className="space-y-3">
            {privateEvidence.map((row, idx) => (
              <div
                key={idx}
                className="grid gap-3 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-3.5 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <Input
                    aria-label="Evidence label"
                    placeholder="Hint (e.g., Wallpaper)"
                    value={row.label}
                    onChange={(e) => updateEvidenceRow(idx, 'label', e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    aria-label="Evidence type"
                    value={row.type}
                    onChange={(e) => updateEvidenceRow(idx, 'type', e.target.value)}
                    className="w-full rounded-xl border border-blue-100 bg-white px-3 py-2.5 text-sm text-[#102A56] focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="descriptive_fact">Descriptive Fact</option>
                    <option value="exact_text">Exact Text</option>
                    <option value="serial_or_id">Serial / ID</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    aria-label="Expected private answer"
                    placeholder="Expected answer"
                    value={row.expectedValue}
                    onChange={(e) => updateEvidenceRow(idx, 'expectedValue', e.target.value)}
                  />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {privateEvidence.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEvidenceRow(idx)}
                      aria-label="Remove evidence row"
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {currentStepId === 'review' && (
        <section className="space-y-4">
          <h2 className="text-sm font-bold text-[#102A56]">Review &amp; Submit Report</h2>
          <div className="space-y-3 rounded-2xl border border-blue-100 bg-[#F7FAFF] p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Report Type</span>
              <Badge variant={type === 'lost' ? 'error' : 'success'}>
                {type === 'lost' ? 'Lost Item' : 'Found Item'}
              </Badge>
            </div>
            <div className="flex items-center justify-between border-t border-blue-100 pt-2.5">
              <span className="text-xs text-slate-500">Item Name</span>
              <span className="font-semibold text-[#102A56]">{title}</span>
            </div>
            <div className="flex items-center justify-between border-t border-blue-100 pt-2.5">
              <span className="text-xs text-slate-500">Category</span>
              <span className="text-[#102A56]">{category}</span>
            </div>
            <div className="flex items-center justify-between border-t border-blue-100 pt-2.5">
              <span className="text-xs text-slate-500">Location &amp; Date</span>
              <span className="text-[#102A56]">
                {locationZone} • {date}
              </span>
            </div>
            <div className="border-t border-blue-100 pt-2.5">
              <span className="text-xs text-slate-500">Description</span>
              <p className="mt-1 text-xs leading-relaxed text-[#102A56]">{description}</p>
            </div>
            {imagePreview && (
              <div className="border-t border-blue-100 pt-2.5">
                <span className="text-xs text-slate-500">Attached Photograph</span>
                <img
                  src={imagePreview}
                  alt="Report preview"
                  className="mt-2 max-h-36 rounded-xl border border-blue-100 object-contain"
                />
              </div>
            )}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between border-t border-blue-50 pt-5">
        {step > 0 ? (
          <Button variant="secondary" onClick={handleBack}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        ) : (
          <span />
        )}

        {step < steps.length - 1 ? (
          <Button onClick={handleNext}>
            Continue
            <ArrowRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting &amp; Running Gemini Intake...
              </>
            ) : (
              'Submit Report'
            )}
          </Button>
        )}
      </div>
    </form>
  );
}
